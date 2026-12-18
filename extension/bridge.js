"use strict";
function toolRequest(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 1) return null;
  const r = value.geminova_tool;
  if (!r || typeof r !== "object" || Array.isArray(r) || Object.keys(r).some(k=>!["server","name","arguments"].includes(k))) return null;
  if (typeof r.server !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(r.server) || typeof r.name !== "string" || !r.name || r.name.length > 128 || !r.arguments || typeof r.arguments !== "object" || Array.isArray(r.arguments)) return null;
  return { server:r.server, name:r.name, arguments:r.arguments };
}
function requestsIn(last) {
  if(!last)return [];
  const blocks=allVisible(last,"pre code").filter(n=>n.innerText.length<=16384);
  const requests=[];
  for(const b of blocks){try{const r=toolRequest(JSON.parse(b.innerText));if(r)requests.push(r);}catch{}}
  return requests;
}
async function proposal() {
  const raw=rawObservation();
  if(!raw.conversation||raw.latest!=="assistant"||raw.state!=="completed")return {ok:false,reason:"No completed response"};
  // Use the same latest-response selection as the signal adapter, including
  // Gemini layouts where the assistant turn is found through the fallback.
  const {last}=conversationStructure(document);
  const requests=requestsIn(last);
  if(requests.length!==1)return {ok:false,reason:"Expected one tool request in the latest response"};
  return {ok:true,request:requests[0],identity:await hash(JSON.stringify([raw.conversation,raw.count,raw.text]))};
}
async function stageResult(m) {
  if(typeof m.text!=="string"||m.text.length>32768||typeof m.identity!=="string")return {ok:false};
  const raw=rawObservation();
  if(!raw.conversation||raw.latest!=="assistant"||raw.state!=="completed"||raw.draft!==false||raw.attachment)return {ok:false};
  if(await hash(JSON.stringify([raw.conversation,raw.count,raw.text]))!==m.identity)return {ok:false};
  const now=rawObservation();
  if(!unchanged(raw,now))return {ok:false};
  const editor=resolveComposer(document);
  if(!editor)return {ok:false};
  editor.focus();
  internalEdit=true;
  try{return {ok:document.execCommand("insertText",false,m.text)};}finally{internalEdit=false;}
}
if(typeof module!=="undefined")module.exports={toolRequest};
