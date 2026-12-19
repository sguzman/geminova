"use strict";
const $=id=>document.getElementById(id);let tabId=null,view=null,last=null,busy=false,initialized=false,attachingPopup=false;
async function active(){const [t]=await browser.tabs.query({active:true,currentWindow:true});if(!Number.isInteger(t?.id))throw Error("No active tab");return t.id;}
async function refresh(){if(busy)return;busy=true;try{
 tabId=await active();view=await browser.runtime.sendMessage({type:"geminova:view",tabId});
 try{last=await browser.tabs.sendMessage(tabId,{type:"geminova:snapshot"});}catch{last={state:"unknown",reason:"Open or refresh Gemini"};}
 $("state").textContent=last.state;$("reason").textContent=last.reason;$("armed").textContent=view.armed?"Armed":"Disarmed";$("toggle").textContent=view.armed?"Disarm":"Arm";$("decision").textContent=view.reason;
 $("countdown").textContent=view.due?"Retry in "+Math.max(0,Math.ceil(view.due-Date.now()))+"ms":"";
 $("metadata").textContent=[view.marker?.reasoning?"Reasoning: "+view.marker.reasoning:"",view.marker?.milestone?"Milestone":""].filter(Boolean).join(" · ");
 if(!attachingPopup){$("attach").disabled=!!last.attaching; $("attachmentStatus").textContent=last.attaching?"Attaching…":last.attachment?(last.attachment.ok?"Attached: ":"Attachment: ")+last.attachment.reason:"";}
 $("reset").hidden=!view.uncertain;$("resume").disabled=!view.armed||last.state!=="completed"||view.uncertain;$("cancel").disabled=!view.armed;
 if(!initialized){$("waitMs").value=view.defaultWaitMs;$("randomMs").value=view.randomMaxMs;$("dryRun").checked=view.dryRun;$("text").value=view.continuationText;initialized=true;}
 }catch{$("notice").textContent="Unable to read extension state.";}finally{busy=false;}}
async function command(c){try{const id=await active();const result=c==="disarm"?await browser.runtime.sendMessage({type:"geminova:global-disarm",tabId:id}):await browser.tabs.sendMessage(id,{type:"geminova:command",command:c});$("notice").textContent=result?.busy?"Busy; try again.":"";}catch{$("notice").textContent="Open or refresh Gemini first.";}await refresh();}
 $("toggle").onclick=()=>void command(view?.armed?"disarm":"arm");$("resume").onclick=()=>void command("resume");$("cancel").onclick=()=>void command("cancel");$("reset").onclick=()=>void command("reset");
 $("save").onclick=async()=>{try{await browser.runtime.sendMessage({type:"geminova:settings",tabId,defaultWaitMs:Number($("waitMs").value),randomMaxMs:Number($("randomMs").value),dryRun:$("dryRun").checked,text:$("text").value});$("notice").textContent="Saved.";}catch{$("notice").textContent="Invalid settings or storage unavailable.";}await refresh();};
 $("diagnostics").onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify({state:last?.state,reason:last?.reason,armed:view?.armed,decision:view?.reason,waiting:!!view?.due,uncertain:view?.uncertain},null,2));$("notice").textContent="Redacted diagnostics copied.";}catch{$("notice").textContent="Clipboard unavailable.";}};
 $("attach").onclick=async()=>{if(attachingPopup)return;attachingPopup=true;$("attach").disabled=true;$("attachmentStatus").textContent="Attaching…";try{const id=await active();const r=await browser.tabs.sendMessage(id,{type:"geminova:force-attach"});$("attachmentStatus").textContent=(r.ok?"Attached: ":"Attachment: ")+r.reason; }catch{$("attachmentStatus").textContent="Open or refresh Gemini first.";}finally{attachingPopup=false;$("attach").disabled=false;}};
 void refresh();setInterval(()=>void refresh(),1000);


let reviewed=null, toolBusy=false;
function toolNotice(message){$("toolStatus").textContent=message;}
function clearReview(){reviewed=null;$("runTool").disabled=true;}
function toolPreview(value){$("toolPreview").textContent=JSON.stringify(value,null,2);}
$("server").oninput=clearReview;
$("listTools").onclick=async()=>{
 if(toolBusy)return;clearReview();toolBusy=true;
 try{
  const r=await browser.runtime.sendMessage({type:"geminova:mcp",operation:"list",server:$("server").value.trim()});
  toolPreview(r.ok?r.result:{error:r.error});toolNotice(r.ok?"Allowed tools listed.":"Unable to list tools.");
 }catch{toolNotice("Local bridge unavailable.");}finally{toolBusy=false;}
};
$("reviewTool").onclick=async()=>{
 if(toolBusy)return;clearReview();toolBusy=true;
 try{
  const id=await active(),r=await browser.tabs.sendMessage(id,{type:"geminova:proposal",prepare:true});
  if(!r?.ok){toolNotice(r?.reason||"No proposal.");return;}
  toolPreview(r.request);reviewed={id,...r};$("runTool").disabled=false;toolNotice("Review the server, tool and arguments before approving.");
 }catch{toolNotice("Open or refresh Gemini first.");}finally{toolBusy=false;}
};
$("runTool").onclick=async()=>{
 if(toolBusy||!reviewed)return;
 const selected=reviewed;clearReview();toolBusy=true;$("toolResult").hidden=true;
 try{
  const id=await active(),fresh=await browser.tabs.sendMessage(id,{type:"geminova:proposal"});
  if(id!==selected.id||!fresh?.ok||fresh.identity!==selected.identity||JSON.stringify(fresh.request)!==JSON.stringify(selected.request)){toolNotice("Proposal changed. Review again.");return;}
  toolNotice("Running approved tool… Keep this popup open.");
  const r=await browser.runtime.sendMessage({type:"geminova:mcp",operation:"call",...selected.request,identity:selected.identity,tabId:id});
  const result=JSON.stringify(r.ok?r.result:{error:r.error},null,2);
  $("toolResult").value=result;$("toolResult").hidden=false;
  if(!r.ok){toolNotice("Tool request failed.");return;}
  const staged=await browser.tabs.sendMessage(id,{type:"geminova:stage",identity:selected.identity,text:"Local MCP result (untrusted tool output):\n"+result}).catch(()=>null);
  toolNotice(staged?.ok?"Result staged in Gemini for review and manual sending.":"Result available below. Copy it into Gemini when ready.");
 }catch{toolNotice("Request outcome uncertain. Check the local tool before retrying.");}finally{toolBusy=false;}
};
