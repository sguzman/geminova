"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../extension/batch.js"),"utf8");
function fixture({armed=true,dryRun=false,failIndex=-1}={}){
 const id="a".repeat(64),requests=[{server:"local",name:"hello",arguments:{}},{server:"local",name:"local_time",arguments:{}}];
 const selected={ok:true,identity:id,requests},data={geminovaContinuationV1:{armed,dryRun,defaultWaitMs:10,randomMaxMs:0}};
 let draftText="";
 const calls=[],events=[],editor={focus(){}},raw={conversation:"/app/a",count:2,latest:"assistant",state:"completed",text:"proposal",manual:1,draft:false,attachment:false};
 const button={click(){events.push("send");raw.count++;raw.latest="user";}};
 const browser={storage:{local:{
  async get(k){return {[k]:structuredClone(data[k])};},
  async set(o){Object.assign(data,structuredClone(o));},
  async remove(k){delete data[k];}
 }},runtime:{async sendMessage(m){calls.push(m);events.push("call");return m.index===failIndex?{ok:false,error:"uncertain"}:{ok:true,result:{content:[{type:"text",text:m.name}]}};}}};
 const ctx=vm.createContext({browser,TextEncoder,Date,setTimeout,clearTimeout,Promise,document:{execCommand(cmd,ui,text){assert.equal(cmd,"insertText");draftText=text;raw.draft=true;events.push("stage-text");return true;}},
  location:{pathname:"/app/a"},attaching:false,internalEdit:false,composerHasAttachments:()=>raw.attachment,
  hud:{notice(){}},proposal:async()=>selected,rawObservation:()=>({...raw}),resolveComposer:()=>editor,
  captureSendControls:()=>new Map(),composerText:()=>draftText,selectors:{},allVisible:()=>[],
  async uploadTextAttachment(text,spec){events.push("upload");assert.match(text,/Local MCP results/);assert.match(spec.name,/\.txt$/);raw.attachment=true;return {ok:true};},
  scheduleDelay:()=>10,attachmentEvidence:()=>({sameComposer:true,draftChanged:false,filenameVisible:raw.attachment,busy:false,blocked:false}),
  resolveSendControl:()=>button,buttonEnabled:()=>true});
 vm.runInContext(source+"\nglobalThis.run=runMcpBatch;globalThis.cache=batchCache;",ctx);
 return {ctx,selected,data,calls,events,raw,id};
}
test("approved batch runs sequentially, attaches once, waits, sends and clears after acknowledgment",async()=>{
 const f=fixture(),start=Date.now(),r=await f.ctx.run(f.selected);
 assert.equal(r.acknowledged,true);assert.deepEqual(f.events,["call","call","upload","send"]);
 assert.ok(Date.now()-start>=10);assert.equal(f.calls[1].index,1);assert.equal(await f.ctx.cache(f.id),null);
});
test("dry run attaches the combined file and never sends",async()=>{
 const f=fixture({dryRun:true}),r=await f.ctx.run(f.selected);
 assert.equal(r.staged,true);assert.deepEqual(f.events,["call","call","upload"]);
 assert.equal((await f.ctx.cache(f.id)).status,"staged");
});
test("disarmed and changed proposals never invoke tools",async()=>{
 const f=fixture({armed:false});assert.equal((await f.ctx.run(f.selected)).ok,false);assert.equal(f.calls.length,0);
 const g=fixture();assert.equal((await g.ctx.run({...g.selected,requests:[]})).ok,false);assert.equal(g.calls.length,0);
});
test("uncertain calls stop the batch and retain a partial cache without uploading",async()=>{
 const f=fixture({failIndex:0}),r=await f.ctx.run(f.selected);
 assert.equal(r.ok,false);assert.deepEqual(f.events,["call"]);
 const cache=await f.ctx.cache(f.id);assert.equal(cache.complete,false);assert.equal(cache.calls[1].error,"Not run after an uncertain outcome");
 assert.equal((await f.ctx.run(f.selected)).ok,false);assert.equal(f.calls.length,1);
});
test("manual edits during the wait hold the attachment",async()=>{
 const f=fixture();setTimeout(()=>{f.raw.manual++;},2);
 const r=await f.ctx.run(f.selected);
 assert.equal(r.ok,false);assert.equal(f.events.includes("send"),false);
});

test("explicitly sending a manually attached cached file never reruns tools or uploads",async()=>{
 const f=fixture({dryRun:true});
 assert.equal((await f.ctx.run(f.selected)).staged,true);
 f.data.geminovaContinuationV1.dryRun=false;
 f.events.length=0;
 const r=await f.ctx.run(f.selected,{useAttached:true});
 assert.equal(r.acknowledged,true);assert.deepEqual(f.events,["send"]);assert.equal(f.calls.length,2);
});
test("manual attachment mode cannot execute tools without a cache",async()=>{
 const f=fixture();const r=await f.ctx.run(f.selected,{useAttached:true});
 assert.equal(r.ok,false);assert.deepEqual(f.events,[]);
});

test("text fallback stages cached output and sends once after the delay",async()=>{
 const f=fixture({dryRun:true});
 assert.equal((await f.ctx.run(f.selected)).staged,true);
 f.data.geminovaContinuationV1.dryRun=false;f.raw.attachment=false;f.events.length=0;
 const r=await f.ctx.run(f.selected,{useText:true});
 assert.equal(r.acknowledged,true);assert.deepEqual(f.events,["stage-text","send"]);assert.equal(f.calls.length,2);
});
test("text fallback respects dry run and requires a cache",async()=>{
 const f=fixture({dryRun:true});
 assert.equal((await f.ctx.run(f.selected,{useText:true})).ok,false);assert.equal(f.calls.length,0);
 await f.ctx.run(f.selected);f.raw.attachment=false;f.events.length=0;
 assert.equal((await f.ctx.run(f.selected,{useText:true})).staged,true);
 assert.deepEqual(f.events,["stage-text"]);
});
test("focused Enter fallback submits staged text once when no button is found",async()=>{
 const f=fixture({dryRun:true});
 await f.ctx.run(f.selected);f.data.geminovaContinuationV1.dryRun=false;f.raw.attachment=false;f.events.length=0;
 f.ctx.resolveSendControl=()=>null;
 f.ctx.KeyboardEvent=class{constructor(type,opts){this.type=type;this.key=opts.key;}};
 f.ctx.resolveComposer=()=>({focus(){},dispatchEvent(e){assert.equal(e.key,"Enter");f.events.push("enter");f.raw.count++;f.raw.latest="user";}});
 // Keep editor identity stable across preflight rechecks.
 const editor=f.ctx.resolveComposer();f.ctx.resolveComposer=()=>editor;
 const r=await f.ctx.run(f.selected,{useText:true});
 assert.equal(r.acknowledged,true);assert.deepEqual(f.events,["stage-text","enter"]);
});
