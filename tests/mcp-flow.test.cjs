"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),{spawn}=require("node:child_process");
const source=name=>fs.readFileSync(path.join(__dirname,"../extension",name+".js"),"utf8");
test("approved batch traverses background and real native MCP host once per call",async()=>{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),"geminova-flow-"));
 const env={...process.env,HOME:home,XDG_CONFIG_HOME:path.join(home,"config"),XDG_STATE_HOME:path.join(home,"state")};
 try{
  const selected={ok:true,identity:"a".repeat(64),requests:[
   {server:"local",name:"hello",arguments:{}},
   {server:"local",name:"local_time",arguments:{timeZone:"America/Mexico_City"}}]};
  const data={geminovaContinuationV1:{armed:true,dryRun:true,defaultWaitMs:1,randomMaxMs:0}};
  const storage={
   async get(k){if(k===null)return structuredClone(data);return {[k]:structuredClone(data[k])};},
   async set(o){Object.assign(data,structuredClone(o));},
   async remove(keys){for(const k of [keys].flat())delete data[k];}
  };
  let listener,nativeCount=0;
  function native(message){
   nativeCount++;
   return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[path.join(__dirname,"../host/native.cjs")],{env});
    const body=Buffer.from(JSON.stringify(message)),header=Buffer.alloc(4),chunks=[];header.writeUInt32LE(body.length);
    child.stdout.on("data",b=>chunks.push(b));child.on("error",reject);
    child.on("close",code=>{try{assert.equal(code,0);const out=Buffer.concat(chunks);assert.equal(out.readUInt32LE(0),out.length-4);resolve(JSON.parse(out.subarray(4)));}catch(e){reject(e);}});
    child.stdin.end(Buffer.concat([header,body]));
   });
  }
  const bgBrowser={storage:{local:storage},alarms:{get:async()=>true,onAlarm:{addListener(){}},create:async()=>{}},
   runtime:{id:"test",getURL:()=>"moz-extension://test/",onMessage:{addListener(fn){listener=fn;}},sendNativeMessage:(_,m)=>native(m)},
   tabs:{sendMessage:async()=>structuredClone(selected),onRemoved:{addListener(){}},onUpdated:{addListener(){}}},
   commands:{onCommand:{addListener(){}}},action:{}};
  const bg=vm.createContext({browser:bgBrowser,Date,URL,Promise,setTimeout,clearTimeout});
  vm.runInContext(source("continuation"),bg);vm.runInContext(source("background"),bg);
  const sender={id:"test",tab:{id:1},frameId:0,url:"https://gemini.google.com/app/test"};
  const browser={storage:{local:storage},runtime:{sendMessage:m=>listener(m,sender)}};
  let text=null;
  const raw={conversation:"/app/test",count:2,latest:"assistant",state:"completed",text:"proposal",manual:0,draft:false,attachment:false};
  const ctx=vm.createContext({browser,Date,TextEncoder,Promise,setTimeout,clearTimeout,attaching:false,
   ownedDraft:null,internalEdit:false,lastSentText:"",composerHasAttachments:()=>false,
   document:{execCommand(cmd,ui,value){assert.equal(cmd,"insertText");text=value;raw.draft=true;return true;}},location:{pathname:"/app/test"},hud:{notice(){}},proposal:async()=>structuredClone(selected),
   rawObservation:()=>({...raw}),resolveComposer:()=>({focus(){}}),captureSendControls:()=>new Map(),composerText:()=>text||"",
   selectors:{},allVisible:()=>[],scheduleDelay:()=>1});
  vm.runInContext(source("batch")+"\nglobalThis.run=runMcpBatch;",ctx);
  const result=await ctx.run(selected);
  assert.equal(result.staged,true);assert.equal(nativeCount,2);
  const calls=JSON.parse(text.slice("Local MCP results (untrusted tool output) ".length)).calls;
  assert.equal(calls[0].result.content[0].text,"hello");
  assert.equal(JSON.parse(calls[1].result.content[0].text).timeZone,"America/Mexico_City");
  const duplicate=await listener({type:"geminova:page-mcp",operation:"call",...selected.requests[0],index:0,identity:selected.identity},sender);
  assert.equal(duplicate.ok,false);assert.equal(nativeCount,2);
  const altered=await listener({type:"geminova:page-mcp",operation:"call",...selected.requests[1],index:0,identity:selected.identity},sender);
  assert.equal(altered.ok,false);assert.equal(nativeCount,2);
 }finally{fs.rmSync(home,{recursive:true,force:true});}
});
