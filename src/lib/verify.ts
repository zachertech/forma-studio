import { browserDeadline } from "./idle";
import { previewSource, isAppData } from "./sandbox";
import type { AppData } from "./projects";
import { migrationPath, type Scenario, type Result } from "./scenario";

type Options = {
  signal: AbortSignal;
  host?: HTMLElement;
  previous?: string;
  pace?: number;
  progress?: (index: number) => void;
};

// A run has no project ID or write handle. Only synthetic records can move
// between frames. The last visible frame stays mounted until the dialog closes.
export async function verify(
  html: string,
  plan: Scenario,
  options: Options,
): Promise<Result> {
  const { signal, host, progress, previous } = options;
  const n = plan.kind ? 2 : plan.steps.length;
  let index = 0;
  let legacyKeys: string[] | undefined;
  function advance() {
    index++;
    progress?.(index);
  }

  async function pass(
    source: string,
    data?: AppData,
    background = false,
    journey = plan,
  ) {
    signal.throwIfAborted();
    const reloading = data !== undefined;
    const visible = host;
    const pace = visible ? (background ? 350 : (options.pace ?? 650)) : 160;
    const nonce = crypto.randomUUID();
    // The previous build is only used to produce records. A rendering
    // defect there should not prevent a new build from fixing that defect.
    const path = background
      ? { ...journey, steps: journey.steps.filter(([op]) => op !== "expect") }
      : journey;
    const total = plan.kind ? 2 : path.steps.length;
    const iframe = document.createElement("iframe");
    iframe.className = visible ? "playback" : "probe";
    iframe.title = visible ? "验收沙箱" : "后台验收";
    iframe.sandbox.add("allow-scripts", "allow-forms");
    iframe.referrerPolicy = "no-referrer";
    iframe.inert = true;
    iframe.srcdoc = previewSource(source, data ?? {}, nonce, {
      plan: path,
      pace,
      reloading,
    });
    let completed = 0;
    return new Promise<AppData>((resolve, reject) => {
      const deadline = browserDeadline(() => done("检查超时"));
      function done(failure?: string, snapshot?: AppData) {
        deadline.stop();
        window.removeEventListener("message", receive);
        signal.removeEventListener("abort", abort);
        if (!visible || signal.aborted) iframe.remove();
        if (signal.aborted) reject(signal.reason);
        else if (failure) reject(new Error(failure));
        else resolve(snapshot ?? {});
      }
      function abort() {
        done();
      }
      function receive(e: MessageEvent) {
        if (
          e.source !== iframe.contentWindow ||
          e.origin !== "null" ||
          e.data?.nonce !== nonce
        )
          return;
        const { type, payload } = e.data;
        if (type === "error") {
          // Only synthetic data exists in this frame. A concise exception
          // helps the model fix errors that occur after a real action.
          const detail =
            typeof payload === "string" ? payload.trim().slice(0, 120) : "";
          return done("执行时出现脚本错误" + (detail ? " · " + detail : ""));
        }
        if (
          type === "step" &&
          !reloading &&
          payload === completed + 1 &&
          payload <= total
        ) {
          deadline.progress();
          completed++;
          if (!background) advance();
        }
        if (type === "blocked")
          return done(
            typeof payload === "string" ? payload.slice(0, 100) : "操作失败",
          );
        if (type === "checked") {
          if (!reloading && completed !== total) return done("操作步骤不完整");
          if (!isAppData(payload)) return done("测试数据超出限制");
          done(undefined, payload);
        }
      }
      window.addEventListener("message", receive);
      signal.addEventListener("abort", abort, { once: true });
      if (visible) visible.replaceChildren(iframe);
      else document.body.appendChild(iframe);
    });
  }
  try {
    progress?.(0);
    const snapshot = await pass(html);
    if (plan.reload) {
      if (!Object.keys(snapshot).length)
        throw Error("操作后没有可恢复的本地记录");
      await pass(html, snapshot);
      advance();
      // A renamed storage key passes a clean save/reload cycle. Replay the
      // previous version separately, then open its data in the candidate.
      if (previous) {
        const { path } = migrationPath(plan);
        const legacy = await pass(previous, undefined, true, path);
        if (!Object.keys(legacy).length)
          throw Error("上一版未生成可复查的记录");
        // Use only key names observed in this synthetic run, never real project data.
        legacyKeys = Object.keys(legacy)
          .filter((k) => /^[a-zA-Z0-9_.:-]{1,60}$/.test(k))
          .slice(0, 4);
        advance();
        await pass(html, legacy, false, path);
        advance();
      }
    }
    return { passed: true, index };
  } catch (error) {
    signal.throwIfAborted();
    const reason = error instanceof Error ? error.message : "检查中断";
    return {
      passed: false,
      index,
      legacyKeys,
      timedOut: reason === "检查超时",
      reason: (index > n ? "旧版记录检查失败，" : "") + reason,
    };
  }
}
