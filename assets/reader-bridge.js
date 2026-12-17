// Always talk to the extension from its top-level local tab.
function readerBridge(action,source){
 return new Promise((resolve,reject)=>{
  const id=crypto.randomUUID();
  function finish(){clearTimeout(timer);window.removeEventListener('message',receive)}
  function receive(e){
   if(e.source!==window||e.origin!==location.origin||e.data?.type!=='siyuan-result'||e.data.id!==id)return;
   finish();
   if(e.data.error)reject(Error(e.data.error));else resolve(e.data);
  }
  const timer=setTimeout(()=>{finish();reject(Error('请在 Chrome 或 Edge 启用思源课堂回放连接扩展，再刷新本页。'))},4500);
  window.addEventListener('message',receive);
  window.postMessage({type:'siyuan-connect',id,action,source},location.origin);
 });
}
