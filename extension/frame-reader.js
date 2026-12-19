"use strict";
// A sandboxed Gemini viewer can live in an about:srcdoc frame.
if(window!==window.top){
 const validate=value=>{
  if(!value||Object.keys(value).length!==1)return null;
  const r=value.geminova_tool;
  if(!r||typeof r!=="object"||Array.isArray(r)||Object.keys(r).some(k=>!["server","name","arguments"].includes(k))||
     typeof r.server!=="string"||!/^[a-zA-Z0-9_-]{1,64}$/.test(r.server)||
     typeof r.name!=="string"||!r.name||r.name.length>128||!r.arguments||typeof r.arguments!=="object"||Array.isArray(r.arguments))return null;
  return {server:r.server,name:r.name,arguments:r.arguments};
 };
 window.addEventListener("message",e=>{
  if(e.source!==window.parent||e.data?.type!=="geminova:viewer-read"||
     typeof e.data.nonce!=="string"||e.data.nonce.length>64)return;
  void geminovaJsonViewer.prepare(document.body,validate,e.data.prepare===true).then(requests=>{
   e.source.postMessage({type:"geminova:viewer-result",nonce:e.data.nonce,requests},"*");
  }).catch(()=>{});
 });
}
