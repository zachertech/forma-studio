import { browserDeadline } from "@/lib/idle";
import { useEffect, useRef, useState } from "react";
import { projects, type AppData } from "@/lib/projects";
import { canvasIssue } from "@/lib/canvas";
import { previewSource, isAppData } from "@/lib/sandbox";

type Props = {
  projectId: string;
  html: string;
  readOnly?: boolean;
  compact?: boolean;
  check?: (issue: string) => void;
  onIssue?: (message: string) => void;
};
export function Preview({
  projectId,
  html,
  readOnly,
  check,
  onIssue,
  compact,
}: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const handlers = useRef({ check, onIssue });
  handlers.current = { check, onIssue };
  const [source, setSource] = useState("");
  useEffect(() => {
    let active = true,
      finished = false;
    let timer: ReturnType<typeof setTimeout>;
    let deadline: ReturnType<typeof browserDeadline> | undefined;
    let observer: ResizeObserver | undefined;
    const hasCanvas = /<canvas\b/i.test(html);
    let ready = false,
      measured = !hasCanvas;
    const complete = () => {
      if (!finished && ready && measured && handlers.current.check) {
        deadline?.stop();
        clearTimeout(timer);
        timer = setTimeout(() => finish(""), hasCanvas ? 200 : 550);
      }
    };
    const nonce = crypto.randomUUID();
    function finish(issue: string) {
      if (!active || finished) return;
      finished = true;
      deadline?.stop();
      clearTimeout(timer);
      if (handlers.current.check) handlers.current.check(issue);
      else if (issue) handlers.current.onIssue?.(issue);
    }
    function receive(e: MessageEvent) {
      if (
        e.origin !== "null" ||
        e.source !== frame.current?.contentWindow ||
        e.data?.nonce !== nonce
      )
        return;
      const { type, payload } = e.data;
      if (type === "error") {
        const message = String(payload).slice(0, 300);
        // Never forward an exception containing a user record to a model.
        if (handlers.current.check)
          finish(
            "启动脚本报错 " +
              (message.match(/(?:Type|Range|Reference|Syntax)Error/)?.[0] ??
                ""),
          );
        else handlers.current.onIssue?.(message);
      }
      if (type === "canvas") {
        const issue = canvasIssue(payload);
        if (issue) return finish((compact ? "手机视图 · " : "") + issue);
        measured = true;
        complete();
      }
      if (type === "ready" && handlers.current.check) {
        if (payload === "empty") return finish("空白页面");
        ready = true;
        complete();
      }
      if (type === "save" && !handlers.current.check && !readOnly) {
        if (isAppData(payload))
          projects
            .write(projectId, payload)
            .catch(() =>
              handlers.current.onIssue?.(
                "应用数据保存失败，请检查浏览器存储空间。",
              ),
            );
        else handlers.current.onIssue?.("应用数据超过保存限制。");
      }
    }
    function load(data: AppData) {
      if (!active) return;
      window.addEventListener("message", receive);
      if (handlers.current.check)
        deadline = browserDeadline(() => finish("预览加载超时"));
      // A newly mounted iframe may still have its 300px default width or
      // be hidden behind the code tab. Wait for a real layout before running JS.
      observer = new ResizeObserver(([entry]) => {
        if (!active || !entry.contentRect.width || !entry.contentRect.height)
          return;
        observer?.disconnect();
        setSource(previewSource(html, data, nonce));
      });
      observer.observe(frame.current!);
    }
    projects
      .read(projectId)
      .then(load)
      .catch(() => {
        if (active) finish("无法读取应用数据，请检查浏览器存储权限。");
      });
    return () => {
      active = false;
      observer?.disconnect();
      deadline?.stop();
      clearTimeout(timer);
      window.removeEventListener("message", receive);
    };
  }, [projectId, html, readOnly, compact]);
  return (
    <iframe
      ref={frame}
      title={check ? "运行检查" : "应用预览"}
      className={check ? (compact ? "probe phoneProbe" : "probe") : "preview"}
      inert={!!check}
      sandbox="allow-scripts allow-forms"
      referrerPolicy="no-referrer"
      srcDoc={source || undefined}
    />
  );
}
