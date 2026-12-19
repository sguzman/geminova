"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const content=fs.readFileSync(path.join(__dirname,"../extension/content.js"),"utf8");
const discovery=content.slice(content.indexOf('let autoChecked='),content.indexOf('async function tick('));
function fixture(){
 const raw={conversation:"/app/a",count:2,latest:"assistant",state:"completed",text:"proposal",responseId:"r",draft:false,attachment:false};
 const found={ok:true,identity:"a".repeat(64),requests:[]},runs=[],notices=[];
 const ctx=vm.createContext({Date,Set,document:{},batchBusy:false,mcpGate:{allows:()=>true},rawObservation:()=>raw,proposal:async()=>found,
  hud:{suggest(){},notice:s=>notices.push(s)},lastView:{armed:false,autoApproveMcp:true},
  batchCache:async()=>null,resolveComposer:()=>({}),batchDraftMatches:()=>false,
  browser:{runtime:{sendMessage:async()=>({seen:false})}},
  runMcpBatch:async(r,o)=>{runs.push([r,o]);return {ok:true};}});
 vm.runInContext(discovery+"\nglobalThis.discover=discoverMcp;",ctx);
 return {ctx,raw,found,runs,notices};
}
test("discovery automatically runs once after arming with saved approval enabled",async()=>{
 const f=fixture();await f.ctx.discover(f.raw);assert.equal(f.runs.length,0);
 f.ctx.lastView.armed=true;await f.ctx.discover(f.raw);await f.ctx.discover(f.raw);
 assert.equal(f.runs.length,1);assert.equal(f.runs[0][1].automatic,true);
});
test("disabled approval and unrelated drafts never trigger automatic execution",async()=>{
 const f=fixture();f.ctx.lastView={armed:true,autoApproveMcp:false};await f.ctx.discover(f.raw);
 f.ctx.lastView.autoApproveMcp=true;f.raw.draft=true;await f.ctx.discover(f.raw);assert.equal(f.runs.length,0);
 f.raw.draft=false;await f.ctx.discover(f.raw);assert.equal(f.runs.length,1);
});
test("an existing journal reservation prevents automatic re-execution",async()=>{
 const f=fixture();f.ctx.lastView.armed=true;f.ctx.browser.runtime.sendMessage=async()=>({seen:true});
 await f.ctx.discover(f.raw);assert.equal(f.runs.length,0);
});
