"use strict";
function toolRequest(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 1) return null;
  const r = value.geminova_tool;
  if (!r || typeof r !== "object" || Array.isArray(r) || Object.keys(r).some(k=>!["server","name","arguments"].includes(k))) return null;
  if (typeof r.server !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(r.server) || typeof r.name !== "string" || !r.name || r.name.length > 128 || !r.arguments || typeof r.arguments !== "object" || Array.isArray(r.arguments)) return null;
  return { server:r.server, name:r.name, arguments:r.arguments };
}
const MAX_TOOL_BATCH=8;
function toolEnvelope(value){
 if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).length!==1)return null;
 if(Object.hasOwn(value,"geminova_tool")){const r=toolRequest(value);return r?[r]:null;}
 if(!Array.isArray(value.geminova_tools)||!value.geminova_tools.length||value.geminova_tools.length>MAX_TOOL_BATCH)return null;
 const requests=value.geminova_tools.map(r=>toolRequest({geminova_tool:r}));
 return requests.every(Boolean)&&new Set(requests.map(r=>JSON.stringify(r))).size===requests.length?requests:null;
}
function requestsIn(last) {
 if(!last)return [];
 // Gemini can render JSON in a code editor instead of a pre/code pair.
 const nodes=allVisible(last,"pre code, pre, code, .cm-content, .monaco-editor .view-lines");
 const parsed=[];
 for(const n of nodes){
  const candidates=[n.innerText,n.textContent].filter(t=>typeof t==="string"&&t.length<=16384);
  for(const text of candidates){
   try{const requests=toolEnvelope(JSON.parse(text));if(requests){parsed.push({node:n,requests});break;}}catch{}
  }
 }
 // A pre and its code child can contain the same JSON.
 const local=parsed.filter(x=>!parsed.some(y=>x!==y&&x.node.contains?.(y.node))).flatMap(x=>x.requests);
 if(typeof geminovaJsonViewer==="undefined")return local;
 return geminovaJsonViewer.unique([...local,...geminovaJsonViewer.scan(last,toolEnvelope)]);
}
// The frame is selected from the latest assistant turn. Replies are untrusted
// and must still pass the tool envelope, allowlist, and approval checks.
async function readToolRequests(last,prepare=false){
 if(!last)return [];
 let local=requestsIn(last);
 if(typeof geminovaJsonViewer==="undefined")return local;
 if(!local.length&&prepare)local=await geminovaJsonViewer.prepare(last,toolEnvelope,true);
 const frames=geminovaJsonViewer.frames(last);
 if(!frames.length)return local;
 const remote=await Promise.all(frames.map(frame=>new Promise(resolve=>{
  const target=frame.contentWindow;if(!target){resolve([]);return;}
  const nonce=crypto.randomUUID();
  const finish=items=>{clearTimeout(timer);window.removeEventListener("message",receive);resolve(items);};
  const receive=e=>{
   if(e.source!==target||e.data?.type!=="geminova:viewer-result"||e.data.nonce!==nonce)return;
   const items=Array.isArray(e.data.requests)?e.data.requests.slice(0,16):[];
   finish(items.map(r=>toolRequest({geminova_tool:r})).filter(Boolean));
  };
  const timer=setTimeout(()=>finish([]),1200);
  window.addEventListener("message",receive);
  try{target.postMessage({type:"geminova:viewer-read",nonce,prepare},"*");}catch{finish([]);}
 })));
 return geminovaJsonViewer.unique([...local,...remote.flat()]);
}
async function proposal(options={}) {
 let raw=rawObservation();
 if(!raw.conversation||raw.latest!=="assistant"||raw.state!=="completed")return {ok:false,reason:"No completed response"};
 const {last}=conversationStructure(document);
 let requests=await readToolRequests(last,options.prepare===true);
 if(!requests.length&&last?.isConnected===false){
  const current=conversationStructure(document).last;
  if(current&&current!==last)requests=await readToolRequests(current,false);
 }
 // A viewer may have changed or the user may have navigated during a frame read.
 const after=rawObservation();
 if(after.conversation!==raw.conversation||after.count!==raw.count||after.latest!=="assistant"||after.state!=="completed")
  return {ok:false,reason:"Response changed. Review again."};
 raw=after;
 if(!requests.length||requests.length>MAX_TOOL_BATCH)return {ok:false,reason:requests.length?"Too many tool requests (maximum 8).":"No structured tool request detected."};
 return {ok:true,request:requests[0],requests,identity:await hash(JSON.stringify([raw.conversation,raw.count,raw.text,requests]))};
}
if(typeof module!=="undefined")module.exports={toolRequest,toolEnvelope,MAX_TOOL_BATCH};
