const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
class El {
 constructor(){this.children=[];this.dataset={};this.classList={toggle(){},add(){}};this.events={};this.currentTime=0}
 append(...els){this.children.push(...els)}
 setAttribute(){}
 addEventListener(name,fn){this.events[name]=fn}
}
function run(offline=false,verified=true){
 const head=new El(),screen=new El(),panel=new El(),doc=new El();
 const audio=offline?Object.assign(new El(),{parentElement:screen}):null;
 const videos=offline?[]:['teacher','computer'].map(id=>Object.assign(new El(),{id,display:id==='teacher'?'block':'none',addTextTrack(){throw Error('overlay track created')}}));
 head.parentElement=panel;panel.querySelector=()=>screen;screen.after=bar=>panel.append(bar);
 Object.assign(doc,{getElementById:id=>id==='offline-audio'?audio:null,querySelector:()=>head,querySelectorAll:()=>videos,createElement:()=>new El(),head:new El(),fullscreenEnabled:true});
 panel.requestFullscreen=()=>{doc.fullscreenElement=panel};
 const context={document:doc,transcript:[{start:0,end:2,text:'开头'},{start:4,end:6,text:'<公式>'}],DATA:{offset:1,offset_verified:verified},getComputedStyle:v=>v,window:new El(),setInterval(){},clearInterval(){}};
 vm.runInNewContext(fs.readFileSync(require('path').join(__dirname,'../assets/classroom-captions.js'),'utf8'),context);
 return {panel,doc,head,bar:(audio?screen:panel).children[0],audio,videos,buttons:head.children.at(-1).children[1].children};
}
const x=run(),[teacher,computer]=x.videos;
assert.equal(x.bar.textContent,'开头');
teacher.currentTime=2.5;teacher.events.seeked();assert.match(x.bar.textContent,/无字幕/);
teacher.display='none';computer.display='block';computer.currentTime=3.1;computer.events.timeupdate();
assert.equal(x.bar.textContent,'<公式>');
x.buttons[1].onclick();assert.match(x.bar.textContent,/无字幕/);
teacher.display='block';computer.display='none';teacher.currentTime=4.1;teacher.events.seeking();
assert.equal(x.bar.textContent,'<公式>');
x.head.children[0].onclick();assert.equal(x.bar.hidden,true);
x.head.children[0].onclick();assert.equal(x.bar.hidden,false);
x.head.children[1].onclick();assert.equal(x.doc.fullscreenElement,x.panel);
const y=run(false,false);y.videos[0].display='none';y.videos[1].display='block';y.videos[1].events.loadedmetadata();assert.match(y.bar.textContent,/待校准/);
const z=run(true);z.audio.currentTime=4.1;z.audio.events.seeked();assert.equal(z.bar.textContent,'<公式>');
z.buttons[1].onclick();assert.match(z.bar.textContent,/无字幕/);
console.log('PASS: separate bar, fullscreen panel, toggle, seeking, gaps, route offsets and offline audio');
