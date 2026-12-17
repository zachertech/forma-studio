import { canvasCheck } from "./canvas";
import { rehearsalScript, type Rehearsal } from "./rehearsal";
import type { AppData } from "./projects";

// The parent accepts messages only from the mounted frame with its current nonce.
export function previewSource(
  html: string,
  data: AppData,
  nonce: string,
  run?: Rehearsal,
) {
  const seed = JSON.stringify(Object.entries(data)).replaceAll("<", "\\u003c");
  return (
    `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'; object-src 'none'; connect-src 'none'; frame-src 'none'"><script>
 (()=>{
 const values=new Map(${seed})
 const restored=new Set(values.keys()), consumed=new Set()
 const send=(type,payload)=>parent.postMessage({nonce:'${nonce}',type,payload},'*')
 let scheduled=false
 function changed(){if(!scheduled){scheduled=true;queueMicrotask(()=>{scheduled=false;send('save',Object.fromEntries(values))})}}
 const storage={
   get length(){return values.size},
   getItem(k){k=String(k);if(restored.has(k))consumed.add(k);return values.get(k)??null},
   setItem(k,v){k=String(k);restored.delete(k);values.set(k,String(v));changed()},
   removeItem(k){k=String(k);restored.delete(k);values.delete(k);changed()},
   clear(){restored.clear();values.clear();changed()},
   key(i){return Array.from(values.keys())[i]??null}
 }
 Object.defineProperty(window,'localStorage',{value:storage})
 addEventListener('error',e=>send('error',String(e.message||'Script error').slice(0,300)))
 addEventListener('unhandledrejection',e=>send('error',String(e.reason).slice(0,300)))
 addEventListener('DOMContentLoaded',()=>send('ready',document.body?.children.length||document.body?.textContent.trim()?'ok':'empty'))
 document.addEventListener('click',e=>{
   const link=e.target.closest?.('a')
   if(link&&!link.getAttribute('href')?.startsWith('#'))e.preventDefault()
 },true)
 ${run ? rehearsalScript(run) : /<canvas\b/i.test(html) ? canvasCheck : ""}
 })()
 </script>` + html.replace(/<!doctype[^>]*>/i, "")
  );
}
export function isAppData(input: unknown): input is AppData {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  const entries = Object.entries(input);
  return (
    entries.length <= 500 &&
    entries.every(([, v]) => typeof v === "string") &&
    JSON.stringify(input).length <= 512000
  );
}
