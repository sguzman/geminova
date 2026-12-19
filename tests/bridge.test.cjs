"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
test("proposal uses the adapter's latest response including fallback layouts",async()=>{
 const last={};
 const ctx=vm.createContext({document:{},conversationStructure:()=>({last,fallback:{}}),
  rawObservation:()=>({conversation:"/app/test",latest:"assistant",state:"completed",count:2,text:"reply"}),
  allVisible:(root)=>root===last?[{innerText:'{"geminova_tool":{"server":"local","name":"hello","arguments":{}}}'}]:[],
  hash:async()=>"identity"});
 vm.runInContext(fs.readFileSync(path.join(__dirname,"../extension/bridge.js"),"utf8")+"\nglobalThis.propose=proposal;",ctx);
 const result=await ctx.propose();
 assert.equal(result.ok,true);assert.equal(result.request.name,"hello");assert.equal(result.identity,"identity");
});
test("proposal accepts a bounded batch and binds the request list to its identity",async()=>{
 const last={},batch={innerText:JSON.stringify({geminova_tools:[
  {server:"local",name:"hello",arguments:{}},{server:"local",name:"local_time",arguments:{}}]})};
 let hashed="";
 const ctx=vm.createContext({document:{},conversationStructure:()=>({last}),
  rawObservation:()=>({conversation:"/app/test",latest:"assistant",state:"completed",count:2,text:"reply"}),
  allVisible:()=>[batch],hash:async text=>{hashed=text;return "identity";}});
 vm.runInContext(fs.readFileSync(path.join(__dirname,"../extension/bridge.js"),"utf8")+"\nglobalThis.propose=proposal;",ctx);
 const r=await ctx.propose();assert.equal(r.ok,true);assert.equal(r.requests.length,2);
 assert.match(hashed,/local_time/);
});
test("code editor content and nested pre/code are recognized once",()=>{
 const code={innerText:'{"geminova_tool":{"server":"local","name":"hello","arguments":{}}}'};
 const pre={innerText:code.innerText,contains:n=>n===code};
 const editor={textContent:'{"geminova_tool":{"server":"local","name":"local_time","arguments":{}}}'};
 const ctx=vm.createContext({allVisible:()=>[pre,code,editor]});
 vm.runInContext(fs.readFileSync(path.join(__dirname,"../extension/bridge.js"),"utf8")+"\nglobalThis.read=requestsIn;",ctx);
 assert.deepEqual(Array.from(ctx.read({}),r=>r.name),["hello","local_time"]);
});
test("proposal uses the viewer adapter to prepare a code view",async()=>{
 const last={},request={server:"local",name:"hello",arguments:{}};
 let prepared=false;
 const ctx=vm.createContext({document:{},rawObservation:()=>({conversation:"/app/a",count:2,latest:"assistant",state:"completed",text:"reply"}),
  conversationStructure:()=>({last}),hash:async()=>"digest",allVisible:()=>[],
  geminovaJsonViewer:{unique:x=>x,scan:()=>[],frames:()=>[],prepare:async()=>{prepared=true;return [request];}}});
 vm.runInContext(fs.readFileSync(path.join(__dirname,"../extension/bridge.js"),"utf8")+"\nglobalThis.propose=proposal;",ctx);
 assert.equal((await ctx.propose()).ok,false);assert.equal(prepared,false);
 assert.equal((await ctx.propose({prepare:true})).request.name,"hello");assert.equal(prepared,true);
});
