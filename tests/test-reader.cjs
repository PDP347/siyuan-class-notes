// Local-only fixtures. No school connection, user browser or extension needed.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const asset=name=>fs.readFileSync(path.join(__dirname,'..','assets',name),'utf8');
const origin='http://127.0.0.1:18768';
const item=(id,course_id,hour)=>({id,course_id,course:'材料 力学',title:'测试课 '+id,date:'2026-01-01 '+hour+':00'});
const rows=[item('14','71','10'),item('15','72','11'),item('16','71','12')];
const shell=asset('library.html').replace('/* READER_BRIDGE */',()=>asset('reader-bridge.js'));
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROME||undefined});
 try{
  const page=await browser.newPage();
  const errors=[],loads=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(6000);
  await page.route('**/*',r=>{
   const p=new URL(r.request().url()).pathname;
   const html=body=>r.fulfill({contentType:'text/html',body});
   if(p==='/0/library.html')return html(shell);
   if(p==='/0/library.json')return r.fulfill({json:rows});
   const match=p.match(/^\/(\d+)\/index.html$/);
   if(!match)return r.fulfill({status:404});
   const id=match[1];loads.push(id);
   return html('<video></video><div class="video-foot"><span id="status">'+id+'</span>'+
    '<a href="https://lms.xjtu.edu.cn/course/71/learning-activity#/'+id+'">学校</a></div>'+
    '<script>'+asset('reader-bridge.js')+'\n'+asset('video-refresh.js')+'</script>');
  });
  await page.addInitScript(()=>{
   if(window!==window.top)return;
   window.messages=[];
   window.addEventListener('message',e=>{
    if(e.data?.type!=='siyuan-connect')return;
    window.messages.push([e.data.action,e.data.source]);
    window.postMessage({type:'siyuan-result',id:e.data.id,error:e.data.action==='open'?'测试完成':''},location.origin);
   });
  });
  await page.goto(origin+'/0/library.html#14');
  const view=page.frameLocator('#reader');
  async function check(id){
   await view.locator('#status').filter({hasText:id}).waitFor();
   assert.equal(new URL(page.url()).hash,'#'+id);
   assert.equal(page.frames().length,2);
  }
  await check('14');
  assert.equal(await page.locator('#lessons button').count(),2);
  assert.equal(await page.locator('#course option').count(),2);
  await page.click('#next');await check('16');
  await view.locator('#retry-video').click();
  await view.locator('#status').filter({hasText:'测试完成'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.messages.map(x=>x[0])),['ping','open']);
  assert.equal(await page.evaluate(()=>window.messages[1][1]),'https://lms.xjtu.edu.cn/course/71/learning-activity#/16');
  await page.selectOption('#course','72');await check('15');
  rows.push(item('18','72','13'));
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForFunction(()=>document.querySelectorAll('#lessons button').length===2);
  await check('15');assert.deepEqual(loads,['14','16','15']);
  await page.click('#next');await check('18');
  await page.setViewportSize({width:390,height:810});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.reload();await check('18');
  assert.deepEqual(errors,[]);
  console.log('PASS multi-lesson navigation, course ID isolation, extension bridge, mobile and catalog refresh');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
