import { useEffect, useState } from "react";
import { ArrowUpRight, Check, Code2, LoaderCircle } from "lucide-react";
import { scenarioFrom } from "@/lib/scenario";
import { Logo } from "./UI";

type Props = {
  status: string;
  source: string;
  viewCode: () => void;
  compact?: boolean;
  goal?: string;
};

export function Building({ status, source, viewCode, compact, goal }: Props) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(
      () => setSeconds(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  const target = goal ?? scenarioFrom(source.slice(0, 2400))?.goal;
  const testing = /检查|验收|复查/.test(status);
  const step = testing ? 2 : source || status.includes("修复") ? 1 : 0;
  const activity =
    status !== "正在生成应用"
      ? status
      : /<script\b/i.test(source)
        ? "正在编写交互逻辑"
        : /<body\b/i.test(source)
          ? "正在构建页面布局"
          : /<style\b/i.test(source)
            ? "正在设计界面样式"
            : status;
  if (compact)
    return (
      <div className="pipeline">
        {["连接模型", "生成代码", "自动验收与修复"].map((s, i) => (
          <div
            key={s}
            className={i === step ? "working" : i < step ? "done" : ""}
          >
            {i < step ? (
              <Check />
            ) : i === step ? (
              <LoaderCircle className="spin" />
            ) : (
              <i />
            )}
            <span role={i === step ? "status" : undefined}>
              {i === step ? activity : s}
            </span>
            {i === step && <small>{seconds} 秒</small>}
          </div>
        ))}
        <p className="scenario">
          {target
            ? "本轮验收 · " + target
            : "代码生成后将自动检查，失败时尝试修复一次。"}
        </p>
        {!!source && (
          <button onClick={viewCode}>
            <Code2 />
            {source.length.toLocaleString("zh-CN")} 字符 <ArrowUpRight />
          </button>
        )}
      </div>
    );
  return (
    <div className="building">
      <div className="nucleus" aria-hidden>
        <div />
        <div />
        <div />
        <Logo icon />
      </div>
      <h2>{activity}</h2>
      <p>
        {seconds} 秒
        {source
          ? " · 已生成 " + source.length.toLocaleString("zh-CN") + " 字符"
          : ""}
      </p>
      {target && <p className="scenario">本轮验收 · {target}</p>}
      <button className="liveCode" disabled={!source} onClick={viewCode}>
        <span className="bar">
          <Code2 />
          index.html <ArrowUpRight />
        </span>
        <span className="snippet">
          <code>{source.slice(-560) || "…"}</code>
        </span>
      </button>
    </div>
  );
}
