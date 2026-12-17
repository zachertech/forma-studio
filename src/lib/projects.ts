import type { Receipt } from "./scenario";
import { createStore, del, get, values, set } from "idb-keyval";
export type Version = {
  id: string;
  prompt: string;
  html: string;
  created: number;
  note: string;
  receipt?: Receipt;
};
export type Project = {
  id: string;
  name: string;
  versions: Version[];
  candidate?: { html: string; prompt: string; receipt: Receipt };
  updated: number;
};
export type AppData = Record<string, string>;
let db: ReturnType<typeof createStore> | undefined;
const store = () => (db ??= createStore("forma-projects", "projects"));
export const projects = {
  list: async () =>
    (await values<Project>(store())).sort((a, b) => b.updated - a.updated),
  save: (project: Project) => set(project.id, project, store()),
  remove: (id: string) => Promise.all([del(id, store()), del("app:" + id)]),
  read: async (id: string) => (await get<AppData>("app:" + id)) ?? {},
  write: (id: string, data: AppData) => set("app:" + id, data),
};
export function makeVersion(
  prompt: string,
  html: string,
  note: string,
): Version {
  return { id: crypto.randomUUID(), prompt, html, note, created: Date.now() };
}
export function makeProject(name: string, versions: Version[] = []): Project {
  return { id: crypto.randomUUID(), name, versions, updated: Date.now() };
}
