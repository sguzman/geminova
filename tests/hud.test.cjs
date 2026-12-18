"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname,"../extension/signals.js"),"utf8")+"\nglobalThis.check=standaloneRenderedMarker;",ctx);
test("rendered soft breaks allow a final standalone marker",()=>{
 assert.equal(ctx.check("step 1\n[[CONTINUE]]","step 1\n[[CONTINUE]]"),true);
 assert.equal(ctx.check("step 1\n[[CONTINUE]]","[[CONTINUE]]"),true);
});
test("inline and non-final markers remain ineligible",()=>{
 assert.equal(ctx.check("step 1 [[CONTINUE]]","step 1 [[CONTINUE]]"),false);
 assert.equal(ctx.check("[[CONTINUE]]\nmore","[[CONTINUE]]"),false);
});
