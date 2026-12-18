"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname,"../extension/signals.js"),"utf8")+"\nglobalThis.check=standaloneRenderedMarker;globalThis.resolve=resolveComposer;globalThis.text=composerText;",ctx);
test("rendered soft breaks allow a final standalone marker",()=>{
 assert.equal(ctx.check("step 1\n[[CONTINUE]]","step 1\n[[CONTINUE]]"),true);
 assert.equal(ctx.check("step 1\n[[CONTINUE]]","[[CONTINUE]]"),true);
});
test("inline and non-final markers remain ineligible",()=>{
 assert.equal(ctx.check("step 1 [[CONTINUE]]","step 1 [[CONTINUE]]"),false);
 assert.equal(ctx.check("[[CONTINUE]]\nmore","[[CONTINUE]]"),false);
});
test("rich editor wins and equal candidates remain ambiguous",()=>{
 const doc={defaultView:{getComputedStyle:()=>({visibility:"visible"})},querySelectorAll:()=>nodes};
 function node(rich=false,tag="DIV"){
  return {tagName:tag,ownerDocument:doc,getClientRects:()=>[{}],parentElement:null,
   getAttribute:k=>k==="role"?"textbox":k==="contenteditable"&&tag!=="TEXTAREA"?"true":null,
   closest:s=>s==="rich-textarea"&&rich?{}:null};
 }
 const generic=node(),editor=node(true);let nodes=[generic,editor];
 assert.equal(ctx.resolve(doc),editor);
 nodes=[editor,node(true)];assert.equal(ctx.resolve(doc),null);
 const textarea={tagName:"TEXTAREA",value:"draft"};assert.equal(ctx.text(textarea),"draft");
});
