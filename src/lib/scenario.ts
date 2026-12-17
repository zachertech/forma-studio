// A deliberately small language for browser checks. It cannot run arbitrary
// expressions in the parent, read secrets or request network access.
export type Step = ["fill" | "click" | "expect", string, string];
export type Scenario = { goal: string; steps: Step[]; reload: boolean };
export type Result = { passed: boolean; index: number; reason?: string };
export type Receipt = {
  plan: Scenario;
  result: Result;
  repaired?: string;
  previousId?: string;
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
    let actions = 0,
      checks = 0;
    for (const step of steps) {
      if (!Array.isArray(step) || step.length !== 3) return;
      const [op, id, text] = step;
      if (!short(id, 64) || !/^[A-Za-z][\w-]*$/.test(id) || !short(text, 100))
        return;
      if (op === "expect") checks++;
      else if ((op === "click" || op === "fill") && !checks) actions++;
      else return;
    }
    if (!actions || !checks || !steps.some((s) => s[0] === "click")) return;
    return { goal, steps, reload };
  } catch {
    return;
  }
}

export function describe(plan: Scenario, legacy = false): string[] {
  const labels = plan.steps.map(([op, , text]) =>
    op === "fill"
      ? "输入「" + text + "」"
      : op === "click"
        ? "点击「" + text + "」"
        : "核对「" + text + "」",
  );
  if (plan.reload) labels.push("重新加载，复查结果");
  if (plan.reload && legacy) labels.push("用新版打开旧版测试记录");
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
