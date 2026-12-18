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
test("proposal rejects multiple calls",async()=>{
 const last={},block={innerText:'{"geminova_tool":{"server":"local","name":"hello","arguments":{}}}'};
 const ctx=vm.createContext({document:{},conversationStructure:()=>({last}),
  rawObservation:()=>({conversation:"/app/test",latest:"assistant",state:"completed"}),
  allVisible:()=>[block,block]});
 vm.runInContext(fs.readFileSync(path.join(__dirname,"../extension/bridge.js"),"utf8")+"\nglobalThis.propose=proposal;",ctx);
 assert.equal((await ctx.propose()).ok,false);
});
