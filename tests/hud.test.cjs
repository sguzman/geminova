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
test("trusted approval is handled in capture and reports progress beside the button",async()=>{
 const listeners={},elements=new Map();
 function element(id){return {id,disabled:false,hidden:false,style:{setProperty(){}},handlers:{},
  addEventListener(type,fn){this.handlers[type]=fn;},contains(n){return n===this;},setAttribute(){}};}
 const root={getElementById(id){if(!elements.has(id))elements.set(id,element(id));return elements.get(id);},
  querySelector(){return element("handle");},elementFromPoint(){return root.getElementById("run");}};
 const host={style:{setProperty(){}},setAttribute(){},attachShadow(){return root;}};
 const document={createElement:()=>host,documentElement:{append(){}}};
 const window={addEventListener(type,fn){listeners[type]=fn;}};
 const browser={runtime:{getManifest:()=>({version:"test"})},storage:{local:{get:async()=>({})}}};
 const hudCtx=vm.createContext({document,window,browser,Promise});
 vm.runInContext(fs.readFileSync(path.join(__dirname,"../extension/hud.js"),"utf8")+"\nglobalThis.mount=mountHud;",hudCtx);
 const selected={ok:true,identity:"a".repeat(64),requests:[{server:"local",name:"hello",arguments:{}}]};
 let runs=0;const hud=hudCtx.mount({batchCache:async()=>null,runBatch:async r=>{assert.equal(r,selected);runs++;return {ok:true};}});
 hud.suggest(selected);await new Promise(r=>setImmediate(r));
 const event={type:"click",isTrusted:true,detail:1,clientX:1,clientY:1,composedPath:()=>[host],stopPropagation(){this.stopped=true;}};
 listeners.click(event);await new Promise(r=>setImmediate(r));
 assert.equal(event.stopped,true);assert.equal(runs,1);
 assert.match(root.getElementById("runStatus").textContent,/acknowledged/);
 listeners.click({...event,isTrusted:false});assert.equal(runs,1);
});
