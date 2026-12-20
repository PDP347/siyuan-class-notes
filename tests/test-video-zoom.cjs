// Playwright, Chromium and FFmpeg. The only media is a local four-color test chart.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const asset=name=>fs.readFileSync(path.join(__dirname,'..','assets',name),'utf8');
const colors=[
 'drawbox=x=320:y=0:w=320:h=180:c=lime:t=fill',
 'drawbox=x=0:y=180:w=320:h=180:c=blue:t=fill',
 'drawbox=x=320:y=180:w=320:h=180:c=yellow:t=fill',
 "drawbox=x=320:y=180:w=320:h=180:c=magenta:t=fill:enable='gte(t,5)'",
 'drawbox=x=150:y=80:w=20:h=20:c=white:t=fill'
];
const video=execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi',
 '-i','color=c=red:s=640x360:r=4:d=20','-vf',colors.join(','),'-c:v','libvpx',
 '-threads','2','-an','-f','webm','pipe:1']).toString('base64');
const player=id=>'<video id="'+id+'" src="data:video/webm;base64,'+video+'" controls></video>';
const html='<!doctype html><meta charset="utf-8"><style>'+
 'body{margin:0}.video-head{display:flex;align-items:center}.screen{position:relative;width:640px;height:360px}'+
 'video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}#computer{display:none}'+
 'section:fullscreen .screen{width:100%;height:100%}</style>'+
 '<section><div class="video-head"><div><button class="active" data-route="teacher">老师路</button>'+
 '<button data-route="computer">电脑路</button></div></div>'+
 '<div class="screen">'+player('teacher')+player('computer')+'</div></section>'+
 '<script>const DATA={offset:0,offset_verified:true},transcript=[{start:5,end:12,text:"字幕测试"}];'+
 'const route=id=>{for(const b of document.querySelectorAll("[data-route]")){const show=b.dataset.route===id;'+
 'b.classList.toggle("active",show);document.getElementById(b.dataset.route).style.display=show?"block":"none"}};'+
 'for(const b of document.querySelectorAll("[data-route]"))b.onclick=()=>route(b.dataset.route);</script>'+
 '<script>'+asset('classroom-captions.js')+'</script><script>'+asset('classroom-zoom.js')+'</script>';

async function pixel(page,x,y){
 const png=await page.locator('.screen').screenshot();
 return page.evaluate(async({src,x,y})=>{
  const image=new Image();image.src='data:image/png;base64,'+src;await image.decode();
  const ctx=document.createElement('canvas').getContext('2d');
  ctx.drawImage(image,-x,-y);
  return [...ctx.getImageData(0,0,1,1).data].slice(0,3).map(v=>Number(v>140));
 },{src:png.toString('base64'),x,y});
}
async function exercise(browser,legacy){
 const page=await browser.newPage({viewport:{width:950,height:710}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(5000);
 if(legacy)await page.evaluate(()=>{
  const supports=CSS.supports.bind(CSS);
  CSS.supports=(...args)=>args[0]!=='object-view-box'&&supports(...args);
 });
 await page.setContent(html);
 await page.waitForFunction(()=>[...document.querySelectorAll('video')].every(v=>v.readyState>=2));
 const minus=page.locator('#video-zoom-out'),plus=page.locator('#video-zoom-in'),reset=page.locator('#video-zoom-reset');
 const scale=async expected=>page.waitForFunction(n=>document.querySelector('#video-zoom-reset').textContent===n+'%',expected);
 const rect=await page.locator('#teacher').boundingBox();
 const mouse=page.mouse;
 const drag=async()=>{
  await mouse.move(rect.x+550,rect.y+270);
  await mouse.down();await mouse.move(rect.x+82,rect.y+10,{steps:8});await mouse.up();
 };
 await scale(100);assert.ok(await minus.isDisabled());
 assert.deepEqual(await pixel(page,400,160),[0,1,0]);
 await mouse.move(rect.x+160,rect.y+90);
 for(const level of [125,150,200]){await mouse.wheel(0,-100);await scale(level)}
 assert.deepEqual(await pixel(page,160,90),[1,1,1],'cursor anchor moved');
 assert.deepEqual(await pixel(page,400,160),[1,0,0],'source did not zoom');
 assert.deepEqual(await page.locator('#teacher').boundingBox(),rect,'native control area moved');
 await drag();
 assert.deepEqual(await pixel(page,320,155),[1,1,0],'pan did not reveal bottom right');
 assert.ok(await page.locator('#teacher').evaluate(v=>v.paused&&v.controls));
 await page.click('[data-route=computer]');await scale(100);
 await plus.click();await scale(125);
 await page.evaluate(()=>route('teacher'));await scale(200);
 assert.deepEqual(await pixel(page,320,155),[1,1,0],'camera pan was lost');
 await page.locator('#teacher').evaluate(v=>{v.currentTime=7});
 await page.getByText('字幕测试',{exact:true}).waitFor();
 await page.waitForFunction(()=>!document.getElementById('teacher').seeking);
 assert.deepEqual(await pixel(page,320,155),[1,0,1],'zoomed frame did not follow the seek');
 await page.locator('#teacher').evaluate(v=>v.play());
 await drag();await page.waitForTimeout(400);
 assert.ok(await page.locator('#teacher').evaluate(v=>!v.paused&&v.currentTime>=7),'drag paused or rewound video');
 await page.locator('#teacher').evaluate(v=>v.pause());
 await page.getByText('带字幕全屏',{exact:true}).click();
 await page.waitForFunction(()=>document.fullscreenElement!==null);
 await minus.click();await scale(150);
 await page.getByText('退出全屏',{exact:true}).click();
 await page.waitForFunction(()=>document.fullscreenElement===null);
 await reset.click();await scale(100);
 assert.deepEqual(await pixel(page,400,160),[0,1,0]);
 assert.equal(await page.locator('canvas.zoom-frame').count(),0);
 await plus.focus();
 for(let i=0;i<8;i++)await page.keyboard.press('=');
 await scale(600);assert.ok(await plus.isDisabled());
 await minus.focus();await page.keyboard.press('ArrowLeft');
 await page.keyboard.press('0');await scale(100);
 await page.click('[data-route=computer]');await scale(125);
 await page.evaluate(()=>{document.querySelector('.screen').style.height='520px'});
 await page.waitForTimeout(100);await reset.click();
 assert.equal(await page.locator('video.zoom-pan').count(),0);
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS video zoom, anchor, drag, route memory, playback, captions, fullscreen, bounds, reset'+(legacy?' (fallback)':''));
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROME||undefined});
 try{await exercise(browser,false);await exercise(browser,true)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
