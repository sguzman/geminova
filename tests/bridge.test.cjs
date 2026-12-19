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
test("code editor content and nested pre/code are recognized once",()=>{
 const code={innerText:'{"geminova_tool":{"server":"local","name":"hello","arguments":{}}}'};
 const pre={innerText:code.innerText,contains:n=>n===code};
 const editor={textContent:'{"geminova_tool":{"server":"local","name":"local_time","arguments":{}}}'};
 const ctx=vm.createContext({allVisible:()=>[pre,code,editor]});
 vm.runInContext(fs.readFileSync(path.join(__dirname,"../extension/bridge.js"),"utf8")+"\nglobalThis.read=requestsIn;",ctx);
 assert.deepEqual(Array.from(ctx.read({}),r=>r.name),["hello","local_time"]);
});
test("explicit review can open the JSON Code tab",async()=>{
 const parent={},last={},tab=(label)=>({innerText:label,parentElement:parent,getAttribute:()=>null});
 const code=tab("Code"),tree=tab("Tree");let opened=false;code.click=()=>{opened=true;};
 const ctx=vm.createContext({document:{},setTimeout:f=>f(),
  rawObservation:()=>({conversation:"/app/a",count:2,latest:"assistant",state:"completed",text:"reply"}),
  conversationStructure:()=>({last}),hash:async()=>"digest",
  allVisible:(root,selector)=>{
   if(root===last&&selector.includes("role="))return [code,tree];
   if(root===parent)return [code,tree];
   if(root===last&&opened)return [{innerText:'{"geminova_tool":{"server":"local","name":"hello","arguments":{}}}'}];
   return [];
  }});
 vm.runInContext(fs.readFileSync(path.join(__dirname,"../extension/bridge.js"),"utf8")+"\nglobalThis.propose=proposal;",ctx);
 assert.equal((await ctx.propose()).ok,false);assert.equal(opened,false);
 assert.equal((await ctx.propose({prepare:true})).request.name,"hello");assert.equal(opened,true);
});
test("pasted proposals are bound to the response and share its identity",async()=>{
 let raw={conversation:"/app/a",count:2,latest:"assistant",state:"completed",text:"response",responseId:"r1"};
 const ctx=vm.createContext({document:{},rawObservation:()=>raw,hash:async s=>s,
  conversationStructure:()=>({last:{}}),allVisible:()=>[]});
 vm.runInContext(fs.readFileSync(path.join(__dirname,"../extension/bridge.js"),"utf8")+"\nglobalThis.propose=proposal;",ctx);
 const json='{"geminova_tool":{"server":"local","name":"hello","arguments":{}}}';
 assert.equal((await ctx.propose({pastedText:"invalid"})).ok,false);
 const p=await ctx.propose({pastedText:json});
 assert.equal(p.request.name,"hello");assert.equal((await ctx.propose()).identity,p.identity);
 raw={...raw,text:"another response",responseId:"r2"};
 assert.equal((await ctx.propose()).ok,false);
});
