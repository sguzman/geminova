"use strict";
const $=id=>document.getElementById(id);let tabId=null,view=null,last=null,busy=false,initialized=false,attachingPopup=false;
async function active(){const [t]=await browser.tabs.query({active:true,currentWindow:true});if(!Number.isInteger(t?.id))throw Error("No active tab");return t.id;}
async function refresh(){if(busy)return;busy=true;try{
 tabId=await active();view=await browser.runtime.sendMessage({type:"geminova:view",tabId});
 try{last=await browser.tabs.sendMessage(tabId,{type:"geminova:snapshot"});}catch{last={state:"unknown",reason:"Open or refresh Gemini"};}
 $("state").textContent=last.state;$("reason").textContent=last.reason;$("armed").textContent=view.armed?"Armed":"Disarmed";$("toggle").textContent=view.armed?"Disarm":"Arm";$("decision").textContent=view.reason;
 $("countdown").textContent=view.due?"Retry in "+Math.max(0,Math.ceil((view.due-Date.now())/1000))+"s":"";
 $("metadata").textContent=[view.marker?.reasoning?"Reasoning: "+view.marker.reasoning:"",view.marker?.milestone?"Milestone":""].filter(Boolean).join(" · ");
 if(!attachingPopup){$("attach").disabled=!!last.attaching; $("attachmentStatus").textContent=last.attaching?"Attaching…":last.attachment?(last.attachment.ok?"Attached: ":"Attachment: ")+last.attachment.reason:"";}
 $("reset").hidden=!view.uncertain;$("resume").disabled=!view.armed||last.state!=="completed"||view.uncertain;$("cancel").disabled=!view.armed;
 if(!initialized){$("seconds").value=view.defaultSeconds;$("text").value=view.continuationText;initialized=true;}
 }catch{$("notice").textContent="Unable to read extension state.";}finally{busy=false;}}
async function command(c){try{const id=await active();const result=c==="disarm"?await browser.runtime.sendMessage({type:"geminova:global-disarm",tabId:id}):await browser.tabs.sendMessage(id,{type:"geminova:command",command:c});$("notice").textContent=result?.busy?"Busy; try again.":"";}catch{$("notice").textContent="Open or refresh Gemini first.";}await refresh();}
 $("toggle").onclick=()=>void command(view?.armed?"disarm":"arm");$("resume").onclick=()=>void command("resume");$("cancel").onclick=()=>void command("cancel");$("reset").onclick=()=>void command("reset");
 $("save").onclick=async()=>{try{await browser.runtime.sendMessage({type:"geminova:settings",tabId,seconds:Number($("seconds").value),text:$("text").value});$("notice").textContent="Saved.";}catch{$("notice").textContent="Invalid settings or storage unavailable.";}await refresh();};
 $("diagnostics").onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify({state:last?.state,reason:last?.reason,armed:view?.armed,decision:view?.reason,waiting:!!view?.due,uncertain:view?.uncertain},null,2));$("notice").textContent="Redacted diagnostics copied.";}catch{$("notice").textContent="Clipboard unavailable.";}};
 $("attach").onclick=async()=>{if(attachingPopup)return;attachingPopup=true;$("attach").disabled=true;$("attachmentStatus").textContent="Attaching…";try{const id=await active();const r=await browser.tabs.sendMessage(id,{type:"geminova:force-attach"});$("attachmentStatus").textContent=(r.ok?"Attached: ":"Attachment: ")+r.reason; }catch{$("attachmentStatus").textContent="Open or refresh Gemini first.";}finally{attachingPopup=false;$("attach").disabled=false;}};
 void refresh();setInterval(()=>void refresh(),1000);
