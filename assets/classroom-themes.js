(()=>{
if(document.getElementById('classroom-theme-picker'))return;
const palettes={
 sky:['晴空双栏','light','#f0f4fb','#ffffff','#f8faff','#12243d','#526b87','#2459e4','#dde6f3','#f3f7ff','#e1ebff'],
 cinema:['大屏跟课','dark','#0f1016','#1a1b25','#20212f','#f3f2fa','#aaadc3','#c1b1ff','#353647','#242438','#3b365a'],
 pine:['松墨讲义','light','#eeefe7','#fffdf7','#f8f7ef','#193d34','#54695e','#175747','#e2dfd1','#f5f1e4','#d9eadc'],
 studio:['夜紫','dark','#101117','#191a23','#1e1f2a','#f2f1fa','#a9abbd','#c3b2ff','#32333f','#252338','#383252'],
 night:['深海蓝','dark','#171a20','#20252d','#222832','#e5ebf5','#a4afbf','#9cbfff','#343d4b','#273347','#30415d'],
 paper:['纸白','light','#f0f3f8','#ffffff','#f7f9fc','#223149','#56657c','#2459a6','#d6deea','#edf3fd','#dce8fb'],
 sand:['暖米','light','#f2ede3','#fffaf0','#f7f0e3','#44372b','#746452','#87531e','#ded1bc','#f5e8d2','#eed9b9'],
 forest:['墨绿','dark','#111e1b','#1b2d27','#20352e','#e1f0e8','#a3beb0','#9bd8ba','#355247','#253e32','#315640'],
 lilac:['浅紫','light','#f2eff8','#fdfbff','#f7f3fc','#372c4c','#6f607f','#7345a1','#dfd4ea','#f0e7f8','#e5d5f3']
};
const vars=['scheme','bg','panel','surface','text','muted','blue','line','callout','active'];
const accents={sky:'#72aefe',cinema:'#72d5cd',pine:'#c98a43'};
const key='siyuan-classroom-theme-v1',root=document.documentElement;
const style=document.createElement('style');style.id='classroom-theme-style';style.textContent=`
@media screen {
html[data-classroom-theme] {color-scheme:var(--scheme)}
body{background:var(--bg);color:var(--text)}
.panel,.paper{background:var(--panel);color:var(--text);border-color:var(--line)}
.tabs,.video-head,.video-foot,dialog{background:var(--surface);color:var(--text);border-color:var(--line)}
small,.muted,header small,.timeline-head>small,.event small,.video-foot>#status,.paper>small:first-child{color:var(--muted)}
a,.stamp,.event time,.callout b,.formula-focus b{color:var(--blue)}
button{color:var(--muted)}
header>.badge,.badge,.stamp,.video-foot>a,.video-foot>button{background:var(--callout);color:var(--blue);border-color:var(--line)}
button.active,.event.current,button:hover,header>.badge:hover,.video-foot>a:hover,.video-foot>button:hover{background:var(--active);color:var(--blue);border-color:var(--blue)}
.callout,.card{background:var(--callout);border-color:var(--line);border-left-color:var(--blue);color:var(--text)}
.equation,.formula,.symbol-list dt,.event strong{color:var(--text)}
.event.current strong,.hint{color:var(--blue)}
.find{background:var(--surface);color:var(--text);border-color:var(--line)}
.event,.slide-img{border-color:var(--line)}
.paper,.events{scrollbar-color:var(--line) transparent}
.layout-handle::after{background:var(--line)}
button:focus-visible,a:focus-visible{outline-color:var(--blue)}
html[data-classroom-theme=cinema] .callout b{color:#72d5cd}
html[data-classroom-theme=sky] .callout{border-left-color:#72aefe}
html[data-classroom-theme=pine] .callout{border-left-color:#c98a43}
html[data-classroom-theme=pine] .event time,html[data-classroom-theme=pine] .stamp{color:#8a4c15}
html[data-classroom-theme=pine] .tabs button.active{background:#175747;color:#fffdf7}
.transcript .playing{background:var(--active)}.formula-focus summary{color:var(--blue)}
.screen:has(.offline-player){background:var(--panel)}
header .palette{flex:none;order:1}
header .palette summary{display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;list-style:none;white-space:nowrap;
 border:1px solid var(--line);border-radius:9px;padding:7px 11px;min-height:38px;background:var(--panel);color:var(--text)}
header .palette summary::-webkit-details-marker{display:none}
header .palette summary::before{content:"";width:11px;height:11px;background:var(--blue);border-radius:50%}
header .palette summary::after{content:"";width:5px;height:5px;border-right:1.5px solid;border-bottom:1.5px solid;transform:translateY(-1px) rotate(45deg)}
header .palette[open] summary,header .palette summary:hover{border-color:var(--blue);color:var(--blue)}
header .palette summary:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
#classroom-theme-picker{position:fixed;z-index:100;box-sizing:border-box;width:min(350px,100vw - 24px);right:12px;
 display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding:14px;margin:0;overflow:auto;overscroll-behavior:contain;
 border:1px solid var(--line);border-radius:15px;background:var(--panel);box-shadow:0 12px 38px #0b102832,0 2px 6px #0b10280a}
#classroom-theme-picker .theme-label{grid-column:1/-1;display:flex;align-items:center;gap:10px;font-size:12px;color:var(--muted);font-weight:550;line-height:20px}
#classroom-theme-picker .theme-label::after{content:"";background:var(--line);height:1px;flex:1}
#classroom-theme-picker button{display:flex;align-items:center;justify-content:center;gap:6px;position:relative;min-width:0;
 min-height:44px;padding:6px 2px;line-height:1.5;font-size:13px;font-weight:500;white-space:nowrap;-webkit-tap-highlight-color:transparent;
 border-radius:9px;border:1px solid var(--line);background:var(--surface);color:var(--text)}
#classroom-theme-picker button:hover,#classroom-theme-picker button[aria-pressed=true]{border-color:var(--blue);background:var(--active);color:var(--blue)}
#classroom-theme-picker button[aria-pressed=true]{box-shadow:inset 0 0 0 1px var(--blue)}
#classroom-theme-picker button[aria-pressed=true]::after{content:'✓';display:grid;place-items:center;position:absolute;top:-4px;right:-4px;font-size:10px;
 font-weight:800;width:16px;height:16px;border-radius:50%;color:var(--panel);background:var(--blue)}
#classroom-theme-picker i{width:17px;height:17px;border-radius:50%;background:linear-gradient(120deg,var(--sample) 50%,var(--ink) 50%);box-shadow:inset 0 0 0 1px #7773}
#classroom-theme-picker .featured{flex-direction:column;padding:7px 7px 6px;margin-bottom:5px}
#classroom-theme-picker .featured i{width:100%;height:31px;border-radius:5px;background:linear-gradient(105deg,var(--sample) 38%,var(--ink) 39% 70%,var(--accent) 71%)}
@media(max-width:699px){header .palette{margin-left:auto}header .palette summary{min-height:42px}}
}
@media print{header .palette{display:none!important}}
`;document.head.append(style);
const menu=document.createElement('details'),toggle=document.createElement('summary'),picker=document.createElement('div');
menu.className='palette';toggle.textContent='配色方案';
picker.id='classroom-theme-picker';picker.setAttribute('role','group');picker.setAttribute('aria-label','页面配色');
menu.append(toggle,picker);document.querySelector('header')?.append(menu);
function label(text){
 const span=document.createElement('span');span.className='theme-label';span.textContent=text;picker.append(span);
}
const fallback=document.getElementById('offline-audio')?'night':'studio';
function apply(id,persist=true){
 if(!Object.hasOwn(palettes,id))id=fallback;
 const colors=palettes[id];
 root.dataset.classroomTheme=id;toggle.title='当前配色 · '+colors[0];
 vars.forEach((v,i)=>root.style.setProperty('--'+v,colors[i+1]));
 picker.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.theme===id)));
 if(persist)try{localStorage.setItem(key,id)}catch{}
 document.dispatchEvent(new Event('siyuan-theme-change'));
}
for(const [id,p] of Object.entries(palettes)){
 if(id==='sky')label('课堂方案');
 if(id==='studio')label('经典配色');
 const b=document.createElement('button'),sample=document.createElement('i');
 b.type='button';b.dataset.theme=id;sample.setAttribute('aria-hidden','true');
 b.style.setProperty('--sample',p[3]);b.style.setProperty('--ink',p[7]);
 if(accents[id]){b.className='featured';b.style.setProperty('--accent',accents[id])}
 b.append(sample,p[0]);b.onclick=()=>{apply(id);closeMenu()};picker.append(b);
}
function positionMenu(){
 if(!menu.open)return;
 const box=toggle.getBoundingClientRect(),space=innerHeight-box.bottom-18;
 const up=space<285&&box.top>innerHeight-box.bottom;
 picker.style.maxHeight=Math.max(64,up?box.top-18:space)+'px';
 picker.style.top=up?'auto':box.bottom+6+'px';
 picker.style.bottom=up?innerHeight-box.top+6+'px':'auto';
 picker.style.right=Math.max(12,Math.min(innerWidth-box.right,innerWidth-12-picker.offsetWidth))+'px';
}
function closeMenu(){menu.open=false;toggle.focus({preventScroll:true})}
new MutationObserver(positionMenu).observe(menu,{attributes:true,attributeFilter:['open']});
window.addEventListener('resize',positionMenu);
window.addEventListener('scroll',positionMenu,{passive:true});
document.addEventListener('click',e=>{if(!menu.contains(e.target))menu.open=false});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.open)closeMenu()});
let saved;try{saved=localStorage.getItem(key)}catch{}
apply(root.dataset.initialTheme||saved,false);
window.addEventListener('storage',e=>{if(e.key===key)apply(e.newValue,false)});
})();
