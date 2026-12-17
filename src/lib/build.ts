import type { Version } from "./projects";
import { readCompletion, parseBuild, storageHint, MAX_HTML } from "./generate";
import {
  describe,
  scenarioFrom,
  parsePlanResponse,
  fallbackPlan,
  type Scenario,
  type Result,
  type Receipt,
} from "./scenario";

type Request = {
  prompt: string;
  html: string;
  mode: "build" | "scenario";
  diagnostic?: string;
  baseline?: string;
};
type Complete = (
  input: Request,
  signal: AbortSignal,
  onChunk: (raw: string) => void,
) => Promise<string>;

export const requestModel: Complete = async (input, signal, onChunk) => {
  const response = await fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify(input),
  });
  if (!response.ok || !response.body)
    throw Error(
      (await response.json().catch(() => null))?.message ||
        "服务暂时不可用，请重试。",
    );
  let raw = "";
  for await (const delta of readCompletion(response.body)) {
    signal.throwIfAborted();
    raw += delta;
    onChunk(raw);
  }
  signal.throwIfAborted();
  return raw;
};

export function contractOf(version?: Version) {
  const plan = version?.receipt?.plan;
  return plan && !plan.kind
    ? plan
    : version
      ? scenarioFrom(version.html)
      : undefined;
}

export type Build = { html: string; prompt: string; receipt: Receipt };
type Task = {
  prompt: string;
  version?: Version;
  retry?: Build;
  signal: AbortSignal;
  check: (html: string, signal: AbortSignal) => Promise<string>;
  run: (html: string, plan: Scenario, previous?: Version) => Promise<Result>;
  update: (status: string, source: string, failure: string) => void;
  complete?: Complete;
};

// One user operation owns one abort signal. A missing test gets a small
// planning request. A failed implementation gets at most one rewrite.
export async function buildApplication(task: Task): Promise<Build> {
  const {
    prompt,
    version,
    signal,
    check,
    run,
    update,
    complete = requestModel,
  } = task;
  const prior = contractOf(version);
  // Never downgrade a requested persistence check to a transient click.
  const requireReload =
    !prior &&
    /刷新.{0,6}(?:保留|保存|不丢|还在|恢复)|(?:本地|自动)保存|持久化|最高分|保存记录|persist(?:ent|ence)?\b|survive.{0,8}reload/i.test(
      prompt,
    ) &&
    !/(?:不需要|不用|不要|无需|禁止|不做).{0,4}(?:保存|持久化|保留)/.test(
      prompt,
    );
  let contract = prior;
  let html = version?.html ?? "";
  let diagnostic = "";
  let first: Receipt["first"];
  let planned = false;
  let attemptedPlan = false;
  let failed: Build | undefined;
  let baseline: string | undefined;
  const previous =
    prior?.reload && version?.receipt?.result.passed !== false
      ? version
      : undefined;
  function diagnose(plan: Scenario, result: Result) {
    const step = describe(plan, !!previous)[result.index] ?? "完成检查";
    const migration = previous && result.index > plan.steps.length;
    const hint = migration ? storageHint(previous.html, result.legacyKeys) : "";
    if (migration)
      baseline = Array.from(
        previous.html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi),
        (m) => m[1],
      )
        .join("\n")
        .slice(0, 16000);
    diagnostic = (
      "验收失败，第" +
      (result.index + 1) +
      "步 " +
      step +
      "。" +
      result.reason +
      "。" +
      hint +
      (plan.kind === "missing"
        ? "补全可执行的交互场景和元素 ID，包含 click 和 expect。" +
          (requireReload ? "必须测试真实写入并设置 reload:true。" : "")
        : "修复实际实现，保持已有验收步骤和目标 id，不得修改预期结果。")
    ).slice(0, 500);
  }
  if (task.retry) {
    const { receipt } = task.retry;
    html = task.retry.html;
    if (!receipt.plan.kind) contract = receipt.plan;
    first = { html, plan: receipt.plan, result: receipt.result };
    failed = { ...task.retry, receipt: { ...receipt } };
    diagnose(receipt.plan, receipt.result);
  }

  function failedRepair(message: string) {
    if (!failed) throw Error(message);
    failed.receipt.repairError = message;
    failed.receipt.repaired = diagnostic;
    return failed;
  }
  for (let attempt = task.retry ? 1 : 0; attempt < 2; attempt++) {
    signal.throwIfAborted();
    const repair = diagnostic;
    update(attempt ? "发现问题，正在修复" : "正在连接模型", "", repair);
    let raw = "";
    try {
      raw = await complete(
        { mode: "build", prompt, html, diagnostic, baseline },
        signal,
        (text) =>
          update(attempt ? "正在尝试修复" : "正在生成应用", text, repair),
      );
      signal.throwIfAborted();
    } catch (e) {
      signal.throwIfAborted();
      if (!failed) throw e;
      return failedRepair(e instanceof Error ? e.message : "模型请求失败");
    }
    let parsed;
    try {
      parsed = parseBuild(raw, contract);
    } catch (error) {
      if (attempt)
        return failedRepair(
          error instanceof Error ? error.message : "无法解析修复结果",
        );
      diagnostic =
        "输出的 HTML 文档不完整或超出长度限制，精简后返回完整可运行的页面和验收步骤。";
      if (raw.length <= MAX_HTML) html = raw;
      continue;
    }
    html = parsed.html;
    contract = parsed.plan;
    update("正在检查应用", raw, repair);
    let startup = await check(html, signal);
    signal.throwIfAborted();
    if (startup === "预览加载超时") {
      update("正在重新加载预览", raw, repair);
      startup = await check(html, signal);
      signal.throwIfAborted();
      if (startup === "预览加载超时")
        return failedRepair("浏览器加载预览超时，请切回前台后重试。");
    }
    if (startup) {
      if (!attempt) {
        diagnostic = startup;
        continue;
      }
      return failedRepair("修复后仍未通过启动检查。" + startup);
    }

    const fallback = fallbackPlan(html);
    if (requireReload && !contract?.reload && fallback.kind === "missing")
      contract = undefined;
    if (!contract && fallback.kind === "missing" && !attemptedPlan) {
      attemptedPlan = true;
      update("正在补充验收步骤", raw, repair);
      try {
        const response = await complete(
          { mode: "scenario", prompt, html },
          signal,
          () => {},
        );
        signal.throwIfAborted();
        const extra = parsePlanResponse(response);
        if (extra && (!requireReload || extra.reload)) {
          html = parseBuild(html, extra).html;
          contract = extra;
          planned = true;
        }
      } catch {
        signal.throwIfAborted();
        // No green badge on provider/network failures. The missing test is a
        // real failed check and the code repair still has to supply a path.
      }
    }
    const plan =
      contract ??
      (failed?.receipt.plan.kind === "missing"
        ? failed.receipt.plan
        : fallback);
    let result = await run(html, plan, previous);
    signal.throwIfAborted();
    if (result.timedOut) {
      update("正在重新验收", raw, repair);
      result = await run(html, plan, previous);
      signal.throwIfAborted();
    }
    const receipt: Receipt = {
      plan,
      result,
      previousId: previous?.id,
      planned,
      checkedAt: Date.now(),
      repaired: repair || undefined,
      first,
    };
    const build = { html, prompt, receipt };
    if (result.passed || attempt || result.timedOut) return build;
    failed = build;
    first = { html, plan, result };
    diagnose(plan, result);
  }
  throw Error("未能完成验收。");
}
