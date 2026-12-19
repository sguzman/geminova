"use strict";
// The HUD lives in a closed shadow root to isolate it from Gemini's styles.
function mountHud(api) {
 const host=document.createElement("div");
 host.setAttribute("data-geminova-hud","1");
 const set=(key,value)=>host.style.setProperty(key,value,"important");
 set("all","initial");set("position","fixed");set("z-index","2147483647");
 set("top","90px");set("right","16px");set("left","auto");set("display","block");
 const root=host.attachShadow({mode:"closed"});
 root.innerHTML=`
 <style>
 *{box-sizing:border-box}
 .panel{font:13px/1.4 system-ui,sans-serif;color:#e9edf5;background:#20242e;border:1px solid #495166;border-radius:12px;width:260px;max-width:calc(100vw - 12px);box-shadow:0 4px 18px #0005;overflow:hidden;color-scheme:dark;text-align:left}
 .bar{display:flex;align-items:center;background:#303747;padding:4px 8px;gap:6px}
 .handle{flex:1;cursor:grab;touch-action:none;user-select:none;font-weight:650;letter-spacing:.02em;padding:3px}
 .handle:active{cursor:grabbing}
 .body{padding:10px;max-height:min(70vh,580px);overflow:auto}
 .row{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0}
 button,input,textarea{font:inherit;color:inherit}
 button{background:#363e4f;border:1px solid #59647a;border-radius:6px;padding:4px 8px;cursor:pointer}
 button:hover{background:#46516a}
 button:disabled{opacity:.45;cursor:default}
 button:focus-visible,input:focus-visible,.handle:focus-visible{outline:2px solid #90b7ff}
 .primary{background:#285caa;border-color:#5085d0}
 .status{font-weight:600;color:#a9c7ff}
 .muted{color:#b8c1d1;overflow-wrap:anywhere}
 details{margin-top:7px;border-top:1px solid #495166;padding-top:5px}
 summary{cursor:pointer}
 label{display:block;margin-top:5px}
 input,textarea{width:100%;background:#171b23;border:1px solid #59647a;border-radius:5px;padding:4px}
 pre,textarea{white-space:pre-wrap;overflow-wrap:anywhere;max-height:140px;overflow:auto}
 [hidden]{display:none!important}
 </style>
 <section class="panel" aria-label="Geminova controls">
 <header class="bar"><span class="handle" tabindex="0" title="Drag to move, or use arrow keys">⠿ Geminova</span><button id="collapse" title="Minimize HUD">−</button></header>
 <div class="body" id="body">
 <div id="status" class="status" role="status">Checking…</div>
 <div id="decision" class="muted"></div><div id="countdown" class="muted"></div>
 <div class="row"><button class="primary" id="toggle">Arm</button><button id="resume">Resume</button><button id="cancel">Cancel</button><button id="reset" hidden>Reset send</button></div>
 <div class="row"><button id="attach" title="Alt+R">Force Attach · Alt+R</button></div><div id="notice" class="muted" role="status"></div>
 <details><summary>Settings</summary>
 <label>Default wait (ms)<input id="waitMs" type="number" min="0" max="86400000" step="1"></label>
 <label>Maximum extra random wait (ms)<input id="randomMs" type="number" min="0" max="86400000" step="1"></label>
 <label><input id="autoApproveMcp" type="checkbox" style="width:auto"> Auto-approve configured MCP tools when armed</label>
 <label><input id="dryRun" type="checkbox" style="width:auto"> Dry run (stage only, never send)</label>
 <label>Continuation text<input id="text" maxlength="200"></label>
 <div class="row"><button id="save">Save</button><button id="diagnostics">Copy diagnostics</button></div></details>
 <details id="mcpDetails"><summary>Local MCP</summary>
 <label>Configured server<input id="server" maxlength="64" placeholder="local" value="local"></label>
 <div class="row"><button id="list">List tools</button><button id="copySchemas" disabled>Copy schemas</button><button id="review">Review proposal</button></div>
 <pre id="preview"></pre><button type="button" id="run" disabled>Approve batch and send results</button>
 <div id="runStatus" class="muted" role="status" aria-live="polite"></div>
 <div class="row"><button id="downloadCache" hidden>Save cached results</button><button id="clearCache" hidden>Clear cache</button></div>
 <textarea id="result" readonly hidden aria-label="Tool result"></textarea>
 </details></div></section>`;
 root.querySelector(".handle").textContent="⠿ Geminova "+browser.runtime.getManifest().version;
 const $=id=>root.getElementById(id);
 let view=null,initialized=false,collapsed=false,reviewed=null,toolBusy=false,runActive=false,position=null,listed=null,lastSuggested=null;
 const notice=s=>{$("notice").textContent=s;if(runActive||reviewed)$("runStatus").textContent=s;};
 const runNotice=s=>{$("runStatus").textContent=s;notice(s);};
 const trusted=(id,fn)=>$(id).addEventListener("click",e=>{
  if(!e.isTrusted)return;
  void fn(e).catch(()=>notice("Action failed. Check the current state."));
 });
 function update(v,state) {
  if(!host.isConnected&&document.documentElement)document.documentElement.append(host);
  if(v)view=v;
  $("status").textContent=(view?.armed?"Armed":"Disarmed")+" · "+(state||"unknown");
  $("decision").textContent=view?.reason||"";
  $("countdown").textContent=view?.due?"Retry in "+Math.max(0,Math.ceil(view.due-Date.now()))+"ms":"";
  $("toggle").textContent=view?.armed?"Disarm":"Arm";
  $("resume").disabled=!view?.armed||state!=="completed"||!!view?.uncertain;
  $("cancel").disabled=!view?.armed;$("reset").hidden=!view?.uncertain;
  if(view&&!initialized){$("waitMs").value=view.defaultWaitMs;$("randomMs").value=view.randomMaxMs;$("dryRun").checked=view.dryRun;$("autoApproveMcp").checked=view.autoApproveMcp;$("text").value=view.continuationText;initialized=true;}
 }
 trusted("toggle",async()=>{await api.command(view?.armed?"disarm":"arm");await api.refresh();});
 for(const id of ["resume","cancel","reset"])trusted(id,async()=>{const r=await api.command(id);notice(r?.busy?"Busy. Try again.":"");await api.refresh();});
 trusted("attach",async()=>{const r=await api.attach();notice((r.ok?"Attached: ":"Attachment: ")+r.reason);});
 trusted("save",async()=>{
  const v=await api.message({type:"geminova:page-settings",defaultWaitMs:Number($("waitMs").value),randomMaxMs:Number($("randomMs").value),dryRun:$("dryRun").checked,autoApproveMcp:$("autoApproveMcp").checked,text:$("text").value});
  view=v;notice("Settings saved.");await api.refresh();
 });
 trusted("diagnostics",async()=>{
  await navigator.clipboard.writeText(JSON.stringify(api.diagnostics(),null,2));
  notice("Redacted diagnostics copied.");
 });
 trusted("collapse",async()=>{collapsed=!collapsed;$("body").hidden=collapsed;$("collapse").textContent=collapsed?"+":"−";$("collapse").title=collapsed?"Expand HUD":"Minimize HUD";});
 const clearReview=()=>{reviewed=null;$("run").disabled=true;$("downloadCache").hidden=true;$("clearCache").hidden=true;};
 async function showReview(r){
  reviewed=r;preview(r.requests);$("run").disabled=false;
  const cache=await api.batchCache(r.identity);
  if(reviewed!==r)return;
  $("run").textContent=cache?.status==="retryable"?"Resume batch":cache?"Send cached results":"Approve batch and send results";
  $("downloadCache").hidden=!cache?.calls?.length;$("clearCache").hidden=!cache;
  if(cache&&(!cache.complete&&cache.status!=="retryable"||cache.status==="send-attempted"))$("run").disabled=true;
  const error=cache?.lastError||(!cache?.complete&&cache?.calls?.find(c=>c.error)?.error);
  if(error)$("runStatus").textContent=error;
 }
 trusted("clearCache",async()=>{
  if(!reviewed)return;const cleared=await api.clearBatch(reviewed.identity);
  if(!cleared.ok){notice("Batch is busy.");return;}
  await showReview(reviewed);notice("Cache cleared. Previously attempted calls remain reserved.");
 });
 trusted("downloadCache",async()=>{
  if(!reviewed)return;
  const cache=await api.batchCache(reviewed.identity);if(!cache?.calls?.length)return;
  const url=URL.createObjectURL(new Blob([batchFileText(cache)],{type:"text/plain"}));
  const a=document.createElement("a");a.href=url;a.download=batchFilename(reviewed.identity);a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 $("server").addEventListener("input",()=>{clearReview();listed=null;$("copySchemas").disabled=true;});
 const preview=x=>{$("preview").textContent=JSON.stringify(x,null,2);};
 trusted("list",async()=>{
  if(toolBusy)return;clearReview();toolBusy=true;
  const server=$("server").value.trim();listed=null;$("copySchemas").disabled=true;
  try{
   const r=await api.message({type:"geminova:page-mcp",operation:"list",server});
   preview(r.ok?r.result:r.error);
   if(r.ok&&Array.isArray(r.result)&&$("server").value.trim()===server){
    listed={server,tools:r.result};$("copySchemas").disabled=false;notice("Tools listed. Copy schemas to share them with Gemini.");
   }else if(!r.ok)notice("Unable to list tools. Check the local MCP installation.");
  }finally{toolBusy=false;}
 });
 trusted("copySchemas",async()=>{
  if(!listed||listed.server!==$("server").value.trim())return;
  await navigator.clipboard.writeText(JSON.stringify(listed,null,2));
  notice("Schemas copied. Paste them into Gemini if needed.");
 });
 trusted("review",async()=>{
  if(toolBusy)return;clearReview();
  notice("Reviewing the latest response…");
  const r=await api.proposal({prepare:true});if(!r.ok){notice(r.reason);return;}
  await showReview(r);notice("Review all tools and arguments before approving.");
 });
 async function approveBatch(){
  runNotice("Approval received. Checking the proposal…");
  if(toolBusy){runNotice("Another MCP operation is still running. Wait for it to finish.");return;}
  if(!reviewed){runNotice("Select Review proposal before approving.");return;}
  const selected=reviewed;clearReview();toolBusy=true;runActive=true;$("result").hidden=true;
  try{
   const r=await api.runBatch(selected);
   if(!r.ok)runNotice(r.reason||"Batch held. Inspect the composer and cache.");
   else if(r.staged)runNotice("Dry run: results staged, never sent.");
   else runNotice("MCP results submission acknowledged.");
   if(!r.ok||r.staged)await showReview(selected);
  }finally{toolBusy=false;runActive=false;}
 }
 // Gemini can intercept bubbling clicks. Handle the trusted approval in window
 // capture, and isolate its pointer events from the page's composer handlers.
 const approvalHit=e=>{
  if(!e.isTrusted||!e.composedPath().includes(host))return false;
  const button=$("run");
  const hit=e.type==="click"&&e.detail===0?root.activeElement:root.elementFromPoint?.(e.clientX,e.clientY);
  return !!hit&&(hit===button||button.contains(hit));
 };
 for(const type of ["pointerdown","pointerup","click"])window.addEventListener(type,e=>{
  if(!approvalHit(e))return;
  e.stopPropagation();
  if(type==="click"&&!$("run").disabled)void approveBatch().catch(()=>runNotice("Approval failed. Review the proposal again."));
 },true);
 // Fall back to the target listener if hit testing cannot identify the button.
 $("run").addEventListener("click",e=>{
  if(e.isTrusted&&!$("run").disabled)
   void approveBatch().catch(()=>runNotice("Approval failed. Review the proposal again."));
 });
 function place(x,y) {
  const rect=host.getBoundingClientRect();
  x=Math.max(0,Math.min(x,Math.max(0,innerWidth-rect.width)));
  y=Math.max(0,Math.min(y,Math.max(0,innerHeight-rect.height)));
  set("right","auto");set("left",x+"px");set("top",y+"px");position={x,y};
 }
 const savePosition=()=>{if(position)void browser.storage.local.set({geminovaHudPosition:position}).catch(()=>{});};
 let drag=null;
 const handle=root.querySelector(".handle");
 handle.addEventListener("pointerdown",e=>{
  if(!e.isTrusted||e.button!==0||drag)return;
  const r=host.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top};
  handle.setPointerCapture(e.pointerId);e.preventDefault();
 });
 handle.addEventListener("pointermove",e=>{if(drag&&e.pointerId===drag.id)place(e.clientX-drag.x,e.clientY-drag.y);});
 const end=e=>{if(drag&&e.pointerId===drag.id){drag=null;savePosition();}};
 handle.addEventListener("pointerup",end);handle.addEventListener("pointercancel",end);handle.addEventListener("lostpointercapture",end);
 handle.addEventListener("keydown",e=>{
  const d={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,-10],ArrowDown:[0,10]}[e.key];
  if(!d||!e.isTrusted)return;e.preventDefault();const r=host.getBoundingClientRect();place(r.left+d[0],r.top+d[1]);savePosition();
 });
 window.addEventListener("resize",()=>{if(position)place(position.x,position.y);});
 document.documentElement.append(host);
 void browser.storage.local.get("geminovaHudPosition").then(s=>{
  const p=s.geminovaHudPosition;
  if(!position&&Number.isFinite(p?.x)&&Number.isFinite(p?.y))place(p.x,p.y);
 }).catch(()=>{});
 function suggest(r){
  if(!r?.ok||toolBusy||lastSuggested===r.identity)return;
  lastSuggested=r.identity;void showReview(r).catch(()=>notice("Unable to read batch cache."));
  $("mcpDetails").open=true;
  notice(view?.armed&&view.autoApproveMcp?"MCP proposal detected. Auto-approval is enabled.":"MCP proposal detected. Review all calls before approving.");
 }
 function resetMcp(message="Armed for new requests."){
  clearReview();lastSuggested=null;preview("");$("runStatus").textContent="";notice(message);
 }
 return {host,update,notice,suggest,resetMcp};
}
if(typeof module!=="undefined")module.exports={mountHud};
