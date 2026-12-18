// Browser test with a fixture service and extension. No real tabs or school network.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const source=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const html=source('assets/batch.html');
const bridge=source('extension/bridge.js');
const legacy='https://lms.xjtu.edu.cn/course/201/learning-activity#/';
const item=n=>({source:legacy+n,title:'课程甲 西楼-201 2026-09-12 10:10:00-11:00:00',id:String(n),state:'queued',message:'等待连接'});
const origin='http://127.0.0.1:18768/batch.html';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROME||undefined});
 try{
  const page=await browser.newPage({viewport:{width:1080,height:770}});
  page.setDefaultTimeout(6500);
  let loads=0,token=1,denied=0;
  const actions=[],jobs=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url());
   if(url.origin!==new URL(origin).origin)return r.abort();
   if(url.pathname==='/batch.html'){
    loads++;
    // Keep the production handshake; shorten only the long catalog test timeout.
    return r.fulfill({contentType:'text/html; charset=utf-8',body:html.replace("action==='catalog'?16000","action==='catalog'?500")});
   }
   if(url.pathname==='/api/session')return r.fulfill({json:{token:String(token)}});
   if(url.pathname==='/0/library.json')return r.fulfill({json:[]});
   if(url.pathname!=='/api/batch')return r.abort();
   if(req.method()==='POST'){
    if(req.headers()['x-session']!==String(token)){denied++;return r.fulfill({status:403,body:'Expired'})}
    const data=req.postDataJSON();actions.push(data.action);
    if(data.action==='add')for(const url of data.sources)jobs.push(item(url.split('/').at(-1)));
   }
   return r.fulfill({json:{jobs,parallel_sync:3}});
  });
  await page.addInitScript(first=>{
   const fixture=window.fixture={mode:'cold',pings:0,reads:0,actions:[],items:[first]};
   window.chrome=window.chrome||{};
   Object.defineProperty(window.chrome,'runtime',{value:{id:'test',async sendMessage(m){
    const f=window.fixture;
    if(m.type==='ping'){
     f.pings++;
     if(f.mode==='cold'&&f.pings===1)return new Promise(()=>{});
     if(f.mode==='expired')throw Error('Extension context invalidated.');
     if(f.mode==='busy')throw Error('Could not establish connection.');
     return {catalog:true,batch:true,version:'1.3.2'};
    }
    if(m.type==='catalog'){
     f.reads++;
     if(f.mode==='hang')return new Promise(()=>{});
     if(f.mode==='sleep')return {replays:[],diagnostic:{sleeping:1}};
     return {replays:f.items,preferredCourse:'201'};
    }
    f.actions.push(m.type);
    throw Error('Could not establish connection.');
   }}});
  },item(21));
  await page.addInitScript({content:bridge});
  await page.goto(origin);
  const state=page.locator('#connection'),status=page.locator('#status');
  const idle=async()=>page.locator('#sync:enabled').waitFor();
  const mode=async name=>page.evaluate(value=>{fixture.mode=value},name);
  const scan=async name=>{await mode(name);await page.click('#sync');await idle()};
  await page.locator('.job').waitFor();await idle();
  assert.equal(await page.evaluate(()=>fixture.pings),2);
  assert.equal(await state.getAttribute('data-state'),'up');
  assert.equal(loads,1);
  await page.locator('.job input').check();
  await scan('hang');
  assert.match(await status.innerText(),/列表读取超时/);
  assert.equal(await state.getAttribute('data-state'),'up');
  await page.evaluate(()=>{fixture.mode='ok';document.dispatchEvent(new Event('resume'));window.dispatchEvent(new Event('pageshow'));window.dispatchEvent(new Event('focus'))});
  await status.filter({hasText:'已收取'}).waitFor();await idle();
  assert.equal(await page.evaluate(()=>fixture.reads),3);
  assert.equal(await page.locator('.job input:checked').count(),1);
  await scan('sleep');
  assert.match(await status.innerText(),/休眠/);assert.equal(await state.getAttribute('data-state'),'up');
  await scan('busy');
  assert.equal(await state.getAttribute('data-state'),'down');
  assert.equal(loads,1);assert.equal(await page.locator('.job input:checked').count(),1);
  token++;
  await page.evaluate(next=>{fixture.mode='ok';fixture.items.push(next)},item(22));
  await page.click('#reconnect');await idle();
  assert.equal(denied,1);assert.deepEqual(actions,['add','add']);
  assert.equal(await page.locator('.job').count(),2);
  assert.equal(await page.locator('.job input:checked').count(),1);
  assert.equal(await state.getAttribute('data-state'),'up');
  await page.evaluate(()=>ext('open','ignored').catch(()=>{}));
  assert.deepEqual(await page.evaluate(()=>fixture.actions),['open']);
  await scan('expired');assert.equal(loads,1);
  await page.locator('.job input:checked').uncheck();
  await page.locator('details:has(#sources) summary').click();
  await page.fill('#sources','draft');
  assert.equal(await page.inputValue('#sources'),'draft');
  await scan('expired');assert.equal(loads,1);
  await page.fill('#sources','');
  await Promise.all([page.waitForEvent('domcontentloaded'),page.click('#sync')]);
  await status.filter({hasText:'已收取'}).waitFor();await idle();
  assert.equal(loads,2);await scan('expired');assert.equal(loads,2);
  assert.ok(actions.every(a=>a==='add'));assert.deepEqual(errors,[]);
  console.log('PASS: cold wake, stale bridge, timeouts, retry, preserved selections, session rotation, no duplicate actions');
  // The previous unpacked extension sends only a result. A late injection
  // can miss the first ping entirely, including the acknowledgement.
  const legacyPage=await browser.newPage({viewport:{width:390,height:840}});
  legacyPage.setDefaultTimeout(6500);
  let visits=0;
  await legacyPage.route('**/*',r=>{
   const pathname=new URL(r.request().url()).pathname;
   if(pathname==='/batch.html'){
    visits++;
    return r.fulfill({contentType:'text/html; charset=utf-8',body:html.replace('[1200,2500,5000]','[180,240,300]')});
   }
   if(pathname==='/api/batch')return r.fulfill({json:{jobs}});
   if(pathname==='/0/library.json')return r.fulfill({json:[]});
   return r.abort();
  });
  await legacyPage.addInitScript(row=>{
   window.count=0;
   window.missing=false;
   window.addEventListener('message',e=>{
    if(e.data.type!=='siyuan-connect'||window.missing)return;
    const {action,id}=e.data;
    if(action==='ping'&&++window.count===1)return;
    const data=action==='ping'?{version:'1.3.1',catalog:true,batch:true}:{replays:[row]};
    window.postMessage({type:'siyuan-result',id,...data},location.origin);
   });
  },item(21));
  await legacyPage.goto(origin);
  await legacyPage.locator('#status').filter({hasText:'已收取'}).waitFor();
  assert.equal(await legacyPage.evaluate(()=>window.count),2);
  assert.match(await legacyPage.locator('#connection').innerText(),/1\.3\.1/);
  await legacyPage.locator('.job input').first().check();
  await legacyPage.evaluate(()=>{window.missing=true;window.dispatchEvent(new Event('focus'))});
  await legacyPage.locator('#reconnect').waitFor();
  assert.equal(visits,1);
  assert.equal(await legacyPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await legacyPage.evaluate(()=>{window.missing=false;document.dispatchEvent(new Event('visibilitychange'))});
  await legacyPage.locator('#status').filter({hasText:'已收取'}).waitFor();
  assert.equal(await legacyPage.locator('.job input:checked').count(),1);
  assert.equal(visits,1);
  console.log('PASS: legacy bridge without ACK, disappeared bridge and automatic reconnection on visibility change');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
