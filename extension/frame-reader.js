"use strict";
// A sandboxed Gemini viewer can live in an about:srcdoc frame.
if(window!==window.top){
 const single=value=>{
  if(!value||Object.keys(value).length!==1)return null;
  const r=value.geminova_tool;
  if(!r||typeof r!=="object"||Array.isArray(r)||Object.keys(r).some(k=>!["server","name","arguments"].includes(k))||
     typeof r.server!=="string"||!/^[a-zA-Z0-9_-]{1,64}$/.test(r.server)||
     typeof r.name!=="string"||!r.name||r.name.length>128||!r.arguments||typeof r.arguments!=="object"||Array.isArray(r.arguments))return null;
  return {server:r.server,name:r.name,arguments:r.arguments};
 };
 const validate=value=>{
  if(!value||Object.keys(value).length!==1)return null;
  if(Object.hasOwn(value,"geminova_tool")){const r=single(value);return r?[r]:null;}
  if(!Array.isArray(value.geminova_tools)||!value.geminova_tools.length||value.geminova_tools.length>8)return null;
  const rs=value.geminova_tools.map(r=>single({geminova_tool:r}));
  return rs.every(Boolean)&&new Set(rs.map(r=>JSON.stringify(r))).size===rs.length?rs:null;
 };
 window.addEventListener("message",e=>{
  if(e.source!==window.parent||e.data?.type!=="geminova:viewer-read"||
     typeof e.data.nonce!=="string"||e.data.nonce.length>64)return;
  void geminovaJsonViewer.prepare(document.body,validate,e.data.prepare===true).then(requests=>{
   e.source.postMessage({type:"geminova:viewer-result",nonce:e.data.nonce,requests},"*");
  }).catch(()=>{});
 });
}
