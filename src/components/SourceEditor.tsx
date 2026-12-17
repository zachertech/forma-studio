import { useEffect, useRef, useState } from "react";
import { Check, LoaderCircle } from "lucide-react";
import { parseBuild, MAX_HTML } from "@/lib/generate";
import type { Version } from "@/lib/projects";
import { contractOf } from "@/lib/build";
import { fallbackPlan, type Receipt } from "@/lib/scenario";
import { verify } from "@/lib/verify";
import { Modal } from "./UI";

type Props = {
  version: Version;
  check: (html: string, signal: AbortSignal) => Promise<string>;
  save: (html: string, receipt?: Receipt) => void;
  close: () => void;
};

// Small, deterministic fixes should not require another model request.
export function SourceEditor({ version, check, save, close }: Props) {
  const [draft, setDraft] = useState(version.html);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const task = useRef<AbortController | null>(null);
  useEffect(() => () => task.current?.abort(), []);
  function cancel() {
    task.current?.abort();
    close();
  }
  async function submit() {
    if (task.current) return;
    const ctrl = new AbortController();
    task.current = ctrl;
    const { signal } = ctrl;
    setBusy(true);
    setError("");
    try {
      const locked = contractOf(version);
      const { html, plan: found } = parseBuild(draft, locked);
      const plan = found ?? fallbackPlan(html);
      if (html === version.html) throw Error("未检测到源码变化。");
      const issue = await check(html, signal);
      signal.throwIfAborted();
      if (issue) throw Error(issue);
      let receipt: Receipt | undefined;
      if (plan) {
        const previous =
          locked?.reload && version.receipt?.result.passed !== false
            ? version
            : undefined;
        const result = await verify(html, plan, {
          signal,
          previous: previous?.html,
        });
        signal.throwIfAborted();
        if (!result.passed) throw Error(result.reason || "交互检查未通过");
        receipt = {
          plan,
          result,
          previousId: previous?.id,
          checkedAt: Date.now(),
        };
      }
      save(html, receipt);
    } catch (e) {
      if (!signal.aborted)
        setError(e instanceof Error ? e.message : "检查未完成，请重试。");
    } finally {
      task.current = null;
      if (!signal.aborted) setBusy(false);
    }
  }
  return (
    <Modal wide title="编辑代码" close={cancel}>
      <textarea
        className="sourceEditor"
        aria-label="应用源码"
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        readOnly={busy}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setError("");
        }}
      />
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      <div className="bar demoFooter">
        <small>检查通过后另存为新版本。仅在本机运行，请使用可信代码。</small>
        <button
          className="dark"
          disabled={busy || draft === version.html || !draft.trim()}
          onClick={submit}
        >
          {busy ? <LoaderCircle className="spin" /> : <Check />}
          {busy ? "正在检查" : "检查并保存"}
        </button>
      </div>
      {draft.length > MAX_HTML && <p>源码超过 {MAX_HTML} 字符，请精简。</p>}
    </Modal>
  );
}
