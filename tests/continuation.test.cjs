"use strict";
const {readFileSync}=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),{test}=require("node:test"),path=require("node:path");
const ctx=vm.createContext({});
vm.runInContext(readFileSync(path.join(__dirname,"../extension/continuation.js"),"utf8")+"\nglobalThis.api={parseMarker,initialStore,decide,releaseUndispatched,normalizeStore,validSettings,scheduleDelay,markDryRun};",ctx);
function runTests(api,assert){
 const {parseMarker:p,initialStore,decide}=api;let n=0;
 const test=(name,fn)=>{fn();n++;};const eq=(a,b)=>assert(a===b,JSON.stringify({a,b}));
 const o=(over={})=>({conversation:"/app/a",document:"doc1",identity:"a1",count:2,latest:"assistant",state:"completed",marker:p("[[CONTINUE]]"),draft:false,attachment:false,ready:true,manual:0,...over});
 function f(){const s=initialStore();s.defaultWaitMs=0;s.randomMaxMs=0;let time=1000;const go=(v=o(),cmd="tick",tab=1)=>decide(s,tab,v,time,cmd);const arm=()=>go(o(),"arm");const fresh=(marker=p("[[CONTINUE]]"))=>{go(o({state:"generating",identity:null,count:3,latest:"user",marker:null}));return o({identity:"a2",count:4,marker});};return {s,go,arm,fresh,advance:ms=>time+=ms};}
 test("terminal markers",()=>{for(const x of ["ALL_DONE","QA_REQUIRED","INPUT_REQUIRED","BLOCKED","CONTEXT_LIMIT"])eq(p("[["+x+"]]").reason,x);});
 test("metadata",()=>{const m=p("answer\n[[REASONING: HIGH]]\n[[MILESTONE]]\n[[CONTINUE]] \n");eq(m.kind,"continue");eq(m.reasoning,"HIGH");eq(m.milestone,true);});
 test("waits",()=>{for(const [v,n] of [["1s",1],["5m",300],["24h",86400]])eq(p("[[WAITING: "+v+"]]").seconds,n);eq(p("[[WAITING]]",20).seconds,20);});
 test("invalid waits",()=>{for(const v of ["0s","25h","-1s","1d","1.5m","999999999999999999999s"])eq(p("[[WAITING: "+v+"]]").kind,"hold");});
 test("nonstandalone",()=>{for(const x of ["> [[CONTINUE]]","```\n[[CONTINUE]]","`[[CONTINUE]]`","[[CONTINUE]]\nmore","    [[CONTINUE]]","- [[CONTINUE]]","[[CONTINUE]]\n```"])eq(p(x).kind,"hold");});
 test("off and stale",()=>{const a=f();eq(a.go().send,false);a.arm();eq(a.go().reason,"awaiting-fresh-turn");});
 test("one reservation",()=>{const a=f();a.arm();const v=a.fresh();eq(a.go(v).send,false);eq(a.go(v).send,true);eq(a.go(v).send,false);});
 test("ack and next",()=>{const a=f();a.arm();const v=a.fresh();a.go(v);a.go(v);a.go(o({latest:"user",state:"generating",identity:null,count:5,userTextMatch:true}));eq(a.s.journal.a2.status,"acknowledged");const w=o({identity:"a3",count:6});a.go(w);eq(a.go(w).send,true);});
 test("fast ack",()=>{const a=f();a.arm();const v=a.fresh();a.go(v);a.go(v);const w=o({identity:"a3",count:6,previousUserTextMatch:true});a.go(w);eq(a.s.journal.a2.status,"acknowledged");eq(a.go(w).send,true);});
 test("uncertain reset",()=>{const a=f();a.arm();const v=a.fresh();a.go(v);a.go(v);eq(a.go(v).reason,"awaiting-or-uncertain-acknowledgment");a.go(v,"reset");a.go(v,"resume");eq(a.go(v).send,false);});
 test("wait reload",()=>{const a=f();a.arm();const v=a.fresh(p("[[WAITING: 5s]]"));a.go(v);eq(a.go(v).reason,"scheduled-wait");a.advance(4999);const w={...v,document:"doc2"};eq(a.go(w).send,false);a.advance(1);eq(a.go(w).send,true);});
 test("terminal remains armed",()=>{const a=f();a.arm();const v=a.fresh(p("[[ALL_DONE]]"));a.go(v);eq(a.go(v).reason,"ALL_DONE");eq(a.s.armed,true);});
 test("disarm",()=>{const a=f();a.arm();const v=a.fresh(p("[[WAITING: 5s]]"));a.go(v);a.go(v);a.go(v,"disarm");a.advance(10000);eq(a.go(v).send,false);});
 test("navigation",()=>{const a=f();a.arm();const v=a.fresh(p("[[WAITING: 5s]]"));a.go(v);a.go(v);a.go(o({conversation:"/app/b",identity:"b1"}));a.advance(10000);eq(a.go(v).send,false);eq(a.go(v).send,false);});
 test("draft",()=>{const a=f();a.arm();const v=a.fresh(p("[[WAITING: 5s]]"));a.go(v);a.go(v);eq(a.go({...v,draft:true}).send,false);a.advance(10000);eq(a.go(v).send,false);});
 test("attachment",()=>{const a=f();a.arm();const v=a.fresh();a.go(v);eq(a.go({...v,attachment:true}).send,false);});
 test("blocked",()=>{const a=f();a.arm();const v=a.fresh(p("[[WAITING: 5s]]"));a.go(v);a.go(v);eq(a.go({...v,state:"blocked"}).reason,"site-blocked");a.advance(10000);eq(a.go(v).send,false);});
 test("unknown",()=>{const a=f();a.arm();const v=a.fresh();a.go(v);eq(a.go({...v,state:"unknown"}).send,false);});
 test("two tabs",()=>{const a=f();a.arm();const v=a.fresh();a.go(v,"resume",2);a.go(v);eq(a.go(v).send,true);eq(a.go(v,"resume",2).send,false);});
 test("explicit resume",()=>{const a=f();a.arm();a.go(o(),"resume");eq(a.go().send,true);});
 test("cancel",()=>{const a=f();a.arm();const v=a.fresh();a.go(v);a.go(v,"cancel");eq(a.go(v).send,false);});
 test("manual activity",()=>{const a=f();a.arm();const v=a.fresh(p("[[WAITING: 5s]]"));a.go(v);a.go(v);a.advance(10000);eq(a.go({...v,manual:1}).send,false);});
 test("not ready",()=>{const a=f();a.arm();const v=a.fresh();a.go(v);eq(a.go({...v,ready:false}).send,false);});
 test("new chat after arming can continue",()=>{
  const a=f();a.go(o({conversation:null,identity:null,count:0,latest:"none",state:"idle"}),"arm");
  a.s.tabs["1"].startIntentAt=1000;
  const v=o({manual:1});a.go(v);eq(a.go(v).send,true);
 });
 test("opening an old chat does not continue",()=>{
  const a=f();a.go(o({conversation:null,identity:null,count:0,latest:"none",state:"idle"}),"arm");
  const v=o();a.go(v);eq(a.go(v).send,false);
 });
 test("new document does not inherit new chat activity",()=>{
  const a=f();a.go(o({conversation:null,identity:null,count:0,latest:"none",state:"idle"}),"arm");
  const v=o({document:"doc2",manual:1});a.go(v);eq(a.go(v).send,false);
 });
 test("explicit new-chat intent survives navigation",()=>{
  const a=f();a.go(o({conversation:null,identity:null,count:0,latest:"none",state:"idle"}),"arm");
  a.s.tabs["1"].startIntentAt=1000;
  const v=o({document:"doc2"});a.go(v);eq(a.go(v).send,true);
 });
 test("expired new-chat intent cannot resume an old reply",()=>{
  const a=f();a.go(o({conversation:null,identity:null,count:0,latest:"none",state:"idle"}),"arm");
  a.s.tabs["1"].startIntentAt=1000;a.advance(121000);
  const v=o({document:"doc2"});a.go(v);eq(a.go(v).send,false);
 });
 test("fast reply after manual send remains eligible",()=>{
  const a=f();a.arm();
  const v=o({identity:"a2",count:4,manual:2});
  eq(a.go(v).reason,"manual-activity");a.go(v);eq(a.go(v).send,true);
 });
 return n;
}
test("29 deterministic continuation cases",()=>assert.equal(runTests(ctx.api,(ok,msg)=>assert.ok(ok,msg)),29));
test("only the exact unattempted reservation can be released",()=>{
 const s=ctx.api.initialStore();s.tabs["1"]={flight:{identity:"a"},pending:null};
 s.journal.a={status:"reserved"};
 assert.equal(ctx.api.releaseUndispatched(s,1,"b"),false);
 assert.equal(ctx.api.releaseUndispatched(s,2,"a"),false);
 assert.equal(ctx.api.releaseUndispatched(s,1,"a"),true);
 assert.equal(s.journal.a.status,"not-dispatched");
 assert.equal(s.tabs["1"].flight,null);
 assert.equal(ctx.api.releaseUndispatched(s,1,"a"),false);
});
test("acknowledges a stable new reply when Gemini omits the user turn",()=>{
 const s=ctx.api.initialStore();s.armed=true;
 s.tabs["1"]={conversation:"/app/a",document:"doc",manual:0,baseCount:2,
  flight:{identity:"old",count:2,responseDigest:"step1"}};
 s.journal.old={status:"reserved"};
 const o={conversation:"/app/a",document:"doc",manual:0,count:2,latest:"assistant",
  state:"completed",identity:"new",responseDigest:"step2",draft:false,attachment:false,
  marker:{kind:"hold",reason:"ALL_DONE"}};
 assert.equal(ctx.api.decide(s,1,o,1000).reason,"awaiting-or-uncertain-acknowledgment");
 ctx.api.decide(s,1,o,2000);
 assert.equal(s.journal.old.status,"acknowledged");
 assert.equal(s.tabs["1"].flight,null);
});
test("a changed identity alone does not acknowledge the same response",()=>{
 const s=ctx.api.initialStore();s.armed=true;
 s.tabs["1"]={conversation:"/app/a",document:"doc",flight:{identity:"old",count:2,responseDigest:"same"}};
 const o={conversation:"/app/a",document:"doc",count:2,latest:"assistant",state:"completed",
  identity:"changed",responseDigest:"same"};
 assert.equal(ctx.api.decide(s,1,o,1000).reason,"awaiting-or-uncertain-acknowledgment");
 assert.equal(ctx.api.decide(s,1,o,2000).reason,"awaiting-or-uncertain-acknowledgment");
});
test("millisecond settings, migration and bounds",()=>{
 const a=ctx.api,s=a.initialStore();
 assert.equal(s.defaultWaitMs,300);assert.equal(s.randomMaxMs,5000);assert.equal(s.dryRun,false);
 assert.equal(a.normalizeStore({defaultSeconds:300}).defaultWaitMs,300);
 const valid={defaultWaitMs:300,randomMaxMs:5000,dryRun:true,text:"Continue"};
 assert.equal(a.validSettings(valid),true);
 for(const v of [{defaultWaitMs:-1},{randomMaxMs:1.5},{dryRun:1},{text:"a\nb"}])
  assert.equal(a.validSettings({...valid,...v}),false);
});
test("base wait plus one bounded random delay, retained across ticks",()=>{
 const a=ctx.api,s=a.initialStore();s.armed=true;
 assert.equal(a.scheduleDelay({kind:"continue"},s,()=>0),300);
 assert.equal(a.scheduleDelay({kind:"continue"},s,()=>1),5300);
 assert.equal(a.scheduleDelay({kind:"wait",defaultWait:true,seconds:0},s,()=>0.5),2800);
 assert.equal(a.scheduleDelay({kind:"wait",seconds:5},s,()=>0.5),7500);
 const o={conversation:"/app/a",document:"doc",count:2,identity:"a",latest:"assistant",state:"completed",draft:false,attachment:false,ready:true,manual:0,marker:{kind:"continue",seconds:0}};
 a.decide(s,1,o,1000,"arm");
 s.tabs["1"].seenActivity=true;s.tabs["1"].baseline="old";
 a.decide(s,1,o,1000,"tick",()=>0);
 assert.equal(a.decide(s,1,o,1000,"tick",()=>0.5).reason,"scheduled-wait");
 assert.equal(s.tabs["1"].pending.due,3800);
 assert.equal(a.decide(s,1,o,3799,"tick",()=>{throw Error("rerolled")}).send,false);
 assert.equal(a.decide(s,1,o,3800,"tick",()=>{throw Error("rerolled")}).send,true);
});
test("dry-run reservation is marked staged and never reused",()=>{
 const a=ctx.api,s=a.initialStore();s.tabs["1"]={flight:{identity:"a"}};
 s.journal.a={status:"reserved"};
 assert.equal(a.markDryRun(s,2,"a"),false);
 assert.equal(a.markDryRun(s,1,"a"),true);
 assert.equal(s.journal.a.status,"dry-run-staged");
 assert.equal(s.tabs["1"].flight,null);
 assert.equal(a.markDryRun(s,1,"a"),false);
});
