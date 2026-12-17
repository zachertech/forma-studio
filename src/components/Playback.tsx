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
  previousLabel?: string;
  first?: Receipt["first"];
  repairError?: string;
  report?: (result: Result) => void;
};

export type LiveRun = {
  goal: string;
  labels: string[];
  step: number;
  round: number;
  legacy: boolean;
};
export function LiveSteps({ live }: { live: LiveRun }) {
  return (
    <div className="checklist liveSteps">
      <div className="eyebrow">
        <FlaskConical />
        {live.legacy ? "交互与跨版本验收" : "自动验收"}
      </div>
      <h3>{live.goal}</h3>
      <ol>
        {live.labels.map((label, i) => (
          <li
            key={i}
            className={
              i < live.step ? "pass" : i === live.step ? "active" : "waiting"
            }
          >
            {i < live.step ? (
              <Check />
            ) : i === live.step ? (
              <LoaderCircle className="spin" />
            ) : (
              <i />
            )}
            {label}
          </li>
        ))}
      </ol>
    </div>
  );
}
type ProofProps = {
  receipt: Receipt;
  run: () => void;
  version: number;
  from?: number;
  disabled?: boolean;
};
export function Proof({ receipt, run, version, from, disabled }: ProofProps) {
  const { plan, result, repairError, repaired } = receipt;
  const labels = describe(plan, !!from);
  const ok = result.passed;
  const legacy = from ? "V" + from + " → V" + version : "";
  const outcome = ok
    ? repaired
      ? "修复后通过"
      : plan.kind === "layout"
        ? "页面检查通过"
        : "验收通过"
    : "验收未通过";
  const progress = (end: number, start = 0) =>
    result.index >= end ? "通过" : result.index >= start ? "未通过" : "未执行";
  return (
    <button
      className={"proof reportCard" + (ok ? "" : " unconfirmed")}
      disabled={disabled}
      onClick={run}
    >
      <span className="reportTop">
        {ok ? <ShieldCheck /> : <CircleAlert />}
        <b>
          {outcome} · {result.index}/{labels.length} 步
        </b>
        <span className="play">
          <Play />
          回放
        </span>
      </span>
      <span className="reportGoal">{plan.goal}</span>
      {!ok && (
        <small className="reportError">
          第 {result.index + 1} 步 · {result.reason}
          {repairError ? " · " + repairError : ""}
        </small>
      )}
      <span className="reportLine">
        {plan.kind ? "页面检查" : "自动验收"}
        <em>
          {plan.kind === "missing"
            ? "缺少交互步骤"
            : plan.kind
              ? "内容与布局"
              : plan.reload
                ? "交互与重载 · " + progress(plan.steps.length + 1)
                : "交互 · " + progress(plan.steps.length)}
        </em>
      </span>
      <span className="reportLine">
        跨版本数据
        <em>
          {from
            ? legacy + " · " + progress(labels.length, plan.steps.length + 1)
            : plan.reload
              ? ok
                ? "基准已就绪 · 下次修改时核对"
                : "待首次通过"
              : "此路径无持久化检查"}
        </em>
      </span>
      <span className="reportLine">
        自动修复
        <em>
          {repairError
            ? "未完成"
            : repaired
              ? ok
                ? "已修复 1 次"
                : "修复后仍失败"
              : ok
                ? "无需修复"
                : "未执行"}
        </em>
      </span>
      {receipt.planned && <small>AI 已补充验收步骤</small>}
      {receipt.checkedAt && (
        <small>
          最近运行{" "}
          {new Date(receipt.checkedAt).toLocaleTimeString("zh-CN", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })}
        </small>
      )}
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
  const steps = useRef<HTMLOListElement>(null);
  const [fault, simulate] = useState(false);
  const [before, compare] = useState(false);
  const { label, repaired, previous, incompatible, first, previousLabel } =
    target;
  const report = before ? undefined : target.report;
  const plan = before && first ? first.plan : target.plan;
  const html =
    before && first
      ? first.html
      : fault && incompatible
        ? incompatible
        : target.html;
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
  useEffect(() => {
    const list = steps.current;
    const item = list?.children[step];
    if (result)
      list?.parentElement
        ?.querySelector('[role="status"]')
        ?.scrollIntoView({ block: "nearest" });
    else item?.scrollIntoView({ block: "nearest" });
  }, [step, result]);
  const failed = result && !result.passed;
  return (
    <Modal wide title={"验收回放 · " + label} close={close}>
      <section className="replay">
        <div className="playground" ref={stage} />
        <div className="checklist">
          {first ? (
            <div className="modes" role="group" aria-label="修复对比">
              <button aria-pressed={!before} onClick={() => compare(false)}>
                本次结果
              </button>
              <button aria-pressed={before} onClick={() => compare(true)}>
                首次失败
              </button>
            </div>
          ) : incompatible ? (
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
              {previousLabel ? previousLabel + " → " + label : "隔离测试"}
            </div>
          )}
          <h3>{fault ? "更换存储键，旧账还能读吗？" : plan.goal}</h3>
          <ol ref={steps}>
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
              {target.repairError && <p>{target.repairError}</p>}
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
