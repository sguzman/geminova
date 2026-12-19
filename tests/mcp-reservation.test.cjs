"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const source=n=>fs.readFileSync(path.join(__dirname,"../extension",n+".js"),"utf8");
test("preflight rejections never start native tools and distinguish prior attempts",async()=>{
 const id="a".repeat(64),legacy="b".repeat(64),request={server:"local",name:"hello",arguments:{}};
 const data={geminovaContinuationV1:{armed:true},geminovaMcpJournalV1:[]};
 const storage={async get(k){return {[k]:data[k]};},async set(o){Object.assign(data,o);},async remove(){}};
 let listener,native=0,proposal={ok:true,identity:id,requests:[request],legacyIdentities:[legacy]};
 const browser={storage:{local:storage},alarms:{get:async()=>true,onAlarm:{addListener(){}},create:async()=>{}},
  runtime:{id:"test",getURL:()=>"moz-extension://test/",onMessage:{addListener(f){listener=f;}},sendNativeMessage:async()=>{native++;return {ok:true};}},
  tabs:{sendMessage:async()=>proposal,onRemoved:{addListener(){}},onUpdated:{addListener(){}}},commands:{onCommand:{addListener(){}}}};
 const ctx=vm.createContext({browser,Date,URL,Promise,setTimeout,clearTimeout});
 vm.runInContext(source("continuation"),ctx);vm.runInContext(source("background"),ctx);
 const sender={id:"test",tab:{id:1},frameId:0,url:"https://gemini.google.com/app/a"};
 const call=()=>listener({type:"geminova:page-mcp",operation:"call",identity:id,index:0,...request},sender);
 proposal={...proposal,identity:"c".repeat(64)};
 let r=await call();assert.equal(r.notStarted,true);assert.equal(r.code,"proposal-changed");assert.equal(native,0);
 proposal={...proposal,identity:id};data.geminovaMcpJournalV1=[legacy+":0"];
 r=await call();assert.equal(r.code,"already-attempted");assert.equal(native,0);
 data.geminovaMcpJournalV1=[];r=await call();assert.equal(r.ok,true);assert.equal(native,1);
 r=await call();assert.equal(r.code,"already-attempted");assert.equal(native,1);
 data.geminovaContinuationV1.armed=false;r=await call();assert.equal(r.code,"disarmed");assert.equal(native,1);
});
