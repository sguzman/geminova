"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {sendMeaning,excludedButton,chooseSendControl,dispatchGuard}=require("../extension/send.js");
function button(label,options={}){
 const attrs={"aria-label":label,...options.attrs};
 return {disabled:!!options.disabled,innerHTML:options.html||"",textContent:"",
  getAttribute:k=>attrs[k]||null,querySelector:()=>null};
}
test("recognizes send arrows and excludes unrelated controls",()=>{
 assert.equal(sendMeaning("arrow_upward"),true);
 assert.equal(sendMeaning("send message"),true);
 assert.equal(excludedButton("voice microphone"),true);
});
test("selects the newly enabled send control",()=>{
 const send=button("Send"),mic=button("Voice input");
 assert.equal(chooseSendControl([mic,send],new Map()),send);
});
test("unlabeled changed icon requires a unique right-side candidate",()=>{
 const arrow=button("",{html:"<svg>arrow</svg>"}),other=button("",{html:"<svg>other</svg>"});
 assert.equal(chooseSendControl([arrow,other],new Map()),null);
 assert.equal(chooseSendControl([arrow,other],new Map(),new Set([arrow])),arrow);
 assert.equal(chooseSendControl([other],new Map(),new Set()),null);
});
test("disabled and ambiguous send controls are held",()=>{
 const a=button("Send"),b=button("Send message"),c=button("Send",{disabled:true});
 assert.equal(chooseSendControl([a,b],new Map()),null);
 assert.equal(chooseSendControl([c],new Map()),null);
});
test("dispatch checks response and draft rather than editor node identity",()=>{
 const expected={conversation:"/app/a",count:2,text:"[[CONTINUE]]",textToSend:"Continue"};
 const current={conversation:"/app/a",count:2,text:"[[CONTINUE]]",latest:"assistant"};
 assert.equal(dispatchGuard(current,expected,2,2,"Continue"),null);
 assert.equal(dispatchGuard(current,expected,3,2,"Continue"),"user-interaction");
 assert.equal(dispatchGuard(current,expected,2,2,"edited"),"draft-changed");
 assert.equal(dispatchGuard({...current,conversation:"/app/b"},expected,2,2,"Continue"),"conversation-changed");
 assert.equal(dispatchGuard({...current,text:"new"},expected,2,2,"Continue"),"response-changed");
});
test("explicit send control is found even outside the editor rectangle",()=>{
 const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
 const main={matches:()=>false,parentElement:null},editor={matches:()=>false,parentElement:main};
 const send={...button("Send message"),matches:()=>false,parentElement:main,closest:()=>null};
 const ctx=vm.createContext({document:{},selectors:{send:"send",assistant:"assistant",user:"user"},
  allVisible:(_,selector)=>selector==="send"?[send]:[]});
 vm.runInContext(fs.readFileSync(path.join(__dirname,"../extension/send.js"),"utf8")+"\nglobalThis.resolve=resolveSendControl;",ctx);
 assert.equal(ctx.resolve(editor,new Map()),send);
});
