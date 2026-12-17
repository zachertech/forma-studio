import { useEffect, useRef, useState } from "react";
import {
  Check,
  CircleAlert,
  FlaskConical,
  LoaderCircle,
  Play,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import {
  describe,
  type Scenario,
  type Result,
  type Receipt,
} from "@/lib/scenario";
import { verify } from "@/lib/verify";
import { Modal } from "./UI";

export type PlaybackTarget = {
  html: string;
  plan: Scenario;
  label: string;
  repaired?: string;
  previous?: string;
  incompatible?: string;
  report?: (result: Result) => void;
};

export function Proof({ receipt, run }: { receipt: Receipt; run: () => void }) {
  const ok = receipt.result.passed;
  return (
    <button className={"proof" + (ok ? "" : " unconfirmed")} onClick={run}>
      {ok ? <ShieldCheck /> : <CircleAlert />}
      <span>
        <b>
          {ok
            ? (receipt.repaired ? "修复后通过" : "交互通过") +
              (receipt.previousId
                ? " · 旧版记录可读"
                : receipt.plan.reload
                  ? " · 重载通过"
                  : "")
            : "验收未通过"}
        </b>
        <small>{ok ? receipt.plan.goal : receipt.result.reason}</small>
      </span>
      <span className="play">
        <Play />
        回放
      </span>
    </button>
  );
}

export function Playback({
  target,
  close,
}: {
  target: PlaybackTarget;
  close: () => void;
}) {
  const [run, setRun] = useState(0);
  const [step, setStep] = useState(0);
  const [result, finish] = useState<Result>();
  const stage = useRef<HTMLDivElement>(null);
  const [fault, simulate] = useState(false);
  const { plan, label, repaired, previous, incompatible, report } = target;
  const html = fault && incompatible ? incompatible : target.html;
  const labels = describe(plan, !!previous);
  useEffect(() => {
    const controller = new AbortController();
    const host = stage.current!;
    const { signal } = controller;
    finish(undefined);
    verify(html, plan, { signal, host, previous, progress: setStep })
      .then((outcome) => {
        if (!signal.aborted) {
          setStep(outcome.index);
          finish(outcome);
          report?.(outcome);
        }
      })
      .catch(() => {
        if (!signal.aborted)
          finish({ index: 0, passed: false, reason: "验收中断" });
      });
    return () => {
      controller.abort();
      host.replaceChildren();
    };
  }, [run, html, plan, previous, report]);
  const failed = result && !result.passed;
  return (
    <Modal wide title={"验收回放 · " + label} close={close}>
      <section className="replay">
        <div className="playground" ref={stage} />
        <div className="checklist">
          {incompatible ? (
            <div className="modes" role="group" aria-label="测试场景">
              <button aria-pressed={!fault} onClick={() => simulate(false)}>
                <ShieldCheck />
                正常更新
              </button>
              <button aria-pressed={fault} onClick={() => simulate(true)}>
                <CircleAlert />
                模拟故障
              </button>
            </div>
          ) : (
            <div className="eyebrow">
              <FlaskConical />
              隔离测试
            </div>
          )}
          <h3>{fault ? "更换存储键，旧账还能读吗？" : plan.goal}</h3>
          <ol>
            {labels.map((text, i) => {
              const state =
                i < step
                  ? "pass"
                  : i === step
                    ? failed
                      ? "fail"
                      : "active"
                    : "waiting";
              return (
                <li className={state} key={i}>
                  {state === "pass" ? (
                    <Check />
                  ) : state === "fail" ? (
                    <CircleAlert />
                  ) : state === "active" ? (
                    <LoaderCircle className="spin" />
                  ) : (
                    <i />
                  )}
                  {text}
                </li>
              );
            })}
          </ol>
          {repaired && (
            <details>
              <summary>查看首次失败原因</summary>
              <p>{repaired}</p>
            </details>
          )}
          <div role="status" className={failed ? "reason" : ""}>
            {result
              ? result.passed
                ? labels.length + " 步已完成 · 验收通过"
                : result.reason
              : "正在执行第 " + Math.min(labels.length, step + 1) + " 步"}
          </div>
        </div>
      </section>
      <div className="bar demoFooter">
        <small>独立测试，不改动你的记录，不消耗模型额度。</small>
        <button
          className="dark"
          disabled={!result}
          onClick={() => setRun(run + 1)}
        >
          <RotateCcw />
          再跑一次
        </button>
      </div>
    </Modal>
  );
}
