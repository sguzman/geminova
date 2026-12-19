"use strict";
function toolRequest(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 1) return null;
  const r = value.geminova_tool;
  if (!r || typeof r !== "object" || Array.isArray(r) || Object.keys(r).some(k=>!["server","name","arguments"].includes(k))) return null;
  if (typeof r.server !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(r.server) || typeof r.name !== "string" || !r.name || r.name.length > 128 || !r.arguments || typeof r.arguments !== "object" || Array.isArray(r.arguments)) return null;
  return { server:r.server, name:r.name, arguments:r.arguments };
}
// Manual proposals are kept only in the content script for this response.
let pastedProposal=null;
function parsePastedProposal(text){
 if(typeof text!=="string"||text.length>16384)return null;
 let value=text.trim();
 const fence=value.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i);
 if(fence)value=fence[1];
 try{return toolRequest(JSON.parse(value));}catch{return null;}
}
function responseFingerprint(raw){
 return hash(JSON.stringify([raw.conversation,raw.count,raw.text]));
}
function requestsIn(last) {
 if(!last)return [];
 // Gemini can render JSON in a code editor instead of a pre/code pair.
 const nodes=allVisible(last,"pre code, pre, code, .cm-content, .monaco-editor .view-lines");
 const parsed=[];
 for(const n of nodes){
  const candidates=[n.innerText,n.textContent].filter(t=>typeof t==="string"&&t.length<=16384);
  for(const text of candidates){
   try{const request=toolRequest(JSON.parse(text));if(request){parsed.push({node:n,request});break;}}catch{}
  }
 }
 // A pre and its code child can contain the same JSON.
 return parsed.filter(x=>!parsed.some(y=>x!==y&&x.node.contains?.(y.node))).map(x=>x.request);
}
function codeViewTab(last){
 if(!last)return null;
 const tabs=allVisible(last,'[role="tab"], button');
 const label=n=>(n.getAttribute("aria-label")||n.innerText||"").trim().toLowerCase();
 const candidates=tabs.filter(n=>{
  if(label(n)!=="code"||n.getAttribute("aria-selected")==="true")return false;
  let parent=n.parentElement;
  for(let depth=0;parent&&parent!==last&&depth<5;depth++,parent=parent.parentElement){
   if(allVisible(parent,'[role="tab"], button').some(t=>label(t)==="tree"))return true;
  }
  return false;
 });
 return candidates.length===1?candidates[0]:null;
}
async function proposal(options={}) {
 let raw=rawObservation();
 if(!raw.conversation||raw.latest!=="assistant"||raw.state!=="completed")return {ok:false,reason:"No completed response"};
 if(typeof options.pastedText==="string"){
  const request=parsePastedProposal(options.pastedText);
  if(!request)return {ok:false,reason:"Paste one complete geminova_tool JSON object."};
  if(!raw.text&&!raw.responseId)return {ok:false,reason:"Cannot identify the current response."};
  const source=await responseFingerprint(raw);
  const identity=source;
  pastedProposal={source,request,identity,responseId:raw.responseId||""};
  return {ok:true,request,identity};
 }
 if(pastedProposal){
  if(pastedProposal.responseId===(raw.responseId||"")&&pastedProposal.source===await responseFingerprint(raw))
   return {ok:true,request:pastedProposal.request,identity:pastedProposal.identity};
  pastedProposal=null;
 }
 let {last}=conversationStructure(document);
 let requests=requestsIn(last);
 if(!requests.length&&options.prepare===true){
  // Only an explicit Review click may switch the JSON viewer.
  const tab=codeViewTab(last);
  if(tab){
   const conversation=raw.conversation,count=raw.count;
   tab.click();
   for(let i=0;i<20;i++){
    await new Promise(r=>setTimeout(r,100));
    raw=rawObservation();
    if(raw.conversation!==conversation||raw.count!==count||raw.latest!=="assistant"||raw.state!=="completed")
     return {ok:false,reason:"Response changed. Review again."};
    last=conversationStructure(document).last;requests=requestsIn(last);
    if(requests.length)break;
   }
  }
 }
 if(requests.length!==1)return {ok:false,reason:requests.length?"Multiple tool requests found":"No tool request found. Select Code in Gemini's JSON viewer, then review again."};
 return {ok:true,request:requests[0],identity:await responseFingerprint(raw)};
}
async function stageResult(m) {
  if(typeof m.text!=="string"||m.text.length>32768||typeof m.identity!=="string")return {ok:false};
  const raw=rawObservation();
  if(!raw.conversation||raw.latest!=="assistant"||raw.state!=="completed"||raw.draft!==false||raw.attachment)return {ok:false};
  const current=await proposal();
  if(!current.ok||current.identity!==m.identity)return {ok:false};
  const now=rawObservation();
  if(!unchanged(raw,now))return {ok:false};
  const editor=resolveComposer(document);
  if(!editor)return {ok:false};
  editor.focus();
  internalEdit=true;
  try{return {ok:document.execCommand("insertText",false,m.text)};}finally{internalEdit=false;}
}
if(typeof module!=="undefined")module.exports={toolRequest};
