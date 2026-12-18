"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {finalStatusLine,responseAction}=require("../extension/fallback.js");
test("only standalone protocol lines qualify",()=>{
 assert.equal(finalStatusLine("Step 1\n[[CONTINUE]]"),"[[CONTINUE]]");
 for(const x of ["quoted [[CONTINUE]]","> [[CONTINUE]]","[[CONTINUE]]\nmore","[[WAITING: 0s]]"])assert.equal(finalStatusLine(x),null);
});
test("answer actions require recognizable labels or icons",()=>{
 const button=(label,icon)=>({getAttribute:k=>k==="aria-label"?label:null,querySelector:()=>icon?{getAttribute:()=>icon}:null});
 assert.equal(responseAction(button("Good response")),true);
 assert.equal(responseAction(button("", "thumb_up")),true);
 assert.equal(responseAction(button("Edit prompt")),false);
});
