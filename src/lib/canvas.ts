// Run inside the opaque frame. No canvas pixels or project data leave it.
// Target a single active play surface, not intentionally hidden backing buffers.
export const canvasCheck = `
function canvasProblem(){
  const canvases=Array.from(document.querySelectorAll("canvas")).filter(el=>
    el.getAttribute("aria-hidden")!=="true" && el.getClientRects().length &&
    getComputedStyle(el).visibility==="visible"
  );
  if(canvases.length!==1 || innerWidth<1 || innerHeight<1)return "";
  const canvas=canvases[0], r=canvas.getBoundingClientRect();
  if(!canvas.width || !canvas.height || r.width<1 || r.height<1) return "zero";
  // Large worlds can be scrollable. Only flag clipped, non-scrollable layouts.
  for(let p=canvas.parentElement;p;p=p.parentElement){
    const css=getComputedStyle(p);
    const closed=axis=>axis==="hidden" || axis==="clip";
    if(closed(css.overflowY) && r.height>p.clientHeight+2 ||
       closed(css.overflowX) && r.width>p.clientWidth+2)return "clipped";
  }
  return "";
}
addEventListener("load",()=>setTimeout(()=>send("canvas",canvasProblem()),350),{once:true});
`;

export function canvasIssue(value: unknown) {
  if (value === "zero")
    return "画布宽高为零，无法显示或点击。请按容器尺寸自适应，避免将缩放倍数向下取整。";
  if (value === "clipped")
    return "画布超出可见区域且被裁切。请按可用宽度和高度等比缩放，保留操作区。";
  return "";
}
