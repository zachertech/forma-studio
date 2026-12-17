import { useRef, useState, useEffect } from "react";
import {
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  Palette,
  Plus,
  Square,
  X,
  FileText,
} from "lucide-react";
import { MAX_PROMPT } from "@/lib/generate";

export function Logo({ icon = false }: { icon?: boolean }) {
  return (
    <span className="brand">
      <img src="/forma.svg" width="34" height="34" alt="" />
      {!icon && "Forma"}
    </span>
  );
}
export function Modal({
  title,
  children,
  wide,
  close,
}: {
  title: string;
  wide?: boolean;
  children: React.ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : ""}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section className="dialogBody">
        <div className="bar">
          <h2>{title}</h2>
          <button className="ic" aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
const styles = [
  "自动风格",
  "极简黑白",
  "柔和自然",
  "暗黑科技",
  "复古像素",
  "杂志排版",
];
type Props = {
  send: (p: string) => void;
  stop?: () => void;
  compact?: boolean;
  paused?: boolean;
  value: string;
  change: (p: string) => void;
};

const suggestions = [
  "做一个记录旅行足迹的互动地图",
  "做一个极简风的个人作品集网站",
  "创建一个有白噪音的专注时钟",
  "设计一款统计周支出的记账应用",
];
function PromptHint({ paused }: { paused?: boolean }) {
  const [index, cycle] = useState(0);
  useEffect(() => {
    if (paused) return;
    const next = setInterval(
      () => cycle((i) => (i + 1) % suggestions.length),
      4600,
    );
    return () => clearInterval(next);
  }, [paused]);
  return (
    <div className="promptHint" aria-hidden="true">
      <span key={index}>{suggestions[index]}</span>
    </div>
  );
}
export function Composer({
  send,
  stop,
  compact,
  value,
  change,
  paused,
}: Props) {
  const [style, setStyle] = useState(styles[0]);
  const [file, setFile] = useState<{ name: string; text: string }>();
  const [warning, setWarning] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const textInput = useRef<HTMLTextAreaElement>(null);
  function submit() {
    if (stop || !value.trim()) return;
    const prompt = [
      value.trim(),
      style !== styles[0] ? "设计风格：" + style : "",
      file ? "参考文档：\n" + file.text : "",
    ]
      .filter(Boolean)
      .join("\n");
    if (prompt.length > MAX_PROMPT) {
      setWarning("需求和附件合计最多 6000 字");
      return;
    }
    setWarning("");
    setFile(undefined);
    setStyle(styles[0]);
    send(prompt);
  }
  useEffect(() => {
    const close = (e: Event) => {
      if (menu.current && !menu.current.contains(e.target as Node))
        menu.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  return (
    <div className={"composer" + (compact ? " compact" : "")}>
      {file && (
        <button className="attachment" onClick={() => setFile(undefined)}>
          <FileText />
          {file.name}
          <X />
        </button>
      )}
      <div className="writing">
        <textarea
          aria-label={compact ? "修改需求" : "应用需求"}
          ref={textInput}
          maxLength={MAX_PROMPT}
          placeholder={compact ? "描述你想调整的地方…" : "描述你想创建的应用…"}
          value={value}
          onChange={(e) => {
            change(e.target.value);
            setWarning("");
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing &&
              e.keyCode !== 229
            ) {
              e.preventDefault();
              submit();
            }
          }}
        />
        {!compact && !value && <PromptHint paused={paused} />}
      </div>
      {warning && <small role="alert">{warning}</small>}
      <div className="bar">
        <div className="inline">
          <input
            type="file"
            hidden
            ref={fileInput}
            accept=".txt,.md,.csv,.json"
            onChange={async (e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (!file) return;
              if (
                !/\.(txt|md|csv|json)$/i.test(file.name) ||
                file.size > 24000
              ) {
                setWarning("请上传 24 KB 内的文本、Markdown、CSV 或 JSON 文件");
                return;
              }
              try {
                setFile({ name: file.name, text: await file.text() });
                setWarning("");
              } catch {
                setWarning("附件读取失败，请重试。");
              }
            }}
          />
          <button
            className="ic"
            aria-label="添加参考文档"
            title="添加参考文档（TXT、MD、CSV、JSON）"
            onClick={() => fileInput.current?.click()}
          >
            <Plus />
          </button>
          <i className="line" />
          <details
            ref={menu}
            onKeyDown={(e) => {
              if (e.key === "Escape") menu.current!.open = false;
            }}
          >
            <summary>
              <Palette />
              {style}
              <ChevronDown size={14} />
            </summary>
            <div className="menu">
              {styles.map((s, i) => (
                <button
                  key={s}
                  className={style === s ? "selected" : ""}
                  onClick={() => {
                    setStyle(s);
                    menu.current!.open = false;
                    textInput.current?.focus();
                  }}
                >
                  <i className={"swatch swatch" + i} />
                  {s}
                  {style === s && <Check />}
                </button>
              ))}
            </div>
          </details>
        </div>
        <div className="inline">
          {value && !compact && (
            <span className="hint">Shift + Enter 换行</span>
          )}
          {stop ? (
            <button
              className="go"
              title="停止生成"
              aria-label="停止生成"
              onClick={stop}
            >
              <Square fill="white" size={15} />
            </button>
          ) : (
            <button
              className="go"
              title="生成应用"
              aria-label="生成应用"
              onClick={() =>
                value.trim() ? submit() : textInput.current?.focus()
              }
            >
              {compact ? (
                <ArrowUp />
              ) : (
                <>
                  开始生成 <ArrowRight />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
