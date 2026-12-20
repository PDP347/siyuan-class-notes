// Magnify the video image only. Leave playback, seeking, captions and route timing alone.
(()=>{
 const screen=document.querySelector('.screen');
 const head=screen?.parentElement.querySelector('.video-head');
 const routes=head?.querySelector('[data-route]')?.parentElement;
 const videos=[...(screen?.querySelectorAll('video')||[])];
 if(!routes||!videos.length||document.getElementById('video-zoom'))return;

 const levels=[1,1.25,1.5,2,2.5,3,4,5,6];
 const states=new Map(videos.map(v=>[v,{level:0,x:.5,y:.5}]));
 const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
 const cropSupported=CSS.supports('object-view-box','inset(25%)');
 const style=document.createElement('style');
 style.textContent=`
 .video-head:has(#video-zoom){flex-wrap:wrap;container-type:inline-size}
 #video-zoom{display:inline-flex;align-items:center;flex:none;gap:1px;padding:2px;border:1px solid var(--line);border-radius:9px;background:var(--panel);user-select:none;line-height:1}
 #video-zoom button{display:grid;place-items:center;min-height:28px;width:30px;min-width:0;padding:0;border:0;border-radius:6px;color:var(--text);background:transparent;cursor:pointer;touch-action:manipulation}
 #video-zoom svg{width:17px;height:17px;stroke-width:1.8;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round}
 #video-zoom #video-zoom-reset{display:flex;gap:3px;align-items:center;justify-content:center;width:56px;font:600 12px/1.1 system-ui;font-variant-numeric:tabular-nums}
 #video-zoom-reset svg{width:13px;height:13px}
 #video-zoom button:disabled{color:var(--muted);opacity:.45;cursor:default}
 #video-zoom #video-zoom-reset:disabled{opacity:1;color:var(--muted)}
 #video-zoom-reset:disabled svg{display:none}
 #video-zoom #video-zoom-reset:enabled,#video-zoom button:enabled:hover{color:var(--blue);background:var(--active)}
 #video-zoom #video-zoom-reset:enabled:hover{box-shadow:inset 0 0 0 1px var(--blue)}
 #video-zoom button:focus-visible{outline-offset:0}
 .zoom-hint{display:none}
 @container (min-width:740px){
  .caption-host #video-zoom:has(#video-zoom-reset:enabled)+.zoom-hint{display:inline;color:var(--muted);font-size:12px;white-space:nowrap}
 }
 .screen video.zoom-pan{cursor:grab;touch-action:none;user-select:none}
 .screen video.zoom-pan.grabbing{cursor:grabbing}
 .screen canvas.zoom-frame{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
 .screen video.zoom-mirror{object-position:100000px 100000px;background:transparent}
 @media (pointer:coarse){#video-zoom button{min-height:34px;width:34px}}
 @media print{#video-zoom{display:none}}
 `;
 document.head.append(style);
 const group=document.createElement('div');
 group.id='video-zoom';
 group.setAttribute('role','group');
 group.setAttribute('aria-label','视频缩放');
 group.innerHTML=`
 <button type="button" id="video-zoom-out" aria-label="缩小画面"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.25"/><path d="m16 16 5 5M7.5 10.5h6"/></svg></button>
 <button type="button" id="video-zoom-reset" aria-label="还原画面"><span aria-live="polite">100%</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4v6h6M4 10a8.2 8.2 0 1 1 1.5 7"/></svg></button>
 <button type="button" id="video-zoom-in" aria-label="放大画面"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.25"/><path d="m16 16 5 5M7.5 10.5h6m-3-3v6"/></svg></button>`;
 const hint=document.createElement('span');
 hint.className='zoom-hint';hint.textContent='拖动画面 · 点倍数还原';
 routes.after(group,hint);
 const [minus,reset,plus]=group.children;
 const value=reset.querySelector('span');
 const current=()=>videos.find(v=>getComputedStyle(v).display!=='none');
 const ready=v=>!!(v?.videoWidth&&v.videoHeight&&!v.error);

 // Centers are fractions of the original frame. At 1×, contain fits the
 // entire frame. Zoom first uses any letterboxing before cropping that axis.
 function geometry(v,state){
  const box=v.getBoundingClientRect();
  const fit=Math.min(box.width/v.videoWidth,box.height/v.videoHeight);
  if(!fit)return null;
  const scale=levels[state.level]*fit;
  const width=v.videoWidth*scale,height=v.videoHeight*scale;
  const w=Math.min(1,box.width/width),h=Math.min(1,box.height/height);
  return {box,width,height,w,h};
 }
 let toolbarState;
 function controls(v){
  const level=states.get(v)?.level||0,loaded=ready(v);
  if(toolbarState?.level===level&&toolbarState.loaded===loaded)return;
  toolbarState={level,loaded};
  minus.disabled=reset.disabled=!loaded||level===0;
  plus.disabled=!loaded||level===levels.length-1;
  const percent=Math.round(levels[level]*100)+'%';
  if(value.textContent!==percent)value.textContent=percent;
  const wait='视频载入后可缩放';
  minus.title=loaded?'缩小画面（−）':wait;
  reset.title=loaded?'点击还原（0） · 拖动画面或用方向键查看局部':wait;
  plus.title=loaded?'放大画面（+） · 对准板书滚动滚轮，放大后拖动查看':wait;
 }

 // Fallback for engines without object-view-box. The same video stays in
 // place with native controls. Only draw when zoomed, and never read pixels.
 let mirror=null;
 function stopMirror(){
  if(!mirror)return;
  const {video,canvas,callback}=mirror;
  if(callback!=null)video.cancelVideoFrameCallback(callback);
  video.classList.remove('zoom-mirror');
  canvas.remove();
  mirror=null;
 }
 function paint(){
  if(!mirror)return;
  const {video,canvas,ctx,view}=mirror;
  if(video.readyState<2)return;
  const {x,y}=states.get(video);
  const {w,h,box,width,height}=view;
  const sx=canvas.width/box.width,sy=canvas.height/box.height;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(video,(x-w/2)*video.videoWidth,(y-h/2)*video.videoHeight,
   w*video.videoWidth,h*video.videoHeight,
   (box.width-width*w)*sx/2,(box.height-height*h)*sy/2,width*w*sx,height*h*sy);
  video.classList.add('zoom-mirror');
 }
 function drawMirror(video,view){
  if(!mirror){
   const canvas=document.createElement('canvas');
   canvas.className='zoom-frame';canvas.setAttribute('aria-hidden','true');
   screen.prepend(canvas);
   mirror={video,canvas,ctx:canvas.getContext('2d')};
   if(video.requestVideoFrameCallback){
    const frame=()=>{
     if(mirror?.canvas!==canvas)return;
     paint();mirror.callback=video.requestVideoFrameCallback(frame);
    };
    mirror.callback=video.requestVideoFrameCallback(frame);
   }
  }
  const {canvas}=mirror;
  const width=Math.round(view.box.width*devicePixelRatio),height=Math.round(view.box.height*devicePixelRatio);
  if(canvas.width!==width)canvas.width=width;
  if(canvas.height!==height)canvas.height=height;
  mirror.view=view;
  paint();
 }
 function draw(){
  const v=current(),state=states.get(v);
  const active=ready(v)&&state.level>0&&(cropSupported||document.fullscreenElement!==v);
  if(mirror&&(!active||mirror.video!==v))stopMirror();
  controls(v);
  if(!v)return;
  v.classList.toggle('zoom-pan',active);
  if(!active){
   v.style.removeProperty('object-view-box');
   return;
  }
  const view=geometry(v,state);
  if(!view)return;
  const {w,h}=view;
  state.x=clamp(state.x,w/2,1-w/2);
  state.y=clamp(state.y,h/2,1-h/2);
  if(!cropSupported)return drawMirror(v,view);
  const edges=[state.y-h/2,1-state.x-w/2,1-state.y-h/2,state.x-w/2];
  v.style.setProperty('object-view-box','inset('+edges.map(n=>(100*Math.max(0,n)).toFixed(6)+'%').join(' ')+')');
 }
 function change(delta,point){
  const v=current();
  if(!ready(v))return;
  const s=states.get(v);
  const next=delta?clamp(s.level+delta,0,levels.length-1):0;
  if(s.level===next)return;
  const view=geometry(v,s);
  if(!next)s.x=s.y=.5;
  else if(point&&view){
   // Keep the point under the cursor still, except when limited by an edge.
   const factor=1-levels[s.level]/levels[next];
   const {box,width,height}=view;
   s.x+=factor*(point.clientX-box.left-box.width/2)/width;
   s.y+=factor*(point.clientY-box.top-box.height/2)/height;
  }
  s.level=next;
  draw();
 }
 minus.onclick=()=>change(-1);
 reset.onclick=()=>change(0);
 plus.onclick=()=>change(1);
 group.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const s=states.get(current());
  if(!s)return;
  if(e.key==='+'||e.key==='=')change(1);
  else if(e.key==='-')change(-1);
  else if(e.key==='0'||e.key==='Home')change(0);
  else if(s.level&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
   const step=.1/levels[s.level];
   if(e.key==='ArrowLeft')s.x-=step;
   if(e.key==='ArrowRight')s.x+=step;
   if(e.key==='ArrowUp')s.y-=step;
   if(e.key==='ArrowDown')s.y+=step;
   draw();
  }else return;
  e.preventDefault();
 });

 let drag=null,blockClick=null;
 function endDrag(){
  if(!drag)return;
  const {v,id,moved}=drag;
  drag=null;
  v.classList.remove('grabbing');
  if(v.hasPointerCapture(id))v.releasePointerCapture(id);
  if(moved)blockClick=v;
 }
 function refresh(){
  if(drag&&(drag.v!==current()||!ready(drag.v)))endDrag();
  draw();
 }
 for(const v of videos){
  let wheel=0,last=0;
  v.addEventListener('wheel',e=>{
   if(!ready(v)||!e.deltaY||e.ctrlKey||e.metaKey||e.altKey||drag||(!cropSupported&&document.fullscreenElement===v))return;
   e.preventDefault();
   if(e.timeStamp-last>180||Math.sign(wheel)!==Math.sign(e.deltaY))wheel=0;
   last=e.timeStamp;
   wheel+=e.deltaMode?e.deltaY*60:e.deltaY;
   if(Math.abs(wheel)<40)return;
   change(-Math.sign(wheel),e);
   wheel=0;
  },{passive:false});
  v.addEventListener('pointerdown',e=>{
   blockClick=null;
   if(!e.isPrimary||e.button!==0||!v.classList.contains('zoom-pan'))return;
   const s=states.get(v),view=geometry(v,s);
   // Do not intercept the browser's playback bar or scrubber.
   if(!view||e.clientY>view.box.bottom-Math.min(72,view.box.height*.34))return;
   drag={v,id:e.pointerId,startX:e.clientX,startY:e.clientY,x:s.x,y:s.y,view,moved:false};
  });
  v.addEventListener('pointermove',e=>{
   if(drag?.v!==v||drag.id!==e.pointerId)return;
   if(!(e.buttons&1))return endDrag();
   const dx=e.clientX-drag.startX,dy=e.clientY-drag.startY;
   if(!drag.moved){
    if(Math.hypot(dx,dy)<4)return;
    drag.moved=true;
    v.setPointerCapture(e.pointerId);
    v.classList.add('grabbing');
   }
   const s=states.get(v);
   s.x=drag.x-dx/drag.view.width;
   s.y=drag.y-dy/drag.view.height;
   draw();
  });
  v.addEventListener('lostpointercapture',e=>{if(drag?.v===v&&drag.id===e.pointerId)endDrag()});
  v.addEventListener('click',e=>{
   if(blockClick!==v)return;
   blockClick=null;
   e.preventDefault();e.stopImmediatePropagation();
  },true);
  for(const event of ['loadedmetadata','loadeddata','resize','emptied','error'])v.addEventListener(event,refresh);
  if(!cropSupported){
   v.addEventListener('seeked',paint);
   if(!v.requestVideoFrameCallback)v.addEventListener('timeupdate',paint);
  }
 }
 for(const name of ['pointerup','pointercancel'])window.addEventListener(name,e=>{
  if(drag?.id===e.pointerId)endDrag();
 },true);
 window.addEventListener('blur',endDrag);
 document.addEventListener('fullscreenchange',refresh);
 const resize=new ResizeObserver(refresh);
 for(const v of videos)resize.observe(v);
 // Covers automatic route switches from timestamps as well as route buttons.
 new MutationObserver(refresh).observe(routes,{subtree:true,attributes:true,attributeFilter:['class']});
 refresh();
})();
