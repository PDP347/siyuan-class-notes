window.addEventListener('message',async e=>{
 if(e.source!==window||e.origin!==location.origin||e.data?.type!=='siyuan-connect')return;
 const {id,action,source}=e.data;
 if(typeof id!=='string'||!['ping','catalog','poll','open','close'].includes(action))return;
 const reply=result=>window.postMessage({type:'siyuan-result',id,...result},location.origin);
 try{
  // An acknowledgement proves the page bridge exists even on a slow cold start.
  if(action==='ping')window.postMessage({type:'siyuan-ack',id},location.origin);
  const result=await chrome.runtime.sendMessage({type:action,source});
  if(!result)throw Error('No response');
  reply(result);
 }catch(e){
  const stale=/context invalidated/i.test(e.message)||!globalThis.chrome?.runtime?.id;
  reply(stale
   ?{kind:'stale',error:'本页的扩展连接已过期，请刷新本页。'}
   :{kind:'worker',error:'扩展后台暂时没有响应，请稍后重试。'});
 }
});
