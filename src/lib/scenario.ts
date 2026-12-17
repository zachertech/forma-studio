// A deliberately small language for browser checks. It cannot run arbitrary
// expressions in the parent, read secrets or request network access.
export type Step = ["fill" | "click" | "expect", string, string];
export type Scenario = {
  kind?: "layout" | "missing";
  goal: string;
  steps: Step[];
  reload: boolean;
};
export type Result = {
  passed: boolean;
  index: number;
  reason?: string;
  legacyKeys?: string[];
  timedOut?: boolean;
};
export type Receipt = {
  plan: Scenario;
  result: Result;
  repaired?: string;
  repairError?: string;
  first?: { html: string; plan: Scenario; result: Result };
  previousId?: string;
  planned?: boolean;
  checkedAt?: number;
};

const marker = /<!--\s*FORMA\s+(\{[\s\S]*?\})\s*-->/i;
const short = (v: unknown, limit: number): v is string =>
  typeof v === "string" &&
  v.trim().length > 0 &&
  v.length <= limit &&
  !/[<>]/.test(v);

export function scenarioFrom(source: string): Scenario | undefined {
  const json = marker.exec(source)?.[1];
  if (!json || json.length > 2200) return;
  try {
    const { goal, steps: raw, reload } = JSON.parse(json);
    if (!Array.isArray(raw)) return;
    // Some providers spell out the reload and repeat the same assertions.
    // Fold only exact duplicates. A conflicting expectation must never vanish.
    const boundary = raw.findIndex(
      (s) => Array.isArray(s) && s[0] === "reload",
    );
    const steps = boundary < 0 ? raw : raw.slice(0, boundary);
    if (boundary >= 0) {
      const repeated = raw.slice(boundary + 1);
      const assertions = steps.filter((s) => s?.[0] === "expect");
      if (
        reload !== true ||
        raw[boundary].slice(1).some((v: unknown) => v !== "") ||
        (repeated.length > 0 &&
          JSON.stringify(repeated) !== JSON.stringify(assertions))
      )
        return;
    }
    if (
      !short(goal, 64) ||
      typeof reload !== "boolean" ||
      steps.length < 2 ||
      steps.length > 9
    )
      return;
    let actions = 0;
    // A result can be inspected before the next action. Only the final
    // assertions describe the state we expect after a fresh reload.
    if (steps.at(-1)?.[0] !== "expect") return;
    for (const step of steps) {
      if (!Array.isArray(step) || step.length !== 3) return;
      const [op, id, text] = step;
      if (!short(id, 64) || !/^[A-Za-z][\w-]*$/.test(id) || !short(text, 100))
        return;
      if (op === "expect" && actions) continue;
      if (op === "click" || op === "fill") actions++;
      else return;
    }
    if (!actions || !steps.some((s) => s[0] === "click")) return;
    return { goal, steps, reload };
  } catch {
    return;
  }
}

export function fallbackPlan(html: string): Scenario {
  // Page-only checks are explicit and cannot be supplied by the model as
  // a substitute for an interactive path.
  const interactive =
    /<(?:button|select|textarea|input|canvas|form|details)\b|\bon(?:click|submit|input)\s*=|addEventListener\(\s*["'](?:click|submit|keydown|pointerdown|touchstart)/i.test(
      html,
    );
  return {
    kind: interactive ? "missing" : "layout",
    goal: interactive ? "缺少交互步骤" : "检查页面内容与布局",
    steps: [],
    reload: false,
  };
}
export function parsePlanResponse(raw: string) {
  const text = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  return scenarioFrom("<!--FORMA " + text + "-->");
}
// Journeys can end by deleting the record they just created. For the
// migration probe prefer a checkpoint with a visible, named input value.
// The full journey and its own reload still run separately in the new app.
export function migrationPath(plan: Scenario) {
  const values = new Set<string>();
  let clicked = false;
  let checkpoint: { end: number; value: string } | undefined;
  for (let i = 0; i < plan.steps.length; i++) {
    const [op, , text] = plan.steps[i];
    if (op === "fill" && !/^[0-9.,+-]+$/.test(text)) {
      values.add(text);
      clicked = false;
    } else if (op === "click") clicked = true;
    else if (op === "expect" && clicked) {
      const value = Array.from(values).find((v) => text.includes(v));
      if (!value) continue;
      let end = i + 1;
      while (plan.steps[end]?.[0] === "expect") end++;
      checkpoint = { end, value };
    }
  }
  if (!checkpoint || checkpoint.end === plan.steps.length)
    return { path: plan };
  return {
    path: { ...plan, steps: plan.steps.slice(0, checkpoint.end) },
    value: checkpoint.value,
  };
}

export function describe(plan: Scenario, legacy = false): string[] {
  if (plan.kind)
    return [
      "核对可见页面内容",
      "检查横向溢出",
      ...(plan.kind === "missing" ? ["检查交互步骤"] : []),
    ];

  const labels = plan.steps.map(([op, , text]) =>
    op === "fill"
      ? "输入「" + text + "」"
      : op === "click"
        ? "点击「" + text + "」"
        : "核对「" + text + "」",
  );
  if (plan.reload) labels.push("重新加载，复查结果");
  if (plan.reload && legacy) {
    const { value } = migrationPath(plan);
    labels.push(
      "旧版写入测试记录" + (value ? "「" + value + "」" : ""),
      "新版读回旧版记录" + (value ? "「" + value + "」" : ""),
    );
  }
  return labels;
}

export function withPlan(html: string, plan: Scenario) {
  const comment =
    "<!--FORMA " + JSON.stringify(plan).replaceAll("--", "-\\u002d") + "-->";
  return html
    .replace(marker, "")
    .replace(
      /<head\b[^>]*>|<html\b[^>]*>(?!\s*<head\b)/i,
      (tag) => tag + comment,
    );
}
