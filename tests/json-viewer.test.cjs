"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const viewer=require("../extension/json-viewer.js"),{toolRequest}=require("../extension/bridge.js");
test("reads the Gemini tree layout with collapsed empty arguments",()=>{
 const text=' { geminova_tool : { server : "local" name : "hello" arguments : { … } 0 keys } 3 keys } ';
 const [r]=viewer.parseTree(text,toolRequest);
 assert.equal(r.server,"local");assert.equal(r.name,"hello");assert.equal(JSON.stringify(r.arguments),"{}");
});
test("reads expanded arguments and rejects truncated nonempty objects",()=>{
 const text='{ "geminova_tool": { server: "local" name: "local_time" arguments: { timeZone: "America/Mexico_City" } 1 key } 3 keys }';
 assert.equal(viewer.parseTree(text,toolRequest)[0].arguments.timeZone,"America/Mexico_City");
 assert.equal(viewer.parseTree('geminova_tool: { server: "local" name: "local_time" arguments: { … } 1 key }',toolRequest).length,0);
});
test("reads regular JSON, escaped values and multiple distinct requests",()=>{
 const a='{"geminova_tool":{"server":"local","name":"hello","arguments":{}}}';
 const b='{"geminova_tool":{"server":"local","name":"local_time","arguments":{"timeZone":"America/Mexico_City"}}}';
 assert.deepEqual(viewer.parseTree(a+" "+b,toolRequest).map(r=>r.name),["hello","local_time"]);
 assert.equal(viewer.parseTree('geminova_tool: { server: "local" name: "hello" arguments: { bad: "a\\\"b" } }',toolRequest)[0].arguments.bad,'a"b');
});
test("walks closed shadow roots and finds tree text split across nodes",()=>{
 const text=value=>({nodeType:3,nodeValue:value,childNodes:[]});
 const el=(children=[],shadow=null)=>({nodeType:1,childNodes:children,openOrClosedShadowRoot:shadow,matches:()=>false});
 const shadow={nodeType:11,childNodes:[el([text('geminova_tool : { ')]),el([text('server : "local" ')]),
  el([text('name : "hello" ')]),el([text('arguments : { … } 0 keys }')])]};
 const root=el([el([],shadow)]);
 assert.equal(viewer.scan(root,toolRequest)[0].name,"hello");
});
test("switches a truncated tree to code and reads the rendered request",async()=>{
 let code=false;
 const text=value=>({nodeType:3,nodeValue:value,childNodes:[]});
 const button=(label,selected)=>({nodeType:1,childNodes:[text(label)],textContent:label,
  matches:s=>s.includes("button"),getAttribute:k=>k==="aria-selected"?String(selected):null});
 const tree=button("Tree",true),tab=button("Code",false);tab.click=()=>{code=true;};
 const body={nodeType:1,matches:()=>false,get childNodes(){
  return [tree,tab,text(code?'{"geminova_tool":{"server":"local","name":"local_time","arguments":{}}}':
   'geminova_tool : { server : "local" name : "local_time" arguments : { … } 1 key }')];
 }};
 // The tree is incomplete, so the code view supplies the full arguments.
 const result=await viewer.prepare(body,toolRequest,true);
 assert.equal(code,true);assert.equal(result[0].name,"local_time");
});
test("reads a batch envelope in code and tree views",()=>{
 const {toolEnvelope}=require("../extension/bridge.js");
 const value={geminova_tools:[{server:"local",name:"hello",arguments:{}},{server:"local",name:"local_time",arguments:{}}]};
 assert.deepEqual(viewer.parseTree(JSON.stringify(value),toolEnvelope).map(r=>r.name),["hello","local_time"]);
 assert.equal(toolEnvelope({geminova_tools:[]}),null);
 assert.equal(toolEnvelope({geminova_tools:[value.geminova_tools[0],{}]}),null);
 assert.equal(toolEnvelope({geminova_tools:Array(9).fill(value.geminova_tools[0])}),null);
 assert.equal(toolEnvelope({geminova_tools:[value.geminova_tools[0],value.geminova_tools[0]]}),null);
});
