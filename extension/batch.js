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
async function runMcpBatch(selected,options={}){
 const useAttached=options.useAttached===true,useText=options.useText===true;
 if(useAttached&&useText)return {ok:false,reason:"Choose one delivery method."};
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
  if(!editor||initial.draft!==false||(!useAttached&&initial.attachment)||initial.state!=="completed")return report("Clear the composer and wait for the response to finish.");
  const controls=captureSendControls(editor);
  phase="cache read";
  let record=await batchCache(selected.identity);
  if(record){
   if(!record.complete||record.status==="send-attempted")return report("Previous outcome is uncertain. Inspect the local tool and cache before clearing it.");
   if(JSON.stringify(record.requests)!==JSON.stringify(fresh.requests))return report("Cached proposal differs.");
  }else{
   if(useAttached||useText)return report("No complete cached results for this proposal.");
   phase="cache write";
   record={requests:fresh.requests,calls:[],complete:false,status:"running",created:Date.now()};
   await saveBatch(selected.identity,record);
   for(let index=0;index<fresh.requests.length;index++){
    if(batchCancelled||!(await settings())?.armed)break;
    const request=fresh.requests[index];
    record.inFlight=index;await saveBatch(selected.identity,record);
    hud?.notice("Running approved tool "+(index+1)+" of "+fresh.requests.length+"…");
    phase="local tool "+(index+1);
    const reply=await batchTimeout(browser.runtime.sendMessage({type:"geminova:page-mcp",operation:"call",
     ...request,index,identity:selected.identity}),45000).catch(()=>({ok:false,error:"Transport failed or timed out; outcome uncertain"}));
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
     return report("A tool outcome is uncertain. Check the local tool before requesting a new batch.");
    }
   }
   if(record.calls.length!==fresh.requests.length){
    record.status="interrupted";await saveBatch(selected.identity,record);
    return report("Batch stopped. Check completed calls before requesting a new batch.");
   }
   record.complete=true;record.status="ready";await saveBatch(selected.identity,record);
  }
  let expectedDraft=null;
  const normalizeDraft=t=>String(t||"").replace(/\r\n/g,"\n").trim();
  const guard=async(allowAttachment=false)=>{
   const current=rawObservation(),s=await settings();
   if(batchCancelled||!s?.armed)return "Batch stopped or disarmed.";
   if(current.conversation!==initial.conversation||current.count!==initial.count||current.text!==initial.text||
      current.latest!=="assistant"||current.state!=="completed"||current.manual!==initial.manual||
      (expectedDraft===null?current.draft!==false:normalizeDraft(composerText(resolveComposer(document)))!==expectedDraft)||
      (!allowAttachment&&current.attachment))return "Conversation or composer changed.";
   if(allVisible(document,selectors.stop).length||allVisible(document,selectors.alert).length)return "Gemini is busy or blocked.";
   return null;
  };
  let reason=await guard(useAttached);
  if(reason)return report(reason+" Results remain cached.");
  phase="proposal recheck";
  const current=await batchTimeout(proposal(),10000);
  if(!current.ok||!sameBatch(current,fresh))return report("Proposal changed. Results remain cached.");
  const text=batchFileText(record),name=batchFilename(selected.identity);
  const active=resolveComposer(document);if(!active)return report("Composer unavailable. Results remain cached.");
  if(useText){
   phase="text staging";
   if(new TextEncoder().encode(text).length>32768)return report("Results exceed the 32 KiB text limit. Use a file.");
   expectedDraft=normalizeDraft(text);
   active.focus();internalEdit=true;
   let inserted=false;
   try{inserted=document.execCommand("insertText",false,text);}finally{internalEdit=false;}
   if(!inserted||normalizeDraft(composerText(resolveComposer(document)))!==expectedDraft){
    record.status="held";await saveBatch(selected.identity,record);
    return report("Text staging unconfirmed. Inspect the draft before sending.");
   }
  }else if(useAttached){
   const evidence=attachmentEvidence(name,active,location.pathname,composerText(active),Date.now()+1);
   if(!evidence.sameComposer||!evidence.filenameVisible||evidence.busy||evidence.blocked||evidence.draftChanged)
    return report("Attach the saved "+name+" file in Gemini first.");
  }else{
   phase="attachment upload";
   record.status="uploading";await saveBatch(selected.identity,record);
   attaching=true;
   let upload;
   try{upload=await uploadTextAttachment(text,{name,type:"text/plain"},active,location.pathname,composerText(active));}
   finally{attaching=false;}
   if(!upload?.ok){record.status="held";await saveBatch(selected.identity,record);return report("Automatic attachment failed ("+(upload?.reason||"unknown")+"). Save cached results, attach the file in Gemini, then select Send attached results.");}
  }
  phase="wait scheduling";
  const s=await settings();
  record.status="waiting";record.due=Date.now()+scheduleDelay({kind:"continue"},s);
  await saveBatch(selected.identity,record);
  if(config.dryRun||s.dryRun){record.status="staged";await saveBatch(selected.identity,record);hud?.notice("Dry run: results staged, never sent.");return {ok:true,staged:true};}
  while(Date.now()<record.due){
   hud?.notice("Results staged. Sending in "+Math.max(0,record.due-Date.now())+"ms.");
   await new Promise(r=>setTimeout(r,Math.min(500,Math.max(1,record.due-Date.now()))));
   reason=await guard(true);if(reason)break;
   const live=await settings();if(live?.dryRun){record.status="staged";await saveBatch(selected.identity,record);return report("Dry run enabled. Results held.");}
  }
  reason=reason||await guard(true);
  const finalSettings=await settings();
  if(reason||!finalSettings?.armed||finalSettings.dryRun){
   record.status="staged";await saveBatch(selected.identity,record);
   return report(reason||"Sending disabled. Attachment held.");
  }
  phase="send preflight";
  const liveEditor=resolveComposer(document);
  const deliveryReady=ed=>{
   if(!ed)return false;
   if(useText)return normalizeDraft(composerText(ed))===expectedDraft&&!composerHasAttachments(document);
   const evidence=attachmentEvidence(name,ed,location.pathname,composerText(ed),Date.now()+1);
   return evidence.filenameVisible&&!evidence.busy&&!evidence.blocked;
  };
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
  reason=await guard(true);
  const latestEditor=resolveComposer(document),latestSettings=await settings();
  const validControl=enterFallback||resolveSendControl(latestEditor,controls)===button&&buttonEnabled(button);
  if(reason||!latestSettings?.armed||latestSettings.dryRun||!latestEditor||
   !deliveryReady(latestEditor)||!validControl){
   record.status="staged";await saveBatch(selected.identity,record);return report(reason||"Send held. Inspect the composer.");
  }
  if(enterFallback){
   latestEditor.focus();
   const finalReason=await guard(true);
   if(finalReason||resolveComposer(document)!==latestEditor||!deliveryReady(latestEditor)){
    record.status="staged";await saveBatch(selected.identity,record);return report(finalReason||"Text send held.");
   }
   // Try the focused composer once if Gemini exposes no send button.
   latestEditor.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",code:"Enter",keyCode:13,which:13,bubbles:true,cancelable:true,composed:true}));
  }else button.click();
  hud?.notice("Results submitted. Waiting for acknowledgment…");
  for(let i=0;i<60;i++){
   await new Promise(r=>setTimeout(r,500));
   const now=rawObservation();
   if(now.conversation===initial.conversation&&now.count>initial.count&&
    (now.latest==="user"||now.latest==="assistant"&&now.text!==initial.text)){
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
if(typeof module!=="undefined")module.exports={validBatchId,batchFileText,sameBatch};
