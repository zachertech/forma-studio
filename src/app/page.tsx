"use client";
import { useEffect, useState } from "react";
import { Home } from "@/components/Home";
import { Studio } from "@/components/Studio";
import { projects, type Project } from "@/lib/projects";

export default function Page() {
  const [list, setList] = useState<Project[]>([]);
  const [current, setCurrent] = useState<{
    project: Project;
    prompt?: string;
    verifyStarter?: boolean;
  }>();
  const [warning, setWarning] = useState("");
  const [mine, setMine] = useState(false);
  function error() {
    setWarning("浏览器存储不可用，改动可能无法保存。请检查存储空间和权限。");
  }
  useEffect(() => {
    let active = true;
    const sync = async () => {
      try {
        const all = await projects.list();
        if (!active) return;
        setList(all);
        const project = all.find((p) => location.hash === "#project/" + p.id);
        setCurrent(project ? { project } : undefined);
      } catch {
        error();
      }
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => {
      active = false;
      window.removeEventListener("hashchange", sync);
    };
  }, []);
  function save(project: Project) {
    setList((old) => [project, ...old.filter((p) => p.id !== project.id)]);
    projects.save(project).catch(error);
  }
  function open(project: Project, prompt?: string) {
    const verifyStarter = !list.some((p) => p.id === project.id) && !prompt;
    if (verifyStarter) save(project);
    history.pushState(null, "", "#project/" + project.id);
    setCurrent({ project, prompt, verifyStarter });
    window.scrollTo(0, 0);
  }
  function back() {
    history.replaceState(null, "", location.pathname);
    setMine(true);
    setCurrent(undefined);
  }
  return (
    <>
      {warning && (
        <div className="toast" role="alert">
          {warning}
          <button onClick={() => setWarning("")}>关闭</button>
        </div>
      )}
      {current ? (
        <Studio
          key={current.project.id}
          initial={current.project}
          request={current.prompt}
          verifyStarter={current.verifyStarter}
          back={back}
          save={save}
        />
      ) : (
        <Home
          list={list}
          open={open}
          initialMine={mine}
          remove={(p) => {
            projects
              .remove(p.id)
              .then(() => setList((old) => old.filter((i) => i.id !== p.id)))
              .catch(error);
          }}
        />
      )}
    </>
  );
}
