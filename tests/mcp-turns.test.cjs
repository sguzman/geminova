"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {createMcpTurnTracker,mcpProposalIdentity}=require("../extension/bridge.js");
const {newResponseRating}=require("../extension/fallback.js");
function setup(){
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 let serial=0;const make=()=>createMcpTurnTracker(storage,()=> "turn-"+(++serial));
 const raw={conversation:"/app/a",count:2,text:"[[QA_REQUIRED]]",responseId:"",state:"completed",latest:"assistant"};
 return {make,raw};
}
test("identical requests on separate observed turns receive distinct identities",()=>{
 const {make,raw}=setup(),t=make(),first={},second={},requests=[{server:"local",name:"hello",arguments:{}}];
 const a=t.observe(raw,first);assert.equal(a,"turn-1");
 t.begin();t.observe(raw,first);assert.equal(t.waiting(),true);
 assert.equal(t.observe({...raw,state:"generating",latest:"user"},null),null);
 const b=t.observe(raw,second);assert.equal(b,"turn-2");assert.equal(t.waiting(),false);
 assert.notEqual(mcpProposalIdentity({...raw,mcpTurn:a},requests),mcpProposalIdentity({...raw,mcpTurn:b},requests));
 const reloaded=make();assert.equal(reloaded.observe(raw,{}),b);
});
test("view changes and fluctuating rendered counts keep the same proposal identity",()=>{
 const {make,raw}=setup(),t=make(),node={};
 const first=t.observe(raw,node),changed=t.observe({...raw,text:"code view",count:1},node);
 assert.equal(first,changed);
 assert.equal(mcpProposalIdentity({...raw,mcpTurn:first},[]),
  mcpProposalIdentity({...raw,text:"code view",count:1,mcpTurn:changed},[]));
});
test("a pending send does not replay the old response before new evidence",()=>{
 const {make,raw}=setup(),t=make(),node={};
 t.observe(raw,node);t.begin();t.observe(raw,node);t.observe(raw,node);
 assert.equal(t.waiting(),true);assert.equal(t.observe(raw,node),"turn-1");
 t.observe({...raw,state:"generating"},node);t.observe(raw,node);
 assert.equal(t.waiting(),true);
});
test("a new rating belonging to a reused response node identifies a fresh turn",()=>{
 const {make,raw}=setup(),t=make(),old={},fresh={},node={contains:r=>r===fresh};
 t.observe(raw,node);t.begin(old);
 assert.equal(t.observe(raw,node,fresh),"turn-2");assert.equal(t.waiting(),false);
});
test("navigation restores only the matching conversation token",()=>{
 const {make,raw}=setup(),t=make(),a={},b={};t.observe(raw,a);t.begin();t.observe(raw,b);
 assert.equal(t.observe({...raw,conversation:"/app/b"},{}),"turn-3");
 assert.equal(make().observe({...raw,text:"different"},{}),"turn-2");
});
test("new rating evidence requires a later or replacement control",()=>{
 const a={isConnected:true,compareDocumentPosition:()=>4},b={};
 assert.equal(newResponseRating(a,a),false);assert.equal(newResponseRating(a,b),true);
 assert.equal(newResponseRating({...a,compareDocumentPosition:()=>2},b),false);
 assert.equal(newResponseRating({...a,isConnected:false},b),true);
});
test("a reused response node rotates only after observed activity and changed content",()=>{
 const {make,raw}=setup(),t=make(),node={};
 const first=t.observe(raw,node);t.begin();
 assert.equal(t.observe({...raw,text:"different viewer"},node),first);
 t.observe({...raw,state:"generating"},node);
 assert.notEqual(t.observe({...raw,text:"new answer"},node),first);
});
