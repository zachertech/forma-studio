import { withPlan } from "./scenario";
const shell = (
  name: string,
  style: string,
  body: string,
  script: string,
) => `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${name}</title>
<style>
*{box-sizing:border-box}
body{margin:0;font:15px/1.5 system-ui,sans-serif;color:#1d1e21}
button,input,select{font:inherit;color:inherit;border:0;border-radius:10px;padding:10px 14px}
button{background:#19191c;color:white;cursor:pointer;font-weight:500}
button:hover{filter:brightness(1.14)}
main{max-width:1050px;padding:34px 5%;margin:auto}
header,.row{display:flex;align-items:center;justify-content:space-between;gap:12px}
h1,h2,p{margin:0}h1{font-size:24px;letter-spacing:-.6px}
span,small{display:inline-block}small{font-size:14px;color:#71717a}
form{display:flex;gap:10px;flex-wrap:wrap;margin:24px 0}input{flex:1;min-width:100px;background:#fff;border:1px solid #0002}
${style}
</style>
</head>
<body>
${body}
<script>
const $=s=>document.querySelector(s);
${script}
</script>
</body>
</html>`;
const wallet = shell(
  "Porch · 轻记账",
  `
body{background:#f8f8fc}header b{display:inline-block;background:#705ae9;color:white;border-radius:12px;padding:0 10px;transform:rotate(-9deg);margin-right:6px}
.grid{display:grid;grid-template-columns:1.7fr 1fr;gap:18px;margin-top:28px}
article{padding:24px;border-radius:20px;background:white;border:1px solid #19193710;min-width:0}
article:first-child{background:#e9e5ff;position:relative;overflow:hidden}
h2{font-size:42px;letter-spacing:-1px}h3{margin:0 0 14px;font-size:18px}
svg{width:100%;height:142px;display:block;overflow:visible}
#list div{border-bottom:1px solid #eee;padding:14px 0;overflow-wrap:anywhere}
#list button{background:transparent;color:#888;padding:0 5px;margin-left:8px}form button{background:#6854db}
.dot{width:10px;height:10px;border-radius:50%;margin-right:9px}
#summary{display:grid;gap:11px}#summary div{overflow-wrap:anywhere}
@media(max-width:650px){.grid{grid-template-columns:1fr}article{padding:18px}main{padding:20px 4%}}
`,
  `
<main>
<header><h1><b>p</b> Porch</h1><button id="add">＋ 记一笔</button></header>
<div class="grid">
<article><div class="row"><span>累计支出</span><small>支出趋势 ↗</small></div>
<h2 id="total"></h2>
<svg viewBox="0 0 400 130" preserveAspectRatio="none"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#8060ef" stop-opacity=".45"/><stop offset="1" stop-color="#8060ef" stop-opacity="0"/></linearGradient></defs><path d="M0 30H400M0 75H400M0 120H400" stroke="#a193dc55" stroke-dasharray="4 8"/><path id="area" fill="url(#g)"/><path id="line" stroke="#7852ee" stroke-width="4" fill="none"/></svg></article>
<article><h3>分类支出</h3><section id="summary"></section></article>
</div>
<form><input required maxlength="28" placeholder="消费内容" id="desc"><input required type="number" min=".01" max="999999" step=".01" placeholder="金额" id="amount"><select id="category" aria-label="分类"><option>餐饮</option><option>购物</option><option>交通</option><option>生活</option><option>其他</option></select><button id="save">保存记录</button></form>
<h3>最近交易</h3><div id="list"></div>
</main>`,
  `
const colors=['#8662ed','#f4b962','#65adfd','#71c7af','#f48493'];
let items=JSON.parse(localStorage.getItem('expenses')||'null')||[18,87,64,163,134,262,168,118,149,94,216,244,187,327].map((n,i)=>({title:['午餐','书店','打车','鲜花','电影'][i%5],amount:n,category:i%5}));
function render(){
 const fmt=n=>'¥ '+n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
 $('#total').textContent=fmt(items.reduce((s,i)=>s+i.amount,0));
 const data=items.slice(-20).map(i=>i.amount);
 if(data.length<2)data.unshift(0);
 const points=data.map((v,i)=>[400*i/Math.max(1,data.length-1),122-110*v/Math.max(...data,1)]);
 let d='M'+points[0];
 for(let i=1;i<points.length;i++){
  const [x,y]=points[i], [a,b]=points[i-1], m=(x+a)/2;
  d+=' C'+m+' '+b+' '+m+' '+y+' '+x+' '+y;
 }
 $('#line').setAttribute('d',d);
 $('#area').setAttribute('d',d+' L400 130H0Z');
 $('#summary').replaceChildren();
 Array.from($('#category').options).forEach((opt,i)=>{
  const row=document.createElement('div');row.className='row';
  const caption=document.createElement('span');
  const dot=document.createElement('span');dot.className='dot';dot.style.background=colors[i];
  caption.append(dot,opt.text);
  row.append(caption,fmt(items.filter(it=>it.category===i).reduce((s,it)=>s+it.amount,0)));$('#summary').append(row)
 });
 $('#list').replaceChildren();
 items.forEach((item,i)=>{
  const row=document.createElement('div');row.className='row';
  const cost=document.createElement('span');cost.textContent=fmt(item.amount);
  const remove=document.createElement('button');remove.textContent='×';remove.title='删除记录';
  remove.onclick=()=>{items.splice(i,1);save()};cost.append(remove);
  row.append(item.title,cost);$('#list').prepend(row);
 });
}
function save(){localStorage.setItem('expenses',JSON.stringify(items));render()}
$('#add').onclick=()=>$('#desc').focus();
$('form').onsubmit=e=>{e.preventDefault();items.push({title:$('#desc').value,amount:Number($('#amount').value),category:$('#category').selectedIndex});e.target.reset();save()};
render();
`,
);
const focus = shell(
  "Dusk · 专注时钟",
  `
body{background:#1e2334;color:#fff;text-align:center;overflow-x:hidden}
canvas{position:fixed;inset:0;width:100%;height:100%;z-index:-1}
header{padding:24px 5%;position:absolute;top:0;width:100%}
header span{font-weight:550;font-size:15px;letter-spacing:1px}
main{min-height:100svh;display:grid;place-content:center;justify-items:center;padding:90px 0}
nav{background:#352c334f;border:1px solid #ffffff45;border-radius:40px;padding:4px;backdrop-filter:blur(18px)}
button{border-radius:60px;color:white;background:transparent;padding:9px 18px;font-size:15px}
.active,#toggle{background:white;color:#232327}
#time{font-size:clamp(70px,16vw,150px);font-weight:450;line-height:1.38;letter-spacing:-.04em;font-variant-numeric:tabular-nums;text-shadow:0 4px 32px #3225402e}
#toggle{min-width:128px;font-size:18px;font-weight:600}
#reset{border:1px solid #fff8;background:#fff2;font-size:22px;width:49px;height:49px;padding:0}
`,
  `
<canvas></canvas>
<header><h1>◒ Dusk</h1><span id="count"></span></header>
<main>
<nav><button class="active">专注</button><button>短休息</button><button>长休息</button></nav>
<div id="time"></div>
<div class="row"><button id="toggle">开始专注</button><button id="reset" aria-label="重置">↺</button></div>
</main>
`,
  `
const c=$('canvas'),ctx=c.getContext('2d'); c.width=1500;c.height=900;
const sky=ctx.createLinearGradient(0,0,0,900);
['#655893','#ca8598','#ffb076','#ffcd91','#513f55'].forEach((color,i)=>sky.addColorStop(i/4,color));ctx.fillStyle=sky;ctx.fillRect(0,0,1500,900);
ctx.beginPath();ctx.arc(1160,412,64,0,7);ctx.fillStyle='#ffe7a9';ctx.fill();
let seed=1234;function rand(){seed=(seed*16807)%2147483647;return seed/2147483647}
for(let i=0;i<2000;i++){ctx.fillStyle='rgba(255,255,255,'+rand()/2+')';ctx.fillRect(rand()*1500,rand()*550,rand()*2,rand()*2)}
;['#b76c74','#95576a','#65465e','#433651','#2d2842','#191d32'].forEach((color,i)=>{
 ctx.beginPath();ctx.moveTo(0,900);let noise=0;
 for(let x=0;x<=1500;x++){
  noise=.986*noise+rand()*5-2.5;
  const y=465+i*72+78*Math.sin(x/345+i)+34*Math.cos(x/153-i)+20*Math.sin(x/55+2*i)+noise;
  ctx.lineTo(x,y-(i>2?rand()*17:0));
 }
 ctx.lineTo(1500,900);ctx.fillStyle=color;ctx.fill();
});
let state=JSON.parse(localStorage.getItem('timer')||'null')||{mode:0,remaining:1500,end:0,count:0};
function save(){localStorage.setItem('timer',JSON.stringify(state));show()}
function reset(mode){state.mode=mode;state.remaining=[1500,300,900][mode];state.end=0;save()}
const buttons=document.querySelectorAll('nav button');
buttons.forEach((b,i)=>b.onclick=()=>reset(i));
function show(){
 let t=state.end?Math.max(0,Math.ceil((state.end-Date.now())/1000)):state.remaining;
 if(!t&&state.end){if(!state.mode)state.count++;reset(state.mode?0:1);return}
 $('#time').textContent=[Math.floor(t/60),t%60].map(v=>String(v).padStart(2,'0')).join(':');
 $('#toggle').textContent=state.end?'暂停':(state.mode?'开始休息':'开始专注');
 $('#count').textContent='已专注 '+state.count+' 次';
 buttons.forEach((b,i)=>b.classList.toggle('active',i===state.mode));
}
$('#reset').onclick=()=>reset(state.mode);
$('#toggle').onclick=()=>{
 if(state.end){state.remaining=Math.max(1,Math.ceil((state.end-Date.now())/1000));state.end=0}
 else state.end=Date.now()+state.remaining*1000;
 save()
};
show();setInterval(show,250);
`,
);
const habit = shell(
  "Sprout · 习惯打卡",
  `
body{background:#f0f3ea;color:#193a2b}
header{margin-bottom:28px}button{background:#214d3a}h1{letter-spacing:-1px;font-size:27px}
section{background:#fff;border-radius:24px;padding:25px}
article{display:grid;grid-template-columns:minmax(100px,1fr) repeat(7,minmax(32px,1fr));align-items:center;gap:10px;margin:11px 0;text-align:center}
article b{text-align:left;overflow-wrap:anywhere;font-size:15px}
article button{height:48px;padding:0;background:#eff4ec;color:#236534;border-radius:10px;font-size:21px}
article button.on{background:#c6f280}article button:hover{box-shadow:0 0 0 2px #7db74c}article button:disabled{opacity:.5;cursor:auto;box-shadow:none}
aside{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:15px}
strong{font-size:20px}
article.top{color:#64816f;font-size:13px}form{margin-top:18px}#status{color:#317f42;font-weight:bold}
@media(max-width:640px){section{padding:14px}article{grid-template-columns:minmax(66px,1fr) repeat(7,1fr);gap:4px}article button{height:36px}article b{font-size:12px}main{padding:18px 3%}}
`,
  `
<main>
<header><h1>☘ Sprout</h1><button id="add">＋ 添加习惯</button></header>
<section><aside><strong>习惯打卡</strong><span id="status"></span></aside><div id="grid"></div></section>
<form><input id="habit" required maxlength="14" placeholder="输入要养成的习惯"><button id="create">创建</button></form>
</main>
`,
  `
const dates=Array.from({length:7},(_,i)=>{let d=new Date();d.setDate(d.getDate()+i-6);return d.toLocaleDateString('sv-SE')});
let habits=JSON.parse(localStorage.getItem('habits')||'null')||['晨跑','阅读','冥想','多喝水','早睡'].map((name,i)=>({name,days:dates.filter((d,j)=>(j+i*2)%5<3)}));
function save(){localStorage.setItem('habits',JSON.stringify(habits));render()}
function render(){
 const grid=$('#grid');grid.replaceChildren();
 const top=document.createElement('article');top.className='top';
 top.append(document.createElement('b'));
 for(const date of dates){const el=document.createElement('span');el.textContent=date.slice(5).replace('-','/');top.append(el)}
 grid.append(top);
 habits.forEach(h=>{
  let row=document.createElement('article'),label=document.createElement('b');label.textContent=h.name;row.append(label);
  dates.forEach(date=>{
   const b=document.createElement('button'),on=h.days.includes(date);
   b.title=h.name+' '+date;b.setAttribute('aria-pressed',String(on));b.textContent=on?'✓':'';
   if(on)b.className='on';
   b.onclick=()=>{if(on)h.days=h.days.filter(v=>v!==date);else h.days.push(date);save()};
   row.append(b)
  });grid.append(row)
 });
 $('#status').textContent='今日完成 '+habits.filter(h=>h.days.includes(dates[6])).length+' / '+habits.length;
}
$('#add').onclick=()=>$('input').focus();
$('form').onsubmit=e=>{e.preventDefault();if(!$('input').value.trim())return;habits.push({name:$('input').value.trim(),days:[]});e.target.reset();save()};
render();
`,
);
const wave = shell(
  "Flux · 光波实验室",
  `
body{background:#0b0b13;color:white;overflow:hidden}
canvas{position:fixed;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair}
header{position:absolute;inset:0 0 auto;padding:4vh 5%}
h1{font-weight:550;font-size:clamp(28px,4.4vw,52px);letter-spacing:-.05em}
small{font-size:12px;color:#cfcfe2;margin-left:14px;font-weight:450;letter-spacing:.18em}
footer{position:absolute;bottom:5%;left:50%;transform:translateX(-50%);border:1px solid #fff3;background:#fff1;backdrop-filter:blur(14px);padding:6px 12px;border-radius:32px;display:flex;align-items:center;gap:8px}
input{width:clamp(70px,25vw,172px);accent-color:#dcc7ff;margin:0}
button{background:none;white-space:nowrap;border-radius:25px}
header button{border:1px solid #fff4;padding:9px 18px}
button:hover{background:#fff2}
@media(max-width:420px){small{display:none}footer{gap:0}input{min-width:65px}}
`,
  `<canvas></canvas><header><h1>Flux<small>光波实验室</small></h1><button id="toggle">暂停</button></header>
<footer><button id="color">配色</button><input type="range" aria-label="振幅" id="amp" min="10" max="90"><button id="shape">波形</button></footer>`,
  `
const c=$('canvas'),ctx=c.getContext('2d'),amp=$('#amp');
const palettes=[['#378bff','#a872ff','#fd84de'],['#28bdb1','#87f6c9','#5090ff'],['#f65720','#ff9c42','#ffe69a']];
let state=JSON.parse(localStorage.getItem('flux')||'null')||{color:0,shape:0,amp:52};
let visible=false,prev=0,t=.4,x=.5,y=.5,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,frame;
amp.value=state.amp;
function draw(){
 const w=c.width,h=c.height;
 ctx.clearRect(0,0,w,h);
 const grad=ctx.createLinearGradient(0,0,w,h/3);palettes[state.color].forEach((v,i)=>grad.addColorStop(i/2,v));
 ctx.strokeStyle=grad;ctx.globalCompositeOperation='lighter';ctx.lineWidth=1.6;
 for(let j=0;j<90;j++){
  const k=j/90-.5;
  ctx.globalAlpha=.16+.28*(1-Math.abs(k)*2);
  ctx.beginPath();
  for(let i=0;i<=300;i++){
   const u=i/300,a=7*u+t+x*5+k*3.6;
   const v=[Math.sin(a)+.44*Math.sin(a*1.9+k*2+t),Math.sin(a*1.7+k)*Math.cos(6*u+4*k-t),Math.sin(2*a+k)+.63*Math.cos(4*u-5*k+t)][state.shape];
   ctx.lineTo(u*w,h*(.5+v*state.amp/290+(y-.5)*.35+k*.16));
  }
  ctx.stroke()
 }
}
function resize(){c.width=(innerWidth||900)*1.5;c.height=(innerHeight||518)*1.5;draw()}
function colorLabel(){$('#color').textContent=['星云','薄荷','暮光'][state.color]+' ↻'}
colorLabel();
function save(){localStorage.setItem('flux',JSON.stringify(state));colorLabel();draw()}
function tick(now){if(now-prev>30){t+=.018;draw();prev=now}frame=requestAnimationFrame(tick)}
function run(){cancelAnimationFrame(frame);$('#toggle').textContent=playing?'暂停':'播放';if(playing&&visible&&!document.hidden)frame=requestAnimationFrame(tick)}
$('#toggle').onclick=()=>{playing=!playing;run()};
$('#color').onclick=()=>{state.color=(state.color+1)%3;save()};
$('#shape').onclick=()=>{state.shape=(state.shape+1)%3;save()};
amp.oninput=()=>{state.amp=+amp.value;save()};
c.onpointermove=e=>{x=e.clientX/innerWidth;y=e.clientY/innerHeight;if(!playing)draw()};
new ResizeObserver(resize).observe(c);new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;run()}).observe(c);document.addEventListener('visibilitychange',run);resize();run();
`,
);

const radio = shell(
  "Side A · 黑胶电台",
  `
body{color:#24221e;background:#ff6536}
main{min-height:100svh;display:flex;flex-direction:column;justify-content:space-between;gap:26px;width:min(100%,1100px)}
header{border-bottom:2px solid;padding-bottom:12px}
section{display:flex;align-items:center;justify-content:space-between;gap:12px}
h1{font-size:clamp(64px,11vw,124px);letter-spacing:-.055em;line-height:.94;max-width:3.2em;font-weight:800}
b{font-size:17px}p{margin-top:16px;font-weight:600}
#disc{flex:none;width:min(38vw,51vh);aspect-ratio:1;border-radius:50%;background:repeating-radial-gradient(circle,#111 0 2px,#242424 3px 4px);display:grid;place-items:center;box-shadow:0 14px 14px #34170649;position:relative}
#disc:before{content:'';position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 20deg,#0008,#fff3,#0007,#fff1,#0005,#fff3,#0008)}
#disc span{display:grid;place-items:center;border-radius:50%;width:42%;aspect-ratio:1;background:repeating-conic-gradient(#fee4a1 0 15deg,#ef6f37 15deg 30deg);animation:rotate 5s linear infinite;animation-play-state:paused}
#disc span:before{content:'';width:28%;aspect-ratio:1;border:8px solid #fde8a5;border-radius:50%;background:#161616}
@keyframes rotate{to{transform:rotate(360deg)}}
nav{justify-content:center!important}
button{border:1px solid #231f1c;border-radius:40px;background:none;color:#201f1c;padding:10px 20px}
#play{background:#201f1c;color:#ffecd9;min-width:110px}
@media(max-width:580px){section{flex-direction:column-reverse;text-align:center;gap:32px}#disc{width:min(63vw,31vh)}h1{font-size:52px;max-width:8em}button{padding:9px 14px}}
`,
  `<main><header><b>◉ Side A</b><strong>AMBIENT RADIO</strong></header>
<section><div><h1 id="track"></h1><p></p></div><div id="disc"><span></span></div></section>
<nav class="row"><button id="prev" aria-label="上一首">←</button><button id="play">▶ 播放</button><button id="next" aria-label="下一首">→</button></nav></main>`,
  `
const tracks=[['Solar Drift','#ff683c',[130.81,196,246.94,293.66,329.63]],['Cool Air','#adcdec',[146.83,220,261.63,349.23,440]],['Slow Tide','#c3c887',[110,164.81,246.94,261.63,329.63]]];
let index=Number(localStorage.getItem('track'))||0,ctx,bus;
function render(){
 const [title,color]=tracks[index];
 document.body.style.background=color;
 $('h1').textContent=title;
 $('p').textContent='0'+(index+1)+' / 03    ·    环境合成音';
 $('#disc span').style.animationPlayState=bus?'running':'paused';
 $('#play').textContent=bus?'Ⅱ 暂停':'▶ 播放'
}
function stop(){
 if(!bus)return;
 const old=bus,at=ctx.currentTime;
 old.gain.cancelScheduledValues(at);old.gain.setTargetAtTime(0,at,.045);
 old.sources.forEach(node=>node.stop(at+.35));
 bus=null
}
function play(){
 if(!ctx)ctx=new AudioContext();
 ctx.resume();
 const at=ctx.currentTime;
 bus=ctx.createGain();bus.sources=[];
 bus.gain.value=0;bus.gain.linearRampToValueAtTime(.043,at+.55);bus.connect(ctx.destination);
 tracks[index][2].forEach((frequency,i)=>{
   const tone=ctx.createOscillator(),mod=ctx.createOscillator(),depth=ctx.createGain(),gain=ctx.createGain();
   tone.frequency.value=frequency;mod.frequency.value=.09+i*.067;
   gain.gain.value=.56;depth.gain.value=.42;
   mod.connect(depth).connect(gain.gain);tone.connect(gain).connect(bus);
   tone.start();mod.start();bus.sources.push(tone,mod)
 })
}
function shift(delta){const resume=!!bus;stop();index=(index+3+delta)%3;localStorage.setItem('track',index);if(resume)play();render()}
$('#play').onclick=()=>{if(bus)stop();else play();render()};
$('#prev').onclick=()=>shift(-1);$('#next').onclick=()=>shift(1);render();
`,
);
const colors = shell(
  "Tint · 配色灵感",
  `
body{background:#f7f6f1;color:#242425}
main{display:flex;flex-direction:column;height:100svh;gap:24px;padding:26px 4%;min-height:365px}
h1{font-size:32px;letter-spacing:-1.8px}
nav{display:flex;gap:8px}
button{border-radius:30px;background:#242425;color:white;font-size:14px;white-space:nowrap}
#undo{background:transparent;color:#222;border:1px solid #0002}
button:disabled{opacity:.35;cursor:default}
section{display:flex;gap:8px;flex:1}
article{flex:1;border-radius:20px;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding:20px 0;gap:8px}
article button{background:#ffffff40;color:inherit;font-size:13px;font-weight:600;padding:8px 13px}
article button.on{color:white;background:#191919}
article b{font:600 clamp(13px,2.1vw,23px) ui-monospace,monospace}
@media(max-width:610px){section{flex-direction:column}article{flex-flow:row;justify-content:space-between;padding:8px 16px}article b{font-size:18px}nav{gap:4px}button{font-size:13px;padding:10px 12px}}
`,
  `<main><header><h1>Tint.</h1><nav><button id="undo">撤销</button><button id="new">换一组 ↗</button></nav></header><section></section></main>`,
  `
let state=JSON.parse(localStorage.getItem('tint')||'null')||{colors:['#414166','#8880D8','#F6BCD2','#FFE193','#ADD9AD'],locks:[]},last;
function render(){
 const row=$('section');row.replaceChildren();
 state.colors.forEach((v,i)=>{
   const el=document.createElement('article'),b=document.createElement('b'),lock=document.createElement('button');
   const channels=v.slice(1).match(/../g).map(x=>parseInt(x,16));
   el.style.background=v;el.style.color=channels[0]*.3+channels[1]*.58+channels[2]*.12>140?'#171720':'white';
   b.textContent=v;lock.id='lock-'+i;lock.textContent=state.locks[i]?'解锁':'锁定';lock.className=state.locks[i]?'on':'';
   lock.onclick=()=>{state.locks[i]=!state.locks[i];render()};
   el.append(b,lock);row.append(el)
 });
 $('#undo').disabled=!last;$('#new').disabled=state.colors.every((_,i)=>state.locks[i]);
 localStorage.setItem('tint',JSON.stringify(state))
}
$('#new').onclick=()=>{
 last=state.colors;
 const hue=Math.random()*360,brush=document.createElement('canvas').getContext('2d');
 state.colors=last.map((v,i)=>{
   if(state.locks[i])return v;
   brush.fillStyle='hsl('+((hue+i*36)%360)+' 63% '+(40+i*10)+'%)';
   return brush.fillStyle.toUpperCase()
 });render()
};
$('#undo').onclick=()=>{state.colors=last;last=null;render()};
render();
`,
);

export const examples = [
  {
    name: "轻记账",
    label: "个人财务",
    prompt:
      "做一个个人记账应用，可以新增和删除支出，按类别汇总金额，用曲线图展示支出趋势。",
    html: withPlan(wallet, {
      goal: "记录咖啡支出并核对合计",
      steps: [
        ["fill", "desc", "海岸咖啡"],
        ["fill", "amount", "18"],
        ["click", "save", "保存记录"],
        ["expect", "list", "海岸咖啡"],
        ["expect", "total", "2,249.00"],
      ],
      reload: true,
    }),
  },
  {
    name: "专注时钟",
    label: "效率工具",
    prompt:
      "做一个番茄专注时钟，背景是落日山景，支持 25 分钟专注、短休息和长休息，记录完成次数。",
    html: withPlan(focus, {
      goal: "开始专注，确认按钮变为暂停",
      steps: [
        ["click", "toggle", "开始专注"],
        ["expect", "toggle", "暂停"],
      ],
      reload: false,
    }),
  },
  {
    name: "习惯打卡",
    label: "生活方式",
    prompt:
      "做一个清新的习惯打卡应用，可以添加习惯，勾选最近七天的完成情况，统计今日完成数。",
    html: withPlan(habit, {
      goal: "新建习惯并在打卡表中找到它",
      steps: [
        ["fill", "habit", "跳绳"],
        ["click", "create", "创建"],
        ["expect", "grid", "跳绳"],
      ],
      reload: true,
    }),
  },

  {
    name: "光波实验室",
    label: "互动艺术",
    prompt:
      "做一个用 Canvas 绘制动态彩色波形的互动艺术实验室。支持鼠标和触摸、修改颜色、调节振幅、切换波形和暂停。",
    html: withPlan(wave, {
      goal: "切换并保留波形配色",
      steps: [
        ["click", "color", "星云 ↻"],
        ["expect", "color", "薄荷"],
      ],
      reload: true,
    }),
  },
  {
    name: "黑胶电台",
    label: "环境音乐",
    prompt:
      "用 Web Audio 生成舒缓的环境合成音，做一个复古黑胶唱机，播放时唱片旋转，可以暂停和切换曲目。",
    html: withPlan(radio, {
      goal: "切换曲目并记住上次选择",
      steps: [
        ["click", "next", "下一首"],
        ["expect", "track", "Cool Air"],
      ],
      reload: true,
    }),
  },
  {
    name: "配色灵感",
    label: "设计工具",
    prompt:
      "设计一个能生成五种和谐配色的小工具，支持锁定颜色、换一组配色和撤销操作，显示十六进制色值。",
    html: withPlan(colors, {
      goal: "锁定第一种颜色并记住选择",
      steps: [
        ["click", "lock-0", "锁定"],
        ["expect", "lock-0", "解锁"],
      ],
      reload: true,
    }),
  },
];
