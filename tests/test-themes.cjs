// Offline theme controls shared by desktop and tablet readers.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const js=fs.readFileSync(path.join(__dirname,'../assets/classroom-themes.js'),'utf8');
const names=['晴空双栏','大屏跟课','松墨讲义','夜紫','深海蓝','纸白','暖米','墨绿','浅紫'];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROME||undefined});
 try {
  const page=await browser.newPage({hasTouch:true});
  page.setDefaultTimeout(5000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:
   '<!doctype html><html><meta name="viewport" content="width=device-width"><header style="display:flex;justify-content:flex-end"></header>'+
   (r.request().url().endsWith('/tablet')?'<audio id="offline-audio"></audio>':'')+
   '<main style="--video:47%"><button class="event"><strong>时间轴</strong></button></main><script>'+js+'</script></html>'}));
  const menu=page.locator('header .palette summary'),picker=page.locator('#classroom-theme-picker');
  for(const [kind,width,height] of [['desktop',1400,800],['tablet',768,1024],['tablet',360,640]]){
   await page.setViewportSize({width,height});
   await page.goto('http://127.0.0.1:18768/'+kind);
   assert.deepEqual(await picker.locator('button').allTextContents(),names);
   for(const name of names){
    await menu.tap();
    const box=await picker.boundingBox();
    assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=height);
    await picker.getByRole('button',{name,exact:true}).tap();
    await picker.waitFor({state:'hidden'});
    assert.equal(await picker.locator('[aria-pressed=true]').textContent(),name);
    assert.equal(await page.locator('main').evaluate(n=>n.style.getPropertyValue('--video')),'47%');
    assert.ok(await page.locator('.event strong').evaluate(n=>getComputedStyle(n).color===getComputedStyle(document.body).color));
   }
   await page.reload();
   assert.equal(await picker.locator('[aria-pressed=true]').textContent(),'浅紫');
   await menu.tap();await page.keyboard.press('Escape');await picker.waitFor({state:'hidden'});
  }
  assert.deepEqual(errors,[]);
  console.log('PASS nine themes, menu bounds, persistence, colors and keyboard dismissal');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
