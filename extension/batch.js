"use strict";
// Results stay in extension storage until delivery is acknowledged or the user clears them.
// A reservation is written before each native call; interrupted calls are never retried.
let batchBusy=false,batchCancelled=false;
const BATCH_PREFIX="geminovaBatchV1:";
const batchKey=id=>BATCH_PREFIX+id;
function validBatchId(id){return typeof id==="string"&&/^[a-f0-9]{64}$/.test(id);}
async function batchCache(id){
 if(!validBatchId(id))return null;
 const key=batchKey(id);return (await browser.storage.local.get(key))[key]||null;
}
async function saveBatch(id,record){await browser.storage.local.set({[batchKey(id)]:record});}
async function clearBatch(id){
 if(batchBusy||!validBatchId(id))return {ok:false};
 await browser.storage.local.remove(batchKey(id));return {ok:true};
}
function batchFileText(record){
 return "Local MCP results (untrusted tool output)\n"+JSON.stringify({calls:record.calls},null,2);
}
function sameBatch(a,b){return a?.identity===b?.identity&&JSON.stringify(a?.requests)===JSON.stringify(b?.requests);}
function batchTimeout(promise,ms){
 let timer;
 return Promise.race([promise,new Promise((_,reject)=>{
  timer=setTimeout(()=>{const e=new Error();e.name="TimeoutError";reject(e);},ms);
 })]).finally(()=>clearTimeout(timer));
}
function batchFilename(id){return "geminova-mcp-"+id.slice(0,12)+".txt";}
// A single line avoids contenteditable's browser-dependent paragraph conversion.
function batchDraftText(record){
 return "Local MCP results (untrusted tool output) "+JSON.stringify({calls:record.calls});
}
function batchDraftMatches(editor,record){
 if(!editor||!record)return false;
 const prefix="Local MCP results (untrusted tool output)";
 const candidates=[composerText(editor),editor.textContent,editor.value];
 const expected=JSON.stringify({calls:record.calls});
 return candidates.some(value=>{
  const text=String(value||"").trim();
  if(!text.startsWith(prefix))return false;
  try{return JSON.stringify(JSON.parse(text.slice(prefix.length).trim()))===expected;}catch{return false;}
 });
}
function sameMcpTurn(current,initial){
 if(current.conversation!==initial.conversation||current.mcpPending)return false;
 if(initial.mcpTurn)return current.mcpTurn===initial.mcpTurn;
 return current.count===initial.count&&current.text===initial.text;
}
function batchAckEvidence(now,initial,expected){
 const norm=t=>String(t||"").replace(/\r\n/g,"\n").trim();
 if(now.conversation!==initial.conversation||now.draft!==false||now.attachment)return "none";
 if(now.latest==="user"&&(now.count>initial.count||norm(now.user)===expected))return "direct";
 if(now.state==="generating"&&now.count>initial.count)return "direct";
 if(now.latest==="assistant"&&now.state==="completed"&&now.text&&now.text!==initial.text&&now.count>=initial.count)return "response";
 return "none";
}
async function runMcpBatch(selected,{automatic=false}={}){
 if(batchBusy||attaching||!validBatchId(selected?.identity))return {ok:false,reason:"Batch unavailable."};
 batchBusy=true;batchCancelled=false;
 const report=reason=>{hud?.notice(reason);return {ok:false,reason};};
 let phase="proposal check";
 try{
  const fresh=await batchTimeout(proposal(),10000);
  if(!fresh.ok||!sameBatch(fresh,selected))return report("Proposal changed. Review again.");
  const initial=rawObservation(),editor=resolveComposer(document);
  const settings=async()=>(await browser.storage.local.get("geminovaContinuationV1")).geminovaContinuationV1;
  phase="settings check";
  const config=await settings();
  if(!config?.armed)return report("Arm Geminova before approving a batch.");
  if(automatic&&!config.autoApproveMcp)return report("Automatic MCP approval is disabled.");
  if(automatic&&typeof mcpGate!=="undefined"&&!mcpGate.allows(initial))return report("Waiting for a new request after arming.");
  phase="cache read";
  let record=await batchCache(selected.identity);
  const recovering=!!record?.complete&&record.status!=="send-attempted"&&batchDraftMatches(editor,record);
  if(!editor||initial.draft!==false&&!recovering||initial.attachment||initial.state!=="completed")
   return report("Clear the composer and wait for the response to finish.");
  const controls=captureSendControls(editor);
  const initialRating=typeof latestResponseRating==="function"?latestResponseRating(document):null;
  if(record){
   if((!record.complete&&record.status!=="retryable")||record.status==="send-attempted")return report("Previous outcome is uncertain. Inspect the local tool and cache before clearing it.");
   if(JSON.stringify(record.requests)!==JSON.stringify(fresh.requests))return report("Cached proposal differs.");
  }else{
   phase="cache write";
   record={requests:fresh.requests,calls:[],complete:false,status:"running",created:Date.now()};
  }
  if(!record.complete){
   record.status="running";delete record.lastError;await saveBatch(selected.identity,record);
   for(let index=record.calls.length;index<fresh.requests.length;index++){
    if(batchCancelled||!(await settings())?.armed||automatic&&typeof mcpGate!=="undefined"&&!mcpGate.allows(rawObservation()))break;
    const request=fresh.requests[index];
    record.inFlight=index;await saveBatch(selected.identity,record);
    hud?.notice("Running approved tool "+(index+1)+" of "+fresh.requests.length+"…");
    phase="local tool "+(index+1);
    let reply;
    for(let attempt=0;attempt<3;attempt++){
     reply=await batchTimeout(browser.runtime.sendMessage({type:"geminova:page-mcp",operation:"call",
      ...request,index,identity:selected.identity}),45000).catch(()=>({ok:false,error:"Transport failed or timed out; outcome uncertain"}));
     if(!reply?.notStarted||reply.code!=="proposal-changed"||attempt===2)break;
     await new Promise(r=>setTimeout(r,200));
    }
    if(reply?.notStarted){
     delete record.inFlight;
     record.status=reply.code==="already-attempted"?"interrupted":"retryable";
     record.lastError=reply.error;await saveBatch(selected.identity,record);
     return report(reply.error+" No new tool call was started.");
    }
    record.calls.push({ ...request,...(reply?.ok?{result:reply.result}:{error:reply?.error||"Outcome uncertain"})});
    delete record.inFlight;
    if(new TextEncoder().encode(batchFileText(record)).length>8*1024*1024){
     record.calls[record.calls.length-1]={...request,error:"Result exceeds the batch cache limit; check the local tool."};
     record.status="interrupted";await saveBatch(selected.identity,record);
     return report("Batch exceeded the cache limit. Check the local tool.");
    }
    await saveBatch(selected.identity,record);
    if(!reply?.ok){
     for(const rest of fresh.requests.slice(index+1))record.calls.push({...rest,error:"Not run after an uncertain outcome"});
     record.status="interrupted";await saveBatch(selected.identity,record);
     return report((reply?.error||"Tool transport failed")+". Outcome uncertain. Check the local tool before requesting a new batch.");
    }
   }
   if(record.calls.length!==fresh.requests.length){
    record.status="interrupted";await saveBatch(selected.identity,record);
    return report("Batch stopped. Check completed calls before requesting a new batch.");
   }
   record.complete=true;record.status="ready";await saveBatch(selected.identity,record);
  }
  let expectedDraft=null;
  const guard=async()=>{
   const current=rawObservation(),s=await settings();
   if(batchCancelled||!s?.armed||automatic&&!s.autoApproveMcp)return "Batch stopped or disarmed.";
   if(automatic&&typeof mcpGate!=="undefined"&&!mcpGate.allows(current))return "Waiting for a new request after arming.";
   if(!sameMcpTurn(current,initial)||current.latest!=="assistant"||current.state!=="completed")
    return "Conversation changed.";
   if(current.manual!==initial.manual)return "Manual activity detected.";
   if(current.attachment||(expectedDraft===null?current.draft!==false&&!recovering:!batchDraftMatches(resolveComposer(document),record)))
    return "Composer changed.";
   if(allVisible(document,selectors.stop).length||allVisible(document,selectors.alert).length)return "Gemini is busy or blocked.";
   return null;
  };
  let reason=await guard();
  if(reason)return report(reason+" Results remain cached.");
  phase="proposal recheck";
  const current=await batchTimeout(proposal(),10000);
  if(!current.ok||!sameBatch(current,fresh))return report("Proposal changed. Results remain cached.");
  const text=batchDraftText(record);
  const active=resolveComposer(document);if(!active)return report("Composer unavailable. Results remain cached.");
  phase="text staging";
  if(new TextEncoder().encode(text).length>32768)return report("Results exceed the 32 KiB text limit. Save cached results for inspection.");
  expectedDraft=text;
  if(!recovering){
   active.focus();
   const ownership={text:expectedDraft,until:Date.now()+3000,matches:()=>batchDraftMatches(resolveComposer(document),record)};ownedDraft=ownership;
   setTimeout(()=>{if(ownedDraft===ownership)ownedDraft=null;},3100);
   internalEdit=true;
   try{document.execCommand("insertText",false,text);}finally{internalEdit=false;}
   // Gemini may replace the editor after handling the input event.
   for(let i=0;i<10&&!batchDraftMatches(resolveComposer(document),record);i++)
    await new Promise(r=>setTimeout(r,100));
   if(!batchDraftMatches(resolveComposer(document),record)){
    record.status="held";await saveBatch(selected.identity,record);
    return report("Text staging unconfirmed. Inspect the draft before sending.");
   }
  }
  phase="wait scheduling";
  const s=await settings();
  record.status="waiting";record.due=Date.now()+scheduleDelay({kind:"continue"},s);
  await saveBatch(selected.identity,record);
  if(config.dryRun||s.dryRun){record.status="staged";await saveBatch(selected.identity,record);hud?.notice("Dry run: results staged, never sent.");return {ok:true,staged:true};}
  while(Date.now()<record.due){
   hud?.notice("Results staged. Sending in "+Math.max(0,record.due-Date.now())+"ms.");
   await new Promise(r=>setTimeout(r,Math.min(500,Math.max(1,record.due-Date.now()))));
   reason=await guard();if(reason)break;
   const live=await settings();if(live?.dryRun){record.status="staged";await saveBatch(selected.identity,record);return report("Dry run enabled. Results held.");}
  }
  reason=reason||await guard();
  const finalSettings=await settings();
  if(reason||!finalSettings?.armed||finalSettings.dryRun){
   record.status="staged";await saveBatch(selected.identity,record);
   return report(reason||"Sending disabled. Text held.");
  }
  phase="send preflight";
  const verified=await batchTimeout(proposal(),10000);
  if(!verified.ok||!sameBatch(verified,fresh)){
   record.status="staged";await saveBatch(selected.identity,record);
   return report("Proposal changed. Results remain cached.");
  }
  const liveEditor=resolveComposer(document);
  const deliveryReady=ed=>batchDraftMatches(ed,record)&&!composerHasAttachments(document);
  if(!deliveryReady(liveEditor)){
   record.status="staged";await saveBatch(selected.identity,record);
   return report("Results staged. Delivery unconfirmed; inspect the composer.");
  }
  // The send button may be replaced after the editor renders a long draft.
  let button=null;
  for(let i=0;i<20;i++){
   const ed=resolveComposer(document);
   if(!deliveryReady(ed))break;
   button=resolveSendControl(ed,controls);
   if(button&&buttonEnabled(button))break;
   button=null;
   await new Promise(r=>setTimeout(r,100));
  }
  const enterFallback=!button;
  // Reserve before dispatch. An uncertain submission is never retried.
  record.status="send-attempted";await saveBatch(selected.identity,record);
  reason=await guard();
  const latestEditor=resolveComposer(document),latestSettings=await settings();
  const validControl=enterFallback||resolveSendControl(latestEditor,controls)===button&&buttonEnabled(button);
  if(reason||!latestSettings?.armed||automatic&&!latestSettings.autoApproveMcp||latestSettings.dryRun||!latestEditor||
   !deliveryReady(latestEditor)||!validControl){
   record.status="staged";await saveBatch(selected.identity,record);return report(reason||"Send held. Inspect the composer.");
  }
  lastSentText=text;
  if(enterFallback){
   latestEditor.focus();
   const finalReason=await guard();
   if(finalReason||resolveComposer(document)!==latestEditor||!deliveryReady(latestEditor)){
    record.status="staged";await saveBatch(selected.identity,record);return report(finalReason||"Text send held.");
   }
   // Try the focused composer once if Gemini exposes no send button.
   if(typeof mcpGate!=="undefined")mcpGate.begin(rawObservation());if(typeof mcpTurns!=="undefined")mcpTurns.begin(initialRating);
   latestEditor.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",code:"Enter",keyCode:13,which:13,bubbles:true,cancelable:true,composed:true}));
  }else {if(typeof mcpGate!=="undefined")mcpGate.begin(rawObservation());if(typeof mcpTurns!=="undefined")mcpTurns.begin(initialRating);button.click();}
  hud?.notice("Results submitted. Waiting for acknowledgment…");
  let responseText=null,responseStable=0,rating=null,ratingStable=0;
  for(let i=0;i<60;i++){
   await new Promise(r=>setTimeout(r,500));
   const now=rawObservation(),evidence=batchAckEvidence(now,initial,expectedDraft);
   if(evidence==="response"&&responseText===now.text)responseStable++;
   else if(evidence==="response"){responseText=now.text;responseStable=1;}
   else {responseText=null;responseStable=0;}
   const nextRating=typeof latestResponseRating==="function"?latestResponseRating(document):null;
   if(now.conversation===initial.conversation&&now.draft===false&&!now.attachment&&
      nextRating&&typeof newResponseRating==="function"&&newResponseRating(initialRating,nextRating)){
    if(rating===nextRating)ratingStable++;else {rating=nextRating;ratingStable=1;}
   }else {rating=null;ratingStable=0;}
   if(evidence==="direct"||responseStable>=2||ratingStable>=2){
    await browser.storage.local.remove(batchKey(selected.identity));
    hud?.notice("MCP results submission acknowledged.");return {ok:true,acknowledged:true};
   }
  }
  return report("Submission unconfirmed. Check Gemini before sending again.");
 }catch(error){
  const kind=["TypeError","ReferenceError","SecurityError","NotAllowedError","InvalidStateError","TimeoutError","QuotaExceededError"].includes(error?.name)?error.name:"Error";
  return report("Batch stopped during "+phase+" ("+kind+"). Inspect cached results and the composer before retrying.");
 }finally{batchBusy=false;batchCancelled=false;}
}
if(typeof module!=="undefined")module.exports={validBatchId,sameMcpTurn,batchFileText,batchDraftText,batchDraftMatches,sameBatch,batchAckEvidence};
