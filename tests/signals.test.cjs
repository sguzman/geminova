"use strict";
const {readFileSync}=require("node:fs");
const vm=require("node:vm");
const assert=require("node:assert/strict");
const {test}=require("node:test");
const path=require("node:path");
const context=vm.createContext({});
vm.runInContext(readFileSync(path.join(__dirname,"../extension/signals.js"),"utf8")+"\n"+readFileSync(path.join(__dirname,"../extension/fallback.js"),"utf8")+"\nglobalThis.api={selectors,snapshot,classify};",context);
const {selectors,snapshot}=context.api;
test("a final marker is positive completion evidence unless generation is active",()=>{
 const e={supported:true,composer:true,latest:"assistant",finalMarker:true};
 assert.equal(context.api.classify(e).state,"completed");
 assert.equal(context.api.classify({...e,stop:true}).state,"generating");
 assert.equal(context.api.classify({...e,finalMarker:false}).state,"unknown");
});
function makeFixture(options={}) {
  const nodes=[];
  const doc={defaultView:{getComputedStyle:n=>({visibility:n.hidden?"hidden":"visible"})}};
  function node(kind,opts={}) {
    const n={kind,hidden:!!opts.hidden,isConnected:true,ownerDocument:doc,parentElement:opts.parent||null,children:[],disabled:!!opts.disabled,innerText:opts.text||"",
      getClientRects(){return this.hidden?[]:[{}]},
      closest(s){if(s.includes("[hidden]"))return this.hidden?this:null;return this.matches(s)?this:this.parentElement?.closest(s)||null;},
      matches(s){return s===selectors[this.kind]||s===selectors.assistant+","+selectors.user&&["assistant","user"].includes(this.kind);},
      getAttribute(k){return opts.attrs?.[k]??(kind==="composer"?(k==="contenteditable"?"true":k==="role"?"textbox":null):null)},
      querySelectorAll(s){return this.children.filter(c=>c.matches(s))}
    };
    if(opts.parent)opts.parent.children.push(n);
    nodes.push(n);return n;
  }
  doc.querySelectorAll=s=>nodes.filter(n=>n.matches(s));
  if(!options.noComposer)node("composer",{text:options.draft||""});
  if(!options.noSend)node("send",{disabled:!options.draft});
  if(options.doubleSend)node("send");
  if(options.user)node("user",{text:"Prompt"});
  if(options.assistant){
    const r=node("assistant",{text:options.emptyResponse?"":"Answer",attrs:options.busy?{"aria-busy":"true"}:{}});
    if(options.feedback)node("feedback",{parent:r,hidden:options.hiddenFeedback});
  }
  if(options.lastUser)node("user",{text:"New prompt"});
  if(options.stop)node("stop",{hidden:options.hiddenStop});
  if(options.alert)node("alert");
  if(options.login)node("signIn");
  return {doc,loc:{origin:"https://gemini.google.com",pathname:options.path||"/app/abc"}};
}
const cases=[
  [
    "empty conversation",
    {},
    "idle"
  ],
  [
    "ready completed response",
    {
      "user": true,
      "assistant": true,
      "feedback": true
    },
    "completed"
  ],
  [
    "completion with disabled empty send",
    {
      "assistant": true,
      "feedback": true
    },
    "completed"
  ],
  [
    "missing positive feedback",
    {
      "assistant": true
    },
    "unknown"
  ],
  [
    "hidden feedback",
    {
      "assistant": true,
      "feedback": true,
      "hiddenFeedback": true
    },
    "unknown"
  ],
  [
    "empty assistant",
    {
      "assistant": true,
      "emptyResponse": true,
      "feedback": true
    },
    "unknown"
  ],
  [
    "new user turn supersedes older reply",
    {
      "assistant": true,
      "feedback": true,
      "lastUser": true
    },
    "unknown"
  ],
  [
    "stop beats old completed response",
    {
      "assistant": true,
      "feedback": true,
      "stop": true
    },
    "generating"
  ],
  [
    "hidden stop ignored",
    {
      "assistant": true,
      "feedback": true,
      "stop": true,
      "hiddenStop": true
    },
    "completed"
  ],
  [
    "busy beats completion",
    {
      "assistant": true,
      "feedback": true,
      "busy": true
    },
    "generating"
  ],
  [
    "alert beats generation",
    {
      "stop": true,
      "alert": true
    },
    "blocked"
  ],
  [
    "login",
    {
      "noComposer": true,
      "noSend": true,
      "login": true
    },
    "blocked"
  ],
  [
    "ambiguous send",
    {
      "assistant": true,
      "feedback": true,
      "doubleSend": true
    },
    "unknown"
  ],
  [
    "missing composer",
    {
      "noComposer": true,
      "assistant": true,
      "feedback": true
    },
    "unknown"
  ],
  [
    "completed response before send button appears",
    {
      "noSend": true,
      "assistant": true,
      "feedback": true
    },
    "completed"
  ],
  [
    "unsupported route",
    {
      "path": "/settings"
    },
    "unknown"
  ],
  [
    "pending draft is recorded",
    {
      "assistant": true,
      "feedback": true,
      "draft": "Draft"
    },
    "completed"
  ],
  [
    "bare user turn",
    {
      "user": true
    },
    "unknown"
  ]
];
for(const [name,opts,want] of cases)test(name,()=>{const {doc,loc}=makeFixture(opts);const got=snapshot(doc,loc);assert.equal(got.state,want);if(opts.draft)assert.equal(got.evidence.draft,true);});
test("manifest exposes only Gemini content scripts and packaged paths",()=>{
 const root=path.join(__dirname,"../extension");const m=JSON.parse(readFileSync(path.join(root,"manifest.json"),"utf8"));
 assert.deepEqual(m.content_scripts[0].matches,["https://gemini.google.com/*"]);assert.equal(m.manifest_version,3);assert.deepEqual(m.permissions,["storage","alarms","clipboardRead","clipboardWrite","nativeMessaging"]);
 for(const f of [...m.content_scripts[0].js,...m.background.scripts,m.action.default_popup,"popup.js","popup.css"])readFileSync(path.join(root,f));
});

