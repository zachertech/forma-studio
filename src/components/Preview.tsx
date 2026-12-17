import { useEffect, useRef, useState } from "react";
import { projects, type AppData } from "@/lib/projects";
import { previewSource, isAppData } from "@/lib/sandbox";

type Props = {
  projectId: string;
  html: string;
  readOnly?: boolean;
  check?: (issue: string) => void;
  onIssue?: (message: string) => void;
};
export function Preview({ projectId, html, readOnly, check, onIssue }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const handlers = useRef({ check, onIssue });
  handlers.current = { check, onIssue };
  const [source, setSource] = useState("");
  useEffect(() => {
    let active = true,
      finished = false;
    let timer: ReturnType<typeof setTimeout>;
    const nonce = crypto.randomUUID();
    function finish(issue: string) {
      if (!active || finished) return;
      finished = true;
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
      if (type === "ready" && handlers.current.check) {
        clearTimeout(timer);
        timer = setTimeout(
          () => finish(payload === "empty" ? "空白页面" : ""),
          550,
        );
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
        timer = setTimeout(() => finish("预览加载超时"), 5000);
      setSource(previewSource(html, data, nonce));
    }
    projects
      .read(projectId)
      .then(load)
      .catch(() => {
        if (active)
          handlers.current.onIssue?.(
            "无法读取应用数据，请检查浏览器存储权限。",
          );
      });
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener("message", receive);
    };
  }, [projectId, html, readOnly]);
  return source ? (
    <iframe
      ref={frame}
      title={check ? "运行检查" : "应用预览"}
      className={check ? "probe" : "preview"}
      sandbox="allow-scripts allow-forms"
      referrerPolicy="no-referrer"
      srcDoc={source}
    />
  ) : null;
}
