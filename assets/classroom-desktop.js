(()=>{
 const main=document.querySelector('main'),header=document.querySelector('header');
 const inReader=window!==window.top;
 const match=location.pathname.match(/\/([1-9]\d*)\/index\.html$/);
 if(!inReader&&match&&/^https?:$/.test(location.protocol)){
  const back=document.createElement('a');back.href='/0/library.html#'+match[1];
  back.textContent='全部课次';back.className='badge library-link';header.prepend(back);
 }
 if(DATA.has_computer && DATA.slides.length){
  const screen=$('computer');
  screen.poster=DATA.slides[0].image;
  if(!screen.error)$('status').textContent='首张课件预览 · 点击播放或选择下方时间点';
  screen.addEventListener('playing',()=>{
   if($('status').textContent.startsWith('首张课件'))$('status').textContent='在线播放 · 不保存完整视频';
  },{once:true});
 }
 const theme=$('classroom-theme-picker');
 const palette=document.createElement('details');
 palette.className='palette';
 const toggle=document.createElement('summary');toggle.textContent='配色';
 palette.append(toggle,theme);header.append(palette);
 document.addEventListener('click',e=>{if(!palette.contains(e.target))palette.open=false});
 theme.addEventListener('click',e=>{if(e.target.closest('button'))palette.open=false});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')palette.open=false});
 const reset=document.createElement('button');reset.textContent='重置布局';reset.className='badge';reset.id='reset-layout';
 header.append(reset);
 const handles=[],key='siyuan-studio-layout-v1',defaults=[58,74];
 let sizes=defaults.slice();
 try{const s=JSON.parse(localStorage.getItem(key));if(s?.length===2&&s.every(Number.isFinite))sizes=s}catch{}
 function apply(save){
  for(let i=0;i<handles.length;i++){
   const b=handles[i],size=Math.min(+b.getAttribute('aria-valuemax'),Math.max(+b.getAttribute('aria-valuemin'),sizes[i]));
   sizes[i]=size;b.setAttribute('aria-valuenow',Math.round(size));
   main.style.setProperty(i?'--top':'--video',size+'%');
  }
  if(save)try{localStorage.setItem(key,JSON.stringify(sizes))}catch{}
 }
 for(const i of [0,1]){
  const b=document.createElement('div');b.id=i?'resize-rows':'resize-columns';b.className='split';
  b.tabIndex=0;b.setAttribute('role','separator');b.setAttribute('aria-orientation',i?'horizontal':'vertical');
  b.setAttribute('aria-label',i?'调整时间轴高度':'调整视频与笔记宽度');
  b.setAttribute('aria-valuemin',i?46:33);b.setAttribute('aria-valuemax',i?86:71);
  const home=()=>{sizes[i]=defaults[i];apply(true)};
  b.ondblclick=home;
  b.onkeydown=e=>{
   if(e.key==='Home')return home();
   if(!(i?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight']).includes(e.key))return;
   e.preventDefault();sizes[i]+=(['ArrowLeft','ArrowUp'].includes(e.key)?-2:2);apply(true);
  };
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);document.body.classList.add('resizing')};
  b.onpointermove=e=>{
   if(!b.hasPointerCapture(e.pointerId))return;
   const rect=main.getBoundingClientRect();
   sizes[i]=100*(i?(e.clientY-rect.top)/rect.height:(e.clientX-rect.left)/rect.width);
   apply(false);
  };
  b.onlostpointercapture=()=>{document.body.classList.remove('resizing');apply(true)};
  handles.push(b);main.append(b);
 }
 reset.onclick=()=>{sizes=defaults.slice();apply(true)};apply(false);
 const holder=$('events'),filters=document.querySelector('.filters');
 const heads=document.querySelector('.timeline-head'),kinds=[...new Set(events.map(e=>e.kind))];
 filters.replaceChildren();
 for(const kind of ['全部',...kinds]){
  const b=document.createElement('button');b.dataset.filter=kind;b.textContent=kind;
  b.onclick=()=>{filter=kind;renderEvents()};filters.append(b);
 }
 const arrows=document.createElement('div');arrows.className='scroll-arrows';
 for(const n of [-1,1]){
  const b=document.createElement('button');b.textContent=n<0?'‹':'›';b.setAttribute('aria-label',n<0?'向前翻时间轴':'向后翻时间轴');
  b.onclick=()=>holder.scrollBy({left:n*holder.clientWidth*.8,behavior:'smooth'});arrows.append(b);
 }
 heads.append(arrows);
 holder.onwheel=e=>{
  if(Math.abs(e.deltaY)>Math.abs(e.deltaX)&&holder.scrollWidth>holder.clientWidth&&!e.ctrlKey){
   holder.scrollLeft+=e.deltaY;e.preventDefault()
  }
 };
 let visible=[],lastFilter;
 renderEvents=()=>{
  $('clock').textContent=fmt(position);
  if(lastFilter!==filter){
   lastFilter=filter;visible=events.filter(e=>filter==='全部'||e.kind===filter);
   for(const b of filters.children)b.classList.toggle('active',b.dataset.filter===filter);
   const ordinals=new Map();
   holder.replaceChildren(...visible.map(e=>{
    const b=document.createElement('button');b.className='event';b.title=e.title+' · '+fmt(e.t);
    const preview=document.createElement('div');preview.className='preview';
    const image=e.image;
    if(image){
     const img=document.createElement('img');img.alt='';img.loading='lazy';img.src=image;preview.append(img)
    }else{
     const number=1+(ordinals.get(e.kind)||0);ordinals.set(e.kind,number);
     preview.dataset.number=String(number).padStart(2,'0');preview.dataset.kind=e.kind;
     const label=document.createElement('span');label.textContent=e.kind;preview.append(label)
    }
    const time=document.createElement('time');time.textContent=fmt(e.t);preview.append(time);
    const title=document.createElement('strong');title.textContent=e.title;
    b.append(preview,title);b.onclick=()=>seek(e.t);return b;
   }));
   holder.scrollLeft=0;
  }
  const idx=visible.findLastIndex(e=>e.t<=position),next=holder.children[idx];
  const old=holder.querySelector('.current');
  if(old!==next){
   old?.classList.remove('current');next?.classList.add('current');
   if(next&&!holder.matches(':hover')&&!holder.contains(document.activeElement))next.scrollIntoView({block:'nearest',inline:'nearest'});
  }
 };
 renderEvents();
 // When the computer stream ends its audio track early, follow the teacher
 // recording on the shared timebase. No extra network video is loaded.
 if(DATA.has_computer&&DATA.offset_verified===true&&Number.isFinite(DATA.computer_audio_end)){
  const video=$('computer'),sound=new Audio();
  let loading=false,failed=false,url=null;
  function active(){return route==='computer'&&video.currentTime>=DATA.computer_audio_end}
  function failure(){
   failed=true;sound.pause();
   if(!active())return;
   position=video.currentTime+DATA.offset;
   switchRoute('teacher');
   $('status').textContent='课件配音不可用，已切换到老师路';
  }
  async function prepare(){
   if(loading||url||failed)return;
   loading=true;
   try{
    // Older classroom servers do not support Range for local audio. A blob
    // lets the browser seek reliably without sending another video request.
    const response=await fetch('audio-tablet.mp3');
    if(!response.ok)throw Error();
    url=URL.createObjectURL(await response.blob());
    sound.src=url;sound.preload='auto';sound.load();
   }catch{failure()}
   finally{loading=false}
  }
  function follow(event){
   if(!active()){
    if($('status').textContent==='电脑路画面 · 老师路配音')$('status').textContent='在线播放';
    sound.pause();
    if(route==='computer'&&!video.paused&&video.currentTime>DATA.computer_audio_end-5)prepare();
    return;
   }
   if(video.paused||video.seeking||video.readyState<3||event.type==='waiting'){
    sound.pause();return
   }
   if(failed){failure();return}
   if(!url){prepare();return}
   if(!sound.readyState)return;
   sound.volume=video.volume;sound.muted=video.muted;sound.playbackRate=video.playbackRate;
   const t=video.currentTime+DATA.offset;
   if(t>=sound.duration){sound.pause();return}
   if(Math.abs(sound.currentTime-t)>.32)sound.currentTime=t;
   if(sound.paused){
    sound.play().catch(e=>{if(e.name!=='AbortError')failure()});
    $('status').textContent='电脑路画面 · 老师路配音';
   }
  }
  for(const name of ['timeupdate','seeking','seeked','playing','waiting','pause','volumechange','ratechange','ended'])video.addEventListener(name,follow);
  sound.onloadedmetadata=follow;
  sound.onerror=failure;
  window.addEventListener('pagehide',e=>{
   sound.pause();
   if(url&&!e.persisted)URL.revokeObjectURL(url);
  });
 }
})();
