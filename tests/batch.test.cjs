"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../extension/batch.js"),"utf8");
function fixture({armed=true,dryRun=false,failIndex=-1,ack="user",fast=false}={}){
 const id="a".repeat(64),requests=[{server:"local",name:"hello",arguments:{}},{server:"local",name:"local_time",arguments:{}}];
 const selected={ok:true,identity:id,requests},data={geminovaContinuationV1:{armed,dryRun,autoApproveMcp:true,defaultWaitMs:10,randomMaxMs:0}};
 let draftText="";
 const calls=[],events=[],editor={focus(){}},raw={conversation:"/app/a",count:2,latest:"assistant",state:"completed",text:"proposal",manual:1,draft:false,attachment:false};
 function sent(){
  raw.user=draftText;draftText="";raw.draft=false;
  if(ack==="user"){raw.count++;raw.latest="user";}
  if(ack==="response"){raw.text="new response";} 
 }
 const button={click(){events.push("send");sent();}};
 const browser={storage:{local:{
  async get(k){return {[k]:structuredClone(data[k])};},
  async set(o){Object.assign(data,structuredClone(o));},
  async remove(k){delete data[k];}
 }},runtime:{async sendMessage(m){calls.push(m);events.push("call");return m.index===failIndex?{ok:false,error:"uncertain"}:{ok:true,result:{content:[{type:"text",text:m.name}]}};}}};
 const ctx=vm.createContext({browser,TextEncoder,Date,setTimeout:fast?((f,n)=>setTimeout(f,Math.min(n,2))):setTimeout,clearTimeout,Promise,document:{execCommand(cmd,ui,text){assert.equal(cmd,"insertText");draftText=text;raw.draft=true;events.push("stage-text");return true;}},
  location:{pathname:"/app/a"},attaching:false,internalEdit:false,ownedDraft:null,lastSentText:"",composerHasAttachments:()=>raw.attachment,
  hud:{notice(){}},proposal:async()=>selected,rawObservation:()=>({...raw}),resolveComposer:()=>editor,
  captureSendControls:()=>new Map(),composerText:()=>draftText,selectors:{},allVisible:()=>[],
  scheduleDelay:()=>10,resolveSendControl:()=>button,buttonEnabled:()=>true});
 vm.runInContext(source+"\nglobalThis.run=runMcpBatch;globalThis.cache=batchCache;globalThis.ack=batchAckEvidence;",ctx);
 return {ctx,selected,data,calls,events,raw,id,editor,sent,clearDraft(){draftText="";raw.draft=false;},draft:()=>draftText};
}
test("approval runs tools sequentially, stages text, waits, sends and clears after acknowledgment",async()=>{
 const f=fixture(),start=Date.now(),r=await f.ctx.run(f.selected);
 assert.equal(r.acknowledged,true);assert.deepEqual(f.events,["call","call","stage-text","send"]);
 assert.ok(Date.now()-start>=10);assert.equal(f.calls[1].index,1);assert.equal(await f.ctx.cache(f.id),null);
});
test("dry run stages text and never sends",async()=>{
 const f=fixture({dryRun:true}),r=await f.ctx.run(f.selected);
 assert.equal(r.staged,true);assert.deepEqual(f.events,["call","call","stage-text"]);
 assert.match(f.draft(),/Local MCP results/);assert.equal((await f.ctx.cache(f.id)).status,"staged");
});
test("disarmed and changed proposals never invoke tools",async()=>{
 const f=fixture({armed:false});assert.equal((await f.ctx.run(f.selected)).ok,false);assert.equal(f.calls.length,0);
 const g=fixture();assert.equal((await g.ctx.run({...g.selected,requests:[]})).ok,false);assert.equal(g.calls.length,0);
});
test("uncertain calls stop and retain a partial cache",async()=>{
 const f=fixture({failIndex:0}),r=await f.ctx.run(f.selected);
 assert.equal(r.ok,false);assert.deepEqual(f.events,["call"]);
 const cache=await f.ctx.cache(f.id);assert.equal(cache.complete,false);assert.equal(cache.calls[1].error,"Not run after an uncertain outcome");
 assert.equal((await f.ctx.run(f.selected)).ok,false);assert.equal(f.calls.length,1);
});
test("manual edits during wait hold the draft",async()=>{
 const f=fixture();setTimeout(()=>{f.raw.manual++;},2);
 const r=await f.ctx.run(f.selected);assert.equal(r.ok,false);assert.equal(f.events.includes("send"),false);
});
test("cached results can be staged after clearing a dry-run draft without rerunning tools",async()=>{
 const f=fixture({dryRun:true});await f.ctx.run(f.selected);
 f.clearDraft();f.data.geminovaContinuationV1.dryRun=false;f.events.length=0;
 assert.equal((await f.ctx.run(f.selected)).acknowledged,true);
 assert.deepEqual(f.events,["stage-text","send"]);assert.equal(f.calls.length,2);
});
test("a stable changed response acknowledges when the rendered turn count stays constant",async()=>{
 const f=fixture({ack:"response"});assert.equal((await f.ctx.run(f.selected)).acknowledged,true);
 assert.equal(await f.ctx.cache(f.id),null);
});
test("an unconfirmed send remains reserved and cannot be retried",async()=>{
 const f=fixture({ack:"none",fast:true});const r=await f.ctx.run(f.selected);
 assert.equal(r.ok,false);assert.equal((await f.ctx.cache(f.id)).status,"send-attempted");
 assert.equal((await f.ctx.run(f.selected)).ok,false);assert.equal(f.events.filter(x=>x==="send").length,1);
});
test("acknowledgment rejects unchanged responses, uncleared drafts and other conversations",()=>{
 const f=fixture(),initial={...f.raw},expected="payload";
 assert.equal(f.ctx.ack({...initial},initial,expected),"none");
 assert.equal(f.ctx.ack({...initial,text:"new",draft:true},initial,expected),"none");
 assert.equal(f.ctx.ack({...initial,text:"new",conversation:"/app/b"},initial,expected),"none");
 assert.equal(f.ctx.ack({...initial,latest:"user",user:expected},initial,expected),"direct");
});
test("focused Enter fallback dispatches once when no button is found",async()=>{
 const f=fixture({fast:true});f.ctx.resolveSendControl=()=>null;
 f.ctx.KeyboardEvent=class{constructor(type,opts){this.type=type;this.key=opts.key;}};
 f.editor.dispatchEvent=e=>{assert.equal(e.key,"Enter");f.events.push("enter");f.sent();};
 assert.equal((await f.ctx.run(f.selected)).acknowledged,true);
 assert.deepEqual(f.events,["call","call","stage-text","enter"]);
});

test("automatic approval requires the saved setting and armed state",async()=>{
 const f=fixture();f.data.geminovaContinuationV1.autoApproveMcp=false;
 assert.equal((await f.ctx.run(f.selected,{automatic:true})).ok,false);assert.equal(f.calls.length,0);
 f.data.geminovaContinuationV1.autoApproveMcp=true;
 assert.equal((await f.ctx.run(f.selected,{automatic:true})).acknowledged,true);
 assert.deepEqual(f.events,["call","call","stage-text","send"]);
});
test("recover a matching previously staged pretty JSON draft without rerunning or duplicating",async()=>{
 const f=fixture({dryRun:true});await f.ctx.run(f.selected);
 const key="geminovaBatchV1:"+f.id,record=f.data[key];record.status="held";
 const pretty="Local MCP results (untrusted tool output)\n"+JSON.stringify({calls:record.calls},null,2);
 f.ctx.composerText=()=>pretty;f.raw.draft=true;f.data.geminovaContinuationV1.dryRun=false;f.events.length=0;
 const r=await f.ctx.run(f.selected,{automatic:true});
 assert.equal(r.acknowledged,true);assert.deepEqual(f.events,["send"]);assert.equal(f.calls.length,2);
});
test("unrelated drafts are never overwritten",async()=>{
 const f=fixture();f.raw.draft=true;f.ctx.composerText=()=>"my own draft";
 assert.equal((await f.ctx.run(f.selected,{automatic:true})).ok,false);assert.equal(f.calls.length,0);
});
test("matching uses parsed JSON and supports editor textContent when innerText adds line breaks",()=>{
 const f=fixture(),record={calls:[{result:{text:"line 1\nline 2"}}]};
 const pretty="Local MCP results (untrusted tool output)\n"+JSON.stringify({calls:record.calls},null,2);
 f.ctx.composerText=()=>"rendered with extra breaks";
 const match=vm.runInContext("batchDraftMatches",f.ctx);
 assert.equal(match({textContent:pretty},record),true);
 assert.equal(match({textContent:pretty.replace("line 1","different")},record),false);
});
test("a new stable rating acknowledges a plain response missing from the turn adapter",async()=>{
 const f=fixture({ack:"none",fast:true}),before={isConnected:true,compareDocumentPosition:()=>4},after={};
 f.ctx.latestResponseRating=()=>f.events.includes("send")?after:before;
 f.ctx.newResponseRating=(a,b)=>a===before&&b===after;
 assert.equal((await f.ctx.run(f.selected)).acknowledged,true);
 assert.equal(await f.ctx.cache(f.id),null);
});
test("a rejected preflight resumes at the first unstarted call without repeating completed tools",async()=>{
 const f=fixture(),send=f.ctx.browser.runtime.sendMessage;let blocked=true;
 f.ctx.browser.runtime.sendMessage=async m=>{
  if(m.index===1&&blocked)return {ok:false,notStarted:true,code:"proposal-changed",error:"Proposal changed"};
  return send(m);
 };
 assert.equal((await f.ctx.run(f.selected)).ok,false);
 let cache=await f.ctx.cache(f.id);assert.equal(cache.status,"retryable");assert.equal(cache.calls.length,1);
 blocked=false;
 assert.equal((await f.ctx.run(f.selected)).acknowledged,true);
 assert.deepEqual(f.calls.map(x=>x.index),[0,1]);
});
test("an uncertain native outcome is never resumed",async()=>{
 const f=fixture({failIndex:1});await f.ctx.run(f.selected);
 assert.equal((await f.ctx.cache(f.id)).status,"interrupted");
 assert.equal((await f.ctx.run(f.selected)).ok,false);assert.equal(f.calls.length,2);
});
test("rendered text and turn count changes do not stop an owned draft on the same turn",async()=>{
 const f=fixture();f.raw.mcpTurn="turn-1";
 setTimeout(()=>{f.raw.text="different JSON view";f.raw.count=1;},2);
 assert.equal((await f.ctx.run(f.selected)).acknowledged,true);
});
test("a different turn or manual draft activity still stops submission",async()=>{
 const f=fixture();f.raw.mcpTurn="turn-1";
 setTimeout(()=>{f.raw.mcpTurn="turn-2";},2);
 assert.equal((await f.ctx.run(f.selected)).ok,false);assert.equal(f.events.includes("send"),false);
});
