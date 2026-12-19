"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {createMcpArmGate}=require("../extension/bridge.js");
const raw=(turn="one",text="old proposal",extra={})=>({conversation:"/app/a",mcpTurn:turn,text,state:"completed",latest:"assistant",...extra});
test("arming never permits an existing proposal or a restored draft",()=>{
 const g=createMcpArmGate();g.arm(raw());g.observe(raw());assert.equal(g.allows(raw()),false);
 g.observe(raw("one","changed rendering"));assert.equal(g.allows(raw()),false);
});
test("only a new post-arm submission and response opens the gate",()=>{
 const g=createMcpArmGate();g.arm(raw());g.begin(raw());
 g.observe(raw("two","old proposal"));assert.equal(g.allows(raw("two")),false);
 g.observe(raw(null,"",{state:"generating",latest:"user"}));
 g.observe(raw("two","old proposal"));assert.equal(g.allows(raw("two")),true);
 g.begin(raw("two"));assert.equal(g.allows(raw("two")),false);
 g.observe(raw("three","new response"));assert.equal(g.allows(raw("three","new response")),true);
});
test("arming mid-generation ignores its completion",()=>{
 const g=createMcpArmGate();g.arm(raw(null,"",{state:"generating",latest:"user"}));
 g.observe(raw("two","existing request"));assert.equal(g.allows(raw("two")),false);
 g.begin(raw("two","existing request"));g.observe(raw("three","fresh request"));
 assert.equal(g.allows(raw("three","fresh request")),true);
});
test("disarm, rearm and navigation cannot authorize a previously seen request",()=>{
 const g=createMcpArmGate();g.arm(raw());g.begin(raw());g.observe(raw("two","new"));
 assert.equal(g.allows(raw("two","new")),true);g.disarm();
 assert.equal(g.allows(raw("two","new")),false);g.arm(raw("two","new"));
 g.observe(raw("two","new"));assert.equal(g.allows(raw("two","new")),false);
 assert.equal(g.allows(raw("two","new",{conversation:"/app/b"})),false);
});
test("a fresh chat after arming can open the gate",()=>{
 const g=createMcpArmGate();g.arm({state:"idle",latest:"none"});g.begin({});
 g.observe(raw("first","new request",{conversation:"/app/new"}));
 assert.equal(g.allows(raw("first","new request",{conversation:"/app/new"})),true);
});
