(()=>{
if(document.getElementById('ai-captions-toggle'))return;
const head=document.querySelector('.video-head');if(!head)return;
const videos=[...document.querySelectorAll('video')],audio=document.getElementById('offline-audio');
const button=document.createElement('button');button.id='ai-captions-toggle';button.type='button';
button.title='根据带时间逐字稿生成，可能存在识别错误；不是实时语音识别';head.append(button);
const style=document.createElement('style');style.textContent=`
.video-head{flex-wrap:wrap}#ai-captions-toggle{margin-left:auto;font-size:12px;white-space:nowrap;min-height:36px;border:1px solid var(--line);border-radius:8px;padding:7px 10px}
#ai-caption-bar{box-sizing:border-box;flex:none;border-top:1px solid var(--line,#343d4b);padding:6px 16px;font-size:clamp(16px,1.22vw,21px);line-height:1.45;text-align:center;white-space:pre-wrap;overflow-wrap:anywhere;background:var(--panel,#20252d);color:var(--text,#fff);height:calc(2.9em + 13px);overflow-y:auto;align-content:safe center}
#ai-caption-bar[data-empty="true"]{color:var(--muted,#a7b6ca)}
.video-head summary{cursor:pointer;font-size:13px;padding:8px}
.caption-position-panel{display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:13px}
.video-head .caption-position-panel button{padding:5px 8px;min-height:32px}
.screen:has(.offline-player){min-height:78px;overflow:auto}
.screen .offline-player{padding:10px 16px}
.screen .offline-player audio{display:block;margin:0;width:100%}
.screen:has(.offline-player)+#ai-caption-bar{border-left:3px solid var(--blue,#86b5ff);background:var(--callout,#273347);text-align:left;padding-left:18px}
.caption-host{overflow:auto!important}.caption-host .screen{min-height:110px!important}
.caption-host:fullscreen{display:flex;flex-direction:column;background:#10141b}.caption-host:fullscreen .screen{flex:1}
@media print{#ai-captions-toggle,#ai-caption-bar{display:none!important}}
`;document.head.append(style);
let enabled=true;try{enabled=localStorage.getItem('siyuan-ai-captions-v1')!=='off'}catch{}
const bar=document.createElement('div');bar.id='ai-caption-bar';bar.setAttribute('aria-label','课堂字幕');
const screen=head.parentElement.querySelector('.screen');
screen.after(bar);
if(!audio){
 const panel=head.parentElement;
 panel.classList.add('caption-host');
 if(panel.requestFullscreen&&document.fullscreenEnabled){
  const full=document.createElement('button');full.type='button';full.textContent='带字幕全屏';
  full.onclick=async()=>{
   try{if(document.fullscreenElement===panel)await document.exitFullscreen();else await panel.requestFullscreen()}
   catch{full.textContent='全屏不可用'}
  };
  document.addEventListener('fullscreenchange',()=>{full.textContent=document.fullscreenElement===panel?'退出全屏':'带字幕全屏'});
  head.append(full);
 }
}
function clamp(v,fallback,min,max){return Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback}
let previous=null,rows=[];
const timing=document.createElement('details'),label=document.createElement('summary');
label.textContent='字幕同步';
const box=document.createElement('div'),value=document.createElement('output');
box.className='caption-position-panel';
timing.append(label,box);head.append(timing);
const key='siyuan-timing-v1:'+JSON.stringify([DATA.title,DATA.date,DATA.media_prefix]);
let shifts={};
try{shifts=JSON.parse(localStorage.getItem(key))||{}}catch{}
function current(){return audio?'audio':videos.find(v=>getComputedStyle(v).display!=='none')?.id||'teacher'}
function shift(id){return clamp(shifts[id],0,-600,600)/10}
for(const [name,delta] of [['提前 0.2 秒',-2],['延后 0.2 秒',2],['重置同步',0]]){
 const b=document.createElement('button');b.type='button';b.textContent=name;
 b.onclick=()=>{
  const id=current();
  shifts[id]=delta?clamp(Math.round(shift(id)*10)+delta,0,-600,600):0;
  try{localStorage.setItem(key,JSON.stringify(shifts))}catch{}
  previous=null;draw();
 };
 box.append(b);
}
box.append(value);
style.textContent+='@media print{.video-head details{display:none}} .video-head details[open] .caption-position-panel{flex-wrap:wrap}';

function computerAllowed(){return typeof DATA!=='undefined'&&DATA.offset_verified===true&&Number.isFinite(DATA.offset)}
function source(){return typeof transcript!=='undefined'&&Array.isArray(transcript)?transcript:[]}
function rebuild(input){
 rows=input.filter(r=>Number.isFinite(r.start)&&Number.isFinite(r.end)&&r.start>=0&&r.end>r.start&&typeof r.text==='string'&&r.text.trim()).slice().sort((a,b)=>a.start-b.start);
}
function draw(){
 const input=source();if(input!==previous){previous=input;rebuild(input)}
 const id=current();
 const locked=id==='computer'&&!computerAllowed();
 value.textContent=locked?'电脑路待校准，请切换老师路':({audio:'音频',teacher:'老师路',computer:'电脑路'}[id])+' '+shift(id).toFixed(1)+' 秒';
 for(const item of box.children)if(item!==value)item.disabled=locked;
 button.textContent=enabled?'AI 字幕：开':'AI 字幕：关';
 button.setAttribute('aria-pressed',String(enabled));button.classList.toggle('active',enabled);
 bar.hidden=!enabled;
 if(!enabled)return;
 const player=audio||videos.find(v=>v.id===id);
 const t=player.currentTime+(id==='computer'&&!locked?DATA.offset:0)-shift(id);
 const row=!locked&&rows.findLast(r=>r.start<=t&&t<r.end);
 const text=locked?'电脑路时间待校准，切换老师路可查看字幕':row?row.text:rows.length?'此处暂无字幕，点击时间轴可跳至讲解':'等待带时间逐字稿';
 if(bar.textContent!==text){bar.textContent=text;bar.scrollTop=0;bar.dataset.empty=String(!row)}
}
button.onclick=()=>{enabled=!enabled;try{localStorage.setItem('siyuan-ai-captions-v1',enabled?'on':'off')}catch{}draw()};
for(const media of audio?[audio]:videos)for(const event of ['timeupdate','seeking','seeked','loadedmetadata','emptied'])media.addEventListener(event,draw);
document.addEventListener('click',e=>{if(e.target.closest?.('[data-route]'))draw()});

draw();const timer=setInterval(draw,1000);window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
})();
