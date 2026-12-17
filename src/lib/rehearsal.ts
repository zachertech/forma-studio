import type { Scenario } from "./scenario";
export type Rehearsal = { plan: Scenario; pace: number; reloading: boolean };

// Injected inside the opaque-origin frame, in the same closure as the ephemeral
// storage map. The only variable content is escaped JSON, never model JS.
export function rehearsalScript(run: Rehearsal) {
  const config = JSON.stringify(run).replaceAll("<", "\\u003c");
  return `
  // Synthetic events cannot grant focus in an opaque sandbox.
  HTMLElement.prototype.focus=()=>{};
  addEventListener("load",async()=>{
    const {plan,pace,reloading}=${config};
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const steps=plan.steps, tests=steps.filter(s=>s[0]==="expect");
    const finalStart=steps.reduce((start,[op],i)=>op==='expect'?start:i+1,0);
    function visible(el) {
      if(!el || !el.getClientRects().length) return false;
      const box=el.getBoundingClientRect();
      if(box.width<1 || box.height<1)return false;
      for(let p=el;p;p=p.parentElement){
        const css=getComputedStyle(p);
        if(css.visibility!=='visible' || Number(css.opacity)===0 || css.clipPath==='inset(50%)')return false;
        if(css.clip!=='auto' && (css.clip==='rect(0px, 0px, 0px, 0px)' || p.offsetWidth<=1 || p.offsetHeight<=1))return false;
        if(css.overflow==='hidden' && p.offsetWidth<=1 && p.offsetHeight<=1)return false;
      }
      return true;
    }
    function find(id){
      const el=document.getElementById(id);
      return visible(el)?el:null;
    }
    function matches([,id,text]){
      const el=find(id); if(!el)return false;
      // innerText includes visually clipped screen-reader labels. Inspect
      // text nodes and their ancestors before accepting an assertion.
      const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
      let actual='';
      for(let node=walk.nextNode();node;node=walk.nextNode()){
        if(node.textContent && visible(node.parentElement)) actual+=node.textContent;
      }
      actual=actual.replace(/\\s+/g,' ');
      // A progress label containing 100% must never satisfy 0%.
      for(let i=actual.indexOf(text);i>=0;i=actual.indexOf(text,i+1)){
        if (/^[0-9]/.test(text) && /[0-9][.,]?$/.test(actual.slice(Math.max(0,i-2),i))) continue;
        if (/[0-9]$/.test(text) && /^[.,]?[0-9]/.test(actual.slice(i+text.length))) continue;
        return true;
      }
      return false;
    }
    function point(el) {
      if(pace<300)return;
      const rect=el.getBoundingClientRect(); if(rect.bottom>innerHeight || rect.top<0)el.scrollIntoView({block:"center",behavior:"instant"});
      el.animate?.([{outline:"3px solid #875cff",outlineOffset:"3px"},{outline:"3px solid transparent",outlineOffset:"6px"}],{duration:pace+100});
    }
    try{
      await wait(pace);
      if(plan.kind){
        const content=document.body;
        if(!content || (!content.innerText.trim() && !Array.from(content.querySelectorAll("img,svg,canvas,video")).some(visible))) return send("blocked","未找到可见页面内容");
        point(content);
        await wait(pace);send('step',1);
        if(document.documentElement.scrollWidth>innerWidth+2)return send('blocked','内容超出窗口宽度');
        await wait(pace);send('step',2);
        if(plan.kind==="missing")return send("blocked","没有可执行的交互步骤，请为可见控件和结果设置 id 并补充验收步骤");
        return send('checked',{});
      }
      const before=new Map(values);
      if(!reloading && tests.length && tests.every(matches))return send('blocked','初始画面已含全部预期文字，无法证明操作生效');
      for(let i=0;i<steps.length;i++){
        const [op,id,text]=steps[i];
        if(reloading && i<finalStart)continue;
        let el=find(id);
        for(let retry=0;retry<8&&(!el||(op==='expect'&&!matches(steps[i])));retry++){
          await wait(75);el=find(id);
        }
        if(!el)return send('blocked','找不到可见元素 #'+id);
        point(el);
        if(op==='fill'){
          if(!el.matches('input:not([type=password]):not([type=file]),textarea,select')||el.disabled||el.readOnly)return send('blocked','输入框不可用');
          el.value=text;
          if(el.value!==text)return send('blocked','输入框未接受测试值');
          el.dispatchEvent(new Event('input',{bubbles:true}));
          el.dispatchEvent(new Event('change',{bubbles:true}));
        }else if(op==='click'){
          if(el.matches(':disabled,[aria-disabled=true],a[href],input[type=file]') || !el.click)return send('blocked','控件不可点击');
          el.click();
        }else if(!matches(steps[i])){
          const actual=el.innerText?.trim()??'';
          const hint=actual.includes(text)?'，请检查数字或 CSS 裁剪样式':/^[0-9.,%+-]{1,18}$/.test(actual)?'，实际显示「'+actual+'」':'';
          return send('blocked',(reloading?'重载后':'操作后')+'未显示「'+text+'」'+hint);
        }
        await wait(reloading?Math.floor(pace/2):pace);
        if(!reloading)send('step',i+1);
      }
      if(reloading && !consumed.size) return send("blocked","应用没有读取传入的测试记录");
      if(!reloading && plan.reload && !Array.from(values).some(([key,value])=>before.get(key)!==value)){
        return send("checked",{});
      }
      send('checked',Object.fromEntries(values));
    }catch{ send('blocked','控件操作发生异常') }
  },{once:true});
  `;
}
