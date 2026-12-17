const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path');
const code=fs.readFileSync(path.join(__dirname,'../extension/catalog.js'),'utf8');
function el(text,attrs={},children=[]){const n={innerText:text,children,getAttribute:k=>attrs[k]??null,querySelectorAll:()=>children.flatMap(c=>[c,...c.querySelectorAll()]),contains:x=>n===x||children.some(c=>c.contains(x))};children.forEach(c=>c.parentElement=n);return n}
function scan(rows){return vm.runInNewContext(code,{URL,Map,Set,location:{href:'https://lms.xjtu.edu.cn/course/32333/learning-activity#/list',pathname:'/course/32333/learning-activity'},document:{querySelectorAll:()=>rows.flatMap(r=>[r,...r.querySelectorAll()])}})}
const text='自动控制原理\n课程时间 2026.12.07 14:00\n影片长度 00:50:00';
let r=scan([el(text,{},[el('课堂',{'data-activity-id':'1903850'})])]);assert.equal(r.replays.length,1);assert.ok(r.replays[0].source.endsWith('/1903850'));
r=scan([el(text,{},[el('课堂',{href:'https://lms.xjtu.edu.cn/course/32333/learning-activity?view=record#/1903850'})])]);assert.equal(r.replays.length,1);
r=scan([el('作业 待提交 '+text,{'data-activity-id':'123'})]);assert.equal(r.replays.length,0);
r=scan([el(text,{id:'1903850'})]);assert.equal(r.diagnostic.missingEntry,1);assert.equal(r.replays.length,0);
r=scan([el(text,{},[el('a',{'data-activity-id':'1'}),el('b',{'data-activity-id':'2'})])]);assert.equal(r.diagnostic.ambiguous,1);
console.log('PASS catalog: activity attributes, query URLs, homework exclusion, unknown IDs, ambiguity');
// Regression: legacy Angular titles have no href, ID belongs to the outer row scope.
function angularScan(id,available=true){
 const row=el(text),container=el(text,{'ng-repeat':'activity in activities'},[row]);
 row.closest=()=>container;container.closest=()=>container;
 container.querySelector=()=>({});
 return vm.runInNewContext(code,{URL,Map,Set,location:{href:'https://lms.xjtu.edu.cn/course/32333/learning-activity#/list',pathname:'/course/32333/learning-activity'},document:{querySelectorAll:()=>[row]},window:{angular:available?{element:n=>({scope:()=>({activity:{id}})})}:undefined}});
}
r=angularScan(1903850);assert.equal(r.replays.length,1);assert.ok(r.replays[0].source.endsWith('/1903850'));assert.equal(r.diagnostic.angularMatched,1);
r=angularScan(null,false);assert.equal(r.replays.length,0);assert.equal(r.diagnostic.angularUnavailable,1);
r=angularScan('../../bad');assert.equal(r.replays.length,0);
console.log('PASS Angular regression: outer row binding, unavailable scope, invalid ID');
