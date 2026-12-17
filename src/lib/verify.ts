import { previewSource, isAppData } from "./sandbox";
import type { AppData } from "./projects";
import type { Scenario, Result } from "./scenario";

type Options = {
  signal: AbortSignal;
  host?: HTMLElement;
  previous?: string;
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
  const n = plan.steps.length;
  let index = 0;
  function advance() {
    index++;
    progress?.(index);
  }

  async function pass(source: string, data?: AppData, background = false) {
    signal.throwIfAborted();
    const reloading = data !== undefined;
    const visible = background ? undefined : host;
    const pace = visible ? 690 : 160;
    const nonce = crypto.randomUUID();
    // The previous build is only used to produce records. A rendering
    // defect there should not prevent a new build from fixing that defect.
    const path = background
      ? { ...plan, steps: plan.steps.filter(([op]) => op !== "expect") }
      : plan;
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
    let timer: ReturnType<typeof setTimeout>;
    let completed = 0;
    return new Promise<AppData>((resolve, reject) => {
      function done(failure?: string, snapshot?: AppData) {
        clearTimeout(timer);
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
        if (type === "error") return done("执行时出现脚本错误");
        if (
          type === "step" &&
          !reloading &&
          payload === completed + 1 &&
          payload <= path.steps.length
        ) {
          completed++;
          if (!background) advance();
        }
        if (type === "blocked")
          return done(
            typeof payload === "string" ? payload.slice(0, 100) : "操作失败",
          );
        if (type === "checked") {
          if (!reloading && completed !== path.steps.length)
            return done("操作步骤不完整");
          if (!isAppData(payload)) return done("测试数据超出限制");
          done(undefined, payload);
        }
      }
      window.addEventListener("message", receive);
      signal.addEventListener("abort", abort, { once: true });
      timer = setTimeout(
        () => done("检查超时"),
        6500 + pace * (reloading ? 2 : n + 1),
      );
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
        const legacy = await pass(previous, undefined, true);
        if (!Object.keys(legacy).length)
          throw Error("上一版未生成可复查的记录");
        await pass(html, legacy);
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
      reason: (index > n ? "旧版记录检查失败，" : "") + reason,
    };
  }
}
