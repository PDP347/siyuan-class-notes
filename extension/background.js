const LOCAL='http://127.0.0.1:18768/';
const school=u=>/^https:\/\/(lms|lms-new|rms-v5)\.xjtu\.edu\.cn\//.test(u||'');
const activity=u=>{try{const x=new URL(u);return x.protocol==='https:'&&!x.search&&((x.hostname==='lms.xjtu.edu.cn'&&/^\/course\/\d+\/learning-activity$/.test(x.pathname)&&/^#\/\d+$/.test(x.hash))||(x.hostname==='lms-new.xjtu.edu.cn'&&/^\/[a-zA-Z-]+\/course\/\d+\/activity\/lesson\/\d+$/.test(x.pathname)));}catch{return false;}};
const validMedia=u=>{try{const x=new URL(u);return x.protocol==='https:'&&x.hostname.endsWith('.xjtu.edu.cn')&&!x.username&&!x.password&&!x.port;}catch{return false;}};
chrome.action?.onClicked.addListener(async()=>{
 const url=LOCAL+'batch.html';
 const [tab]=await chrome.tabs.query({url});
 if(tab){await chrome.tabs.update(tab.id,{active:true});await chrome.windows.update(tab.windowId,{focused:true})}
 else await chrome.tabs.create({url});
});
let serial=Promise.resolve();
chrome.runtime.onMessage.addListener((m,s,reply)=>{serial=serial.catch(()=>{}).then(async()=>{try{reply(await handle(m,s));}catch(e){reply({error:e.message});}});return true;});
async function handle(m,s){
 const state=(await chrome.storage.session.get('state')).state||{jobs:{}};const save=()=>chrome.storage.session.set({state:{jobs:state.jobs}});
 if(school(s.url)){
  const job=state.jobs[s.tab?.id];if(!job||Date.now()-job.created>900000)return {};
  if(m.type==='context')return {mode:'media'};
  if(m.type==='capture'){for(const [route,url] of Object.entries(m.media||{}))if(['teacher','computer'].includes(route)&&validMedia(url))job.media[route]=url;await save();return {ok:true};}return {};
 }
 if(!s.url?.startsWith(LOCAL))return {};
 if(m.type==='catalog'){
  const tabs=await chrome.tabs.query({url:'https://lms.xjtu.edu.cn/*'}),found=new Map();
  // Prefer the last visited tab that actually yielded recordings. Background
  // players and unrelated LMS pages must not decide which course to show.
  let accessed=0,preferredCourse=null;
  const diagnostic={pages:tabs.length,frames:0,rows:0,missingEntry:0,ambiguous:0,failedPages:0,angularMatched:0,angularUnavailable:0,samples:[]};
  for(const tab of tabs){try{
   const frames=await chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},world:'MAIN',files:['catalog.js']});
   const courses=new Set();
   for(const frame of frames){
    if(!frame.result)continue;
    diagnostic.frames++;
    diagnostic.samples.push(...(frame.result.diagnostic?.samples||[]).slice(0,2));
    for(const key of ['rows','missingEntry','ambiguous','angularMatched','angularUnavailable'])diagnostic[key]+=frame.result.diagnostic?.[key]||0;
    for(const row of frame.result.replays||[]){
     const id=row.source?.match(/^https:\/\/lms\.xjtu\.edu\.cn\/course\/(\d+)\/learning-activity#\/\d+$/)?.[1];
     if(id){courses.add(id);found.set(row.source,row)}
    }
   }
   if(courses.size===1&&tab.lastAccessed>accessed){
    accessed=tab.lastAccessed;preferredCourse=[...courses][0];
   }
  }catch{diagnostic.failedPages++;}}
  return {ok:true,replays:[...found.values()],diagnostic,preferredCourse,accessed};
 }
 if(m.type==='ping')return {ok:true,version:'1.3.1',batch:true,catalog:true};
 if(m.type==='close'){
  for(const [id,j] of Object.entries(state.jobs))if(j.owner===s.tab.id&&j.source===m.source){delete state.jobs[id];try{await chrome.tabs.remove(Number(id));}catch{}}
  await save();return {ok:true};
 }
 if(m.type==='open'){
  if(!activity(m.source))throw Error('无效的回放入口');const tab=await chrome.tabs.create({url:m.source});state.jobs[tab.id]={owner:s.tab.id,source:m.source,created:Date.now(),media:{}};await save();return {ok:true};
 }
 if(m.type==='poll'){const jobs=Object.values(state.jobs).filter(j=>j.owner===s.tab.id&&(!m.source||j.source===m.source)&&Date.now()-j.created<900000).sort((a,b)=>b.created-a.created);return {ok:true,media:jobs[0]?.media||{}};}return {};
}
chrome.tabs.onRemoved.addListener(id=>{serial=serial.then(async()=>{const {state}=await chrome.storage.session.get('state');if(!state)return;delete state.jobs[id];for(const key of Object.keys(state.jobs))if(state.jobs[key].owner===id)delete state.jobs[key];await chrome.storage.session.set({state:{jobs:state.jobs}});});});
