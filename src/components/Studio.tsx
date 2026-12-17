import { flushSync } from "react-dom";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  FlaskConical,
  PanelLeft,
  ChevronRight,
  CircleCheck,
  Check,
  ChevronLeft,
  Code2,
  Copy,
  Download,
  Eye,
  History,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Monitor,
  PenLine,
  RefreshCw,
  RotateCcw,
  Smartphone,
  X,
} from "lucide-react";
import { makeVersion, type Project } from "@/lib/projects";
import { buildApplication, contractOf } from "@/lib/build";
import { Composer, Logo, Modal } from "./UI";
import { Building } from "./Building";
import {
  describe,
  scenarioFrom,
  fallbackPlan,
  type Receipt,
} from "@/lib/scenario";
import { verify } from "@/lib/verify";
import {
  Proof,
  Playback,
  LiveSteps,
  type LiveRun,
  type PlaybackTarget,
} from "./Playback";
import { SourceEditor } from "./SourceEditor";
import { Preview } from "./Preview";

type Props = {
  initial: Project;
  request?: string;
  verifyStarter?: boolean;
  back: () => void;
  save: (p: Project) => void;
};
type Probe = {
  html: string;
  id: string;
  compact: boolean;
  finish: (error: string) => void;
};
export function Studio({ initial, request, verifyStarter, back, save }: Props) {
  const [project, setProject] = useState(initial);
  const [text, setText] = useState("");
  const [pending, setPending] = useState("");
  const [issue, setIssue] = useState("");
  const [runtime, setRuntime] = useState("");
  const [source, setSource] = useState("");
  const [status, setStatus] = useState("");
  const [probe, setProbe] = useState<Probe>();
  const [playback, play] = useState<PlaybackTarget>();
  const candidate = project.candidate;
  const [live, showLive] = useState<LiveRun>();
  const [failure, showFailure] = useState("");
  const testHost = useRef<HTMLDivElement>(null);
  const [history, setHistory] = useState(false);
  const [rename, setRename] = useState(false);
  const [editing, setEditing] = useState(false);
  const [code, setCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [collapsed, collapse] = useState(false);
  const [full, setFull] = useState(false);
  const [reload, setReload] = useState(0);
  const [review, setReview] = useState<number>();
  const [chat, setChat] = useState(!initial.versions.length);
  const abort = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const stream = useRef<HTMLPreElement>(null);
  const versions = project.versions;
  const index = review ?? versions.length - 1;
  const version = versions[index];
  const busy = !!pending;
  const plan =
    version?.receipt?.plan ??
    (version && (scenarioFrom(version.html) ?? fallbackPlan(version.html)));
  function replay(html: string, label: string, receipt?: Receipt, id?: string) {
    const scenario = receipt?.plan ?? scenarioFrom(html) ?? fallbackPlan(html);
    if (scenario)
      play({
        html,
        label,
        plan: scenario,
        report:
          id && !busy
            ? (result) => {
                const next = versions.map((v) =>
                  v.id !== id
                    ? v
                    : {
                        ...v,
                        receipt: {
                          ...receipt,
                          plan: scenario,
                          result,
                          checkedAt: Date.now(),
                        },
                      },
                );
                commit({ ...project, versions: next });
              }
            : candidate && receipt === candidate.receipt
              ? (result) => {
                  commit({
                    ...project,
                    candidate: {
                      ...candidate,
                      receipt: {
                        ...candidate.receipt,
                        result,
                        checkedAt: Date.now(),
                      },
                    },
                  });
                }
              : undefined,
        repaired: receipt?.repaired,
        first: receipt?.first,
        repairError: receipt?.repairError,
        previousLabel: receipt?.previousId
          ? "版本 " +
            (versions.findIndex((v) => v.id === receipt.previousId) + 1)
          : undefined,
        previous: versions.find((v) => v.id === receipt?.previousId)?.html,
      });
  }
  function commit(next: Project) {
    setProject(next);
    save(next);
  }
  function append(
    html: string,
    prompt: string,
    note: string,
    receipt?: Receipt,
  ) {
    const title = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim();
    const v = makeVersion(prompt, html, note);
    if (receipt) v.receipt = receipt;
    commit({
      ...project,
      candidate: undefined,
      name: !versions.length && title ? title.slice(0, 42) : project.name,
      versions: [...versions, v],
      updated: v.created,
    });
    setRuntime("");
    setReview(undefined);
    setCode(false);
    setChat(false);
  }
  async function checkStartup(html: string, signal: AbortSignal) {
    // Different viewport sizes expose different canvas layout failures.
    for (const compact of /<canvas\b/i.test(html) ? [false, true] : [false]) {
      signal.throwIfAborted();
      try {
        const issue = await new Promise<string>((resolve, reject) => {
          const abort = () => reject(signal.reason);
          signal.addEventListener("abort", abort, { once: true });
          setProbe({
            html,
            compact,
            id: crypto.randomUUID(),
            finish: (message) => {
              signal.removeEventListener("abort", abort);
              resolve(message);
            },
          });
        });
        if (issue) return issue;
      } finally {
        setProbe(undefined);
      }
    }
    return "";
  }
  async function generate(prompt: string, retry?: Project["candidate"]) {
    if (abort.current || review !== undefined) return;
    const ctrl = new AbortController();
    abort.current = ctrl;
    setText("");
    setCode(false);
    setPending(prompt);
    setIssue("");
    setSource("");
    setStatus("正在连接模型");
    setRuntime("");
    showFailure("");
    let repair = "";
    let rechecking = false;
    try {
      const built = await buildApplication({
        version,
        prompt,
        retry,
        signal: ctrl.signal,
        check: checkStartup,
        update: (phase, raw, problem) => {
          repair = problem;
          rechecking = phase === "正在重新验收";
          setSource(raw);
          setStatus(phase);
          showFailure(problem);
        },
        run: async (html, scenario, previous) => {
          const labels = describe(scenario, !!previous);
          const state: LiveRun = {
            labels,
            goal: scenario.goal,
            step: 0,
            round: repair ? 2 : 1,
            legacy: !!previous,
          };
          // The visible host is the actual verifier. It has no project data.
          flushSync(() => {
            setCode(false);
            setChat(false);
            showLive(state);
            setStatus(rechecking ? "响应超时，重新验收" : "正在自动验收");
          });
          const host = testHost.current!;
          try {
            return await verify(html, scenario, {
              signal: ctrl.signal,
              host,
              pace: 530,
              previous: previous?.html,
              progress: (i) => showLive({ ...state, step: i }),
            });
          } finally {
            host.replaceChildren();
            showLive(undefined);
          }
        },
      });
      ctrl.signal.throwIfAborted();
      const { html, receipt } = built;
      if (!receipt.result.passed && version) {
        commit({ ...project, candidate: built, updated: Date.now() });
        setChat(true);
        collapse(false);
        setFull(false);
        return;
      }
      const note =
        receipt.plan.kind === "layout"
          ? "已检查内容与布局。静态页面没有可验收的交互。"
          : receipt.result.passed
            ? receipt.previousId
              ? "已用新版读回上一版生成的测试记录。"
              : "应用已生成，可以试用或重新运行验收步骤。"
            : "验收未通过，请查看失败步骤。";
      append(html, prompt, note, receipt);
    } catch (e) {
      setText(prompt);
      setIssue(
        ctrl.signal.aborted
          ? "已停止，本次改动未保存。"
          : e instanceof Error && !(e instanceof TypeError)
            ? e.message
            : "网络连接中断，请重试。",
      );
      setChat(true);
      collapse(false);
      setFull(false);
    } finally {
      showLive(undefined);
      showFailure("");
      setPending("");
      setStatus("");
      setProbe(undefined);
      setSource("");
      abort.current = null;
    }
  }
  useEffect(() => {
    // Schedule the initial submission after React's development effect rehearsal.
    const timer = setTimeout(() => {
      if (request) generate(request);
      else if (verifyStarter && version)
        replay(version.html, "版本 1", version.receipt, version.id);
    }, 0);
    return () => {
      clearTimeout(timer);
      abort.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [versions.length, pending, issue, candidate, !!live, failure]);
  useEffect(() => {
    if (source && stream.current)
      stream.current.scrollTop = stream.current.scrollHeight;
  }, [source, code]);
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") setFull(false);
    }
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  function restore() {
    append(
      version.html,
      "恢复到 v" + (index + 1),
      "已恢复应用代码，保留当前应用数据。",
      version.receipt,
    );
  }
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([version.html], { type: "text/html" }),
    );
    a.download =
      project.name.replace(/[^\p{L}\p{N} -]/gu, "_") +
      "-v" +
      (index + 1) +
      ".html";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const showingCode = code;
  function viewCode() {
    setCode(true);
    setChat(false);
  }
  const visibleCode = busy && source ? source : version?.html || "";
  return (
    <main
      className={
        "studio" +
        (full ? " full" : "") +
        (chat ? " chatting" : "") +
        (collapsed ? " collapsed" : "")
      }
    >
      <header className="top">
        <div className="inline">
          <button className="return" aria-label="返回首页" onClick={back}>
            <ChevronLeft />
            <Logo />
          </button>
          <i className="line" />
          <button
            className="projectTitle"
            disabled={busy || !version}
            title="重命名项目"
            onClick={() => setRename(true)}
          >
            <span>{!version ? "新建应用" : project.name}</span>
            {version && <PenLine size={14} />}
          </button>
        </div>
        <div className="inline">
          <button
            className="light"
            disabled={!versions.length || busy}
            aria-label="版本历史"
            onClick={() => setHistory(true)}
          >
            <History />
            <span>版本历史</span>
          </button>
          <button
            className="dark"
            disabled={!version}
            aria-label="导出 HTML"
            onClick={download}
          >
            <Download />
            <span>导出 HTML</span>
          </button>
        </div>
      </header>
      <nav className="phoneTabs">
        <button
          aria-pressed={chat}
          disabled={!!live}
          onClick={() => setChat(true)}
        >
          对话{!busy && candidate ? " · 修改待确认" : ""}
        </button>
        <button aria-pressed={!chat} onClick={() => setChat(false)}>
          应用
        </button>
      </nav>
      <div className="workspace">
        <aside>
          <div className="thread bar">
            <b>创作对话</b>
            <button
              className="ic desktop"
              title="收起对话"
              aria-label="收起对话"
              onClick={() => collapse(true)}
            >
              <PanelLeft />
            </button>
          </div>
          <div className="log" ref={log}>
            {versions.map((v, i) => (
              <div className="turn" key={v.id}>
                <div className="question">{v.prompt}</div>
                <div className="answer">
                  <Logo icon />
                  <b>Forma</b>
                </div>
                <p>
                  {v.receipt && !v.receipt.result.passed
                    ? "验收未通过。可以回放失败步骤，继续调整应用。"
                    : v.note}
                </p>
                <button
                  className="snapshot"
                  disabled={busy}
                  aria-pressed={index === i}
                  onClick={() => {
                    setReview(i === versions.length - 1 ? undefined : i);
                    setCode(false);
                    setChat(false);
                    setRuntime("");
                  }}
                >
                  {v.receipt?.result.passed === false ? (
                    <FlaskConical />
                  ) : (
                    <CircleCheck />
                  )}
                  <span>版本 {i + 1}</span>
                  <small>
                    {i === versions.length - 1
                      ? "最新版"
                      : new Date(v.created).toLocaleTimeString("zh-CN", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                  </small>
                  <ChevronRight />
                </button>
                {v.receipt ? (
                  <Proof
                    receipt={v.receipt}
                    disabled={busy}
                    version={i + 1}
                    from={
                      v.receipt.previousId
                        ? versions.findIndex(
                            (item) => item.id === v.receipt?.previousId,
                          ) + 1
                        : undefined
                    }
                    run={() =>
                      replay(v.html, "版本 " + (i + 1), v.receipt, v.id)
                    }
                  />
                ) : (
                  <button
                    className="checkAction runOld"
                    disabled={busy}
                    onClick={() =>
                      replay(v.html, "版本 " + (i + 1), undefined, v.id)
                    }
                  >
                    <FlaskConical />
                    运行验收
                  </button>
                )}
                {i === versions.length - 1 &&
                  !busy &&
                  !candidate &&
                  (v.receipt?.result.passed === false ||
                    (!v.receipt &&
                      !contractOf(v) &&
                      fallbackPlan(v.html).kind === "missing")) && (
                    <button
                      className="checkAction runOld"
                      disabled={review !== undefined}
                      onClick={() =>
                        generate(
                          "保留现有功能和用户记录。" +
                            (v.receipt?.result.reason ??
                              "为页面补充核心交互验收步骤") +
                            "。请修复并复验。",
                        )
                      }
                    >
                      <RotateCcw />让 AI 修复并复验
                    </button>
                  )}
              </div>
            ))}
            {candidate && !busy && (
              <div className="turn">
                <div className="question">{candidate.prompt}</div>
                <div className="repairCard">
                  <b>
                    {candidate.receipt.result.passed
                      ? "重新验收已通过"
                      : (candidate.receipt.repairError
                          ? "自动修复未完成"
                          : candidate.receipt.repaired
                            ? "修复后仍未通过"
                            : "验收未通过") +
                        " · 已保留 V" +
                        versions.length}
                  </b>
                  <p>
                    {candidate.receipt.result.passed
                      ? "当前仍是上一版，确认后可应用修改。"
                      : "第 " +
                        (candidate.receipt.result.index + 1) +
                        " 步失败 · " +
                        candidate.receipt.result.reason}
                    {candidate.receipt.repairError && (
                      <>
                        <br />
                        {candidate.receipt.repairError}
                      </>
                    )}
                  </p>
                  <div className="actions">
                    {!candidate.receipt.result.passed && (
                      <button
                        className="light"
                        disabled={review !== undefined}
                        onClick={() => generate(candidate.prompt, candidate)}
                      >
                        重新修复
                      </button>
                    )}
                    <button
                      className="light"
                      onClick={() =>
                        replay(
                          candidate.html,
                          "待确认的修改",
                          candidate.receipt,
                        )
                      }
                    >
                      查看回放
                    </button>
                    <button
                      className="light"
                      disabled={review !== undefined}
                      onClick={() => {
                        append(
                          candidate.html,
                          candidate.prompt,
                          candidate.receipt.result.passed
                            ? "重新验收通过，已应用修改。"
                            : "手动保留了未通过验收的版本。",
                          candidate.receipt,
                        );
                        setText("");
                      }}
                    >
                      {candidate.receipt.result.passed
                        ? "应用修改"
                        : "仍保留为新版"}
                    </button>
                    <button
                      className="ic"
                      aria-label="舍弃本次修改"
                      onClick={() => {
                        setText(candidate.prompt);
                        commit({ ...project, candidate: undefined });
                      }}
                    >
                      <X />
                    </button>
                  </div>
                </div>
              </div>
            )}
            {busy && (
              <div className="turn">
                <div className="question">{pending}</div>
                <div className="answer">
                  <Logo icon />
                  <b>Forma</b>
                </div>
                {failure && (
                  <div className="repairNote">
                    <b>首次检查未通过 · 自动修复 1 / 1</b>
                    <span>{failure}</span>
                  </div>
                )}
                {live ? (
                  <LiveSteps live={live} />
                ) : (
                  <Building
                    goal={plan?.goal}
                    compact
                    status={status}
                    source={source}
                    viewCode={viewCode}
                  />
                )}
              </div>
            )}
            {issue && (
              <div className="alert" role="alert">
                {issue}
              </div>
            )}
          </div>
          <div className="bottom">
            {review !== undefined ? (
              <button
                className="light"
                onClick={() => {
                  setReview(undefined);
                  setRuntime("");
                }}
              >
                <ArrowLeft />
                回到最新版继续修改
              </button>
            ) : (
              <Composer
                value={text}
                change={setText}
                compact
                send={generate}
                stop={busy ? () => abort.current?.abort() : undefined}
              />
            )}
            <small>
              {busy
                ? "关闭页面会停止生成"
                : versions.length
                  ? "自动验收已开启 · 失败时尝试修复一次"
                  : "发送需求后开始生成"}
            </small>
          </div>
        </aside>
        <section className="viewer">
          <div className="tools bar">
            <div className="inline">
              {collapsed && !full && (
                <button
                  className="ic desktop"
                  aria-label="展开对话"
                  onClick={() => collapse(false)}
                  title="展开对话"
                >
                  <PanelLeft />
                </button>
              )}
              <div className="switch">
                <button
                  aria-pressed={!showingCode}
                  onClick={() => setCode(false)}
                >
                  <Eye />
                  预览
                </button>
                <button
                  disabled={!!live}
                  aria-pressed={showingCode}
                  onClick={() => setCode(true)}
                >
                  <Code2 />
                  代码
                </button>
              </div>
            </div>
            {!busy && plan && (
              <button
                className="checkAction"
                aria-label="验收回放"
                title="验收回放"
                onClick={() =>
                  replay(
                    version.html,
                    "版本 " + (index + 1),
                    version.receipt,
                    version.id,
                  )
                }
              >
                <FlaskConical />
                <span>验收回放</span>
              </button>
            )}
            {busy && (
              <span className="liveTag">
                <LoaderCircle className="spin" />
                {status}
              </span>
            )}
            <div className="inline">
              {showingCode && version && !busy && review === undefined && (
                <button
                  className="ic"
                  title="编辑代码"
                  aria-label="编辑代码"
                  onClick={() => setEditing(true)}
                >
                  <PenLine />
                </button>
              )}
              {live ? null : showingCode ? (
                <button
                  className="ic"
                  aria-label="复制代码"
                  title="复制代码"
                  disabled={!visibleCode}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(visibleCode);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    } catch {
                      setRuntime("复制失败，请手动选择代码。");
                    }
                  }}
                >
                  {copied ? <Check /> : <Copy />}
                </button>
              ) : (
                version && (
                  <>
                    <button
                      className="ic desktop"
                      aria-pressed={!mobile}
                      aria-label="桌面预览"
                      title="桌面预览"
                      onClick={() => setMobile(false)}
                    >
                      <Monitor />
                    </button>
                    <button
                      className="ic desktop"
                      aria-pressed={mobile}
                      aria-label="手机预览"
                      title="手机预览"
                      onClick={() => setMobile(true)}
                    >
                      <Smartphone />
                    </button>
                    <i className="line desktop" />
                    <button
                      className="ic"
                      aria-label="刷新预览"
                      title="刷新预览"
                      onClick={() => {
                        setRuntime("");
                        setReload((r) => r + 1);
                      }}
                    >
                      <RefreshCw />
                    </button>
                  </>
                )
              )}
              <button
                className="ic"
                title={full ? "退出全屏" : "全屏"}
                aria-label={full ? "退出全屏" : "全屏"}
                onClick={() => setFull((f) => !f)}
              >
                {full ? <Minimize2 /> : <Maximize2 />}
              </button>
            </div>
          </div>
          {review !== undefined && (
            <div className="bar review">
              <span>v{index + 1} · 预览改动不会保存</span>
              <button className="dark" onClick={restore}>
                <RotateCcw />
                恢复此版本
              </button>
              <button
                className="ic"
                aria-label="退出历史预览"
                onClick={() => {
                  setReview(undefined);
                  setRuntime("");
                }}
              >
                <X />
              </button>
            </div>
          )}
          {!busy && !showingCode && version?.receipt && (
            <button
              className={
                "mobileReport" +
                (version.receipt.result.passed ? "" : " failed")
              }
              onClick={() =>
                replay(
                  version.html,
                  "版本 " + (index + 1),
                  version.receipt,
                  version.id,
                )
              }
            >
              <span>
                {version.receipt.result.passed
                  ? version.receipt.repaired
                    ? "修复后通过"
                    : version.receipt.plan.kind
                      ? "页面检查通过"
                      : "验收通过"
                  : "验收未通过"}{" "}
                · {version.receipt.result.index}/
                {
                  describe(version.receipt.plan, !!version.receipt.previousId)
                    .length
                }{" "}
                步
              </span>
              <span>
                查看回放
                <ChevronRight />
              </span>
            </button>
          )}
          <section className="testStage" hidden={!live}>
            <div className="liveFrame" ref={testHost} />
            {live && (
              <div className="testCaption">
                <div>
                  <FlaskConical />
                  <b>{live.round === 2 ? "修复后复验" : "自动验收"}</b>
                  <span>
                    {Math.min(live.step + 1, live.labels.length)} /{" "}
                    {live.labels.length}
                  </span>
                  <strong>{live.labels[live.step] ?? "已完成"}</strong>
                  <small>隔离数据 · 不写入你的应用</small>
                  <button
                    className="ic"
                    aria-label="停止验收"
                    onClick={() => abort.current?.abort()}
                  >
                    <X />
                  </button>
                </div>
                <progress value={live.step} max={live.labels.length} />
              </div>
            )}
          </section>
          {runtime && !live && (
            <div className="alert">预览提示 · {runtime}</div>
          )}
          <div
            className={"stage" + (mobile && version ? " narrow" : "")}
            hidden={showingCode || !!live}
          >
            {version ? (
              <Preview
                key={version.id + reload}
                readOnly={review !== undefined}
                html={version.html}
                projectId={project.id}
                onIssue={setRuntime}
              />
            ) : busy ? (
              <Building source={source} status={status} viewCode={viewCode} />
            ) : (
              <div className="empty">
                <Logo icon />
                <p>
                  {issue ? "修改需求后可以重新生成" : "应用生成后会在这里显示"}
                </p>
              </div>
            )}
          </div>
          {showingCode && (
            <pre ref={stream}>
              <code>
                {visibleCode.split("\n").map((line, i) => (
                  <span className="sourceLine" data-line={i + 1} key={i}>
                    {line}
                    {"\n"}
                  </span>
                ))}
              </code>
            </pre>
          )}
        </section>
      </div>
      {probe && (
        <Preview
          key={probe.id}
          html={probe.html}
          projectId={project.id}
          compact={probe.compact}
          check={probe.finish}
          onIssue={probe.finish}
        />
      )}
      {editing && (
        <SourceEditor
          version={version}
          check={checkStartup}
          close={() => setEditing(false)}
          save={(html, receipt) => {
            append(
              html,
              "手动编辑代码",
              receipt
                ? "代码已更新，已通过列出的交互检查。"
                : "代码已更新，仅通过启动检查，请手动试用。",
              receipt,
            );
            setIssue("");
            setEditing(false);
          }}
        />
      )}
      {playback && <Playback target={playback} close={() => play(undefined)} />}
      {history && (
        <Modal title="版本历史" close={() => setHistory(false)}>
          <p>选择版本预览。恢复时会新建一个版本，应用内数据保持不变。</p>
          {versions
            .map((v, i) => (
              <button
                key={v.id}
                className="versionRow"
                onClick={() => {
                  setReview(i === versions.length - 1 ? undefined : i);
                  setChat(false);
                  setRuntime("");
                  setHistory(false);
                  setCode(false);
                }}
              >
                <b>v{i + 1}</b>
                <span>{v.prompt}</span>
                <small>{new Date(v.created).toLocaleTimeString("zh-CN")}</small>
              </button>
            ))
            .reverse()}
        </Modal>
      )}
      {rename && (
        <Modal title="重命名项目" close={() => setRename(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(
                new FormData(e.currentTarget).get("name"),
              ).trim();
              if (name) {
                commit({ ...project, name, updated: Date.now() });
                setRename(false);
              }
            }}
          >
            <input
              name="name"
              aria-label="项目名称"
              maxLength={42}
              required
              defaultValue={project.name}
            />
            <button className="dark">保存</button>
          </form>
        </Modal>
      )}
    </main>
  );
}
