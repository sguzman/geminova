"use strict";
const documentId=crypto.randomUUID();
const mcpTurns=createMcpTurnTracker(sessionStorage,()=>crypto.randomUUID());
const mcpGate=createMcpArmGate();
let manual=0,working=false,internalEdit=false,expectedText="Continue",defaultSeconds=300,lastView=null,hud=null,hudState="unknown",lastSentText="",lastDispatch=null,ownedDraft=null;
const attachmentSelector='input[type="file"], [data-test-id*="attachment"], [data-test-id*="file-chip"], .attachment-chip, .file-chip, [aria-label^="Remove file"], [aria-label^="Remove attachment"]';
for(const type of ["input","paste","drop","change","click","keydown"])document.addEventListener(type,e=>{
 if(!e.isTrusted||internalEdit||e.composedPath().includes(hud?.host))return;
 if(type==="keydown"&&e.key.toLowerCase()==="r"&&e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.getModifierState("AltGraph")){
  if(e.repeat)return;
  e.preventDefault();e.stopPropagation();
  void forceAttach().then(r=>hud?.notice((r.ok?"Attached: ":"Attachment: ")+r.reason));
  return;
 }
 const target=e.target;
 const editor=resolveComposer(document);
 if(type==="input"&&ownedDraft&&Date.now()<ownedDraft.until&&editor&&
  (target===editor||editor.contains(target))&&(composerText(editor).trim()===ownedDraft.text||ownedDraft.matches?.()))return;
 const clicked=type==="click"?target?.closest?.("button,[role=button]"):null;
 const sending=editor&&((type==="click"&&(!!target?.closest?.(selectors.send)||!!clicked&&resolveSendControl(editor,new Map())===clicked))||
  (type==="keydown"&&e.key==="Enter"&&!e.shiftKey&&!e.isComposing&&!!target?.closest?.(selectors.composer)));
 if(sending&&composerText(editor).trim()){
  const before=rawObservation();mcpGate.begin(before);mcpTurns.begin(latestResponseRating(document));
  lastSentText=composerText(editor).trim();
  if(/^\/app\/?$/.test(location.pathname))void browser.runtime.sendMessage({type:"geminova:new-chat-intent",document:documentId,manual}).catch(()=>{});
 }
 if(target?.closest?.(selectors.composer+","+selectors.send+","+attachmentSelector)||type==="paste"||type==="drop")manual++;
},true);
function rawObservation(){
 const structure=conversationStructure(document),s=snapshot(document,location,structure),e=s.evidence;
 const path=location.pathname.replace(/\/$/,"");
 const conversation=/^\/app\/[A-Za-z0-9_-]+$/.test(path)?path:null;
 const {turns,last,fallback}=structure,prior=turns.at(-2);
 const assistant=!!fallback||last?.matches(selectors.assistant);
 const {text,standalone}=fallback?{text:fallback.text,standalone:true}:assistant?renderedResponse(last):{text:"",standalone:false};
 const marker=standalone?parseMarker(text,defaultSeconds):{kind:"hold",reason:"no-standalone-rendered-marker"};
 if(assistant&&requestsIn(last).length){marker.kind="hold";marker.reason="tool-request-awaiting-review";}
 else if(assistant&&typeof geminovaJsonViewer!=="undefined"&&geminovaJsonViewer.frames(last).length){
  marker.kind="hold";marker.reason="embedded-response-awaiting-review";
 }
 if(standalone&&text.trimEnd().endsWith("[[WAITING]]"))marker.defaultWait=true;
 const userText=n=>{if(!n?.matches(selectors.user))return "";const nodes=topLevel(allVisible(n,"user-query-content, .query-text"),"user-query-content, .query-text");return nodes.length===1?nodes[0].innerText.trim():(n.innerText||"").trim();};
 const editor=resolveComposer(document);
 const attachments=attaching||composerHasAttachments(document);
 const unsafeEditor=!editor||!!editor.querySelector("img,video,audio,[contenteditable=false]");
 const ready=e.composer===true&&e.draft===false&&!attachments&&!unsafeEditor;
 const raw={conversation,document:documentId,count:fallback?.count||turns.length,latest:e.latest,state:s.state,marker,draft:e.draft,attachment:attachments||unsafeEditor,ready,manual,text,user:userText(last),previousUser:fallback?(lastSentText||"observed-user-turn"):userText(prior),responseId:last?.getAttribute("data-response-id")||last?.id||"",stateReason:s.reason};
 raw.mcpTurn=mcpTurns.observe(raw,last,mcpTurns.waiting()?latestResponseRating(document):null);
 raw.mcpPending=mcpTurns.waiting();raw.mcpFreshTurn=mcpTurns.isFresh();
 return raw;
}
async function hash(text){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");}
async function observation(){
 const raw=rawObservation();
 const [identity,userDigest,previousUserDigest,expectedDigest,responseDigest]=await Promise.all([raw.conversation&&raw.latest==="assistant"&&raw.text&&raw.previousUser?hash(JSON.stringify([raw.conversation,raw.count,raw.previousUser,raw.text])):null,hash(raw.user),hash(raw.previousUser),hash(expectedText),raw.latest==="assistant"&&raw.text?hash(raw.text):null]);
 const {text,user,previousUser,responseId,...safe}=raw;
 return {raw,expectedDigest,safe:{...safe,identity,userDigest,previousUserDigest,responseDigest}};
}
function unchanged(a,b){return a.conversation===b.conversation&&a.count===b.count&&a.latest===b.latest&&a.state===b.state&&a.manual===b.manual&&a.text===b.text&&a.previousUser===b.previousUser&&a.ready===b.ready&&a.draft===b.draft&&a.attachment===b.attachment;}
async function submit(grant,before){
 lastDispatch="preflight-held";
 if(attaching||batchBusy)return false;
 const now=rawObservation();
 if(!unchanged(before,now)||now.state!=="completed"||!now.ready||now.conversation!==grant.conversation||!["continue","wait"].includes(now.marker.kind))return false;
 const initialStore=(await browser.storage.local.get("geminovaContinuationV1")).geminovaContinuationV1;
 if(!initialStore?.armed||initialStore.journal?.[grant.identity]?.status!=="reserved")return false;
 let editor=resolveComposer(document);if(!editor)return false;
 editor.focus();
 if(rawObservation().manual!==before.manual||rawObservation().draft!==false)return false;
 const controls=captureSendControls(editor);
 const ownership={text:grant.text,until:Date.now()+3000};ownedDraft=ownership;
 setTimeout(()=>{if(ownedDraft===ownership)ownedDraft=null;},3100);
 let inserted=false;internalEdit=true;try{inserted=document.execCommand("insertText",false,grant.text);}finally{internalEdit=false;}if(!inserted)return false;
 lastDispatch="draft-inserted";
 // Dry run ends after insertion, before either dispatch path can execute.
 const stageIfDry=async()=>{
  const s=(await browser.storage.local.get("geminovaContinuationV1")).geminovaContinuationV1;
  if(s?.dryRun===true){lastDispatch="dry-run-staged";return true;}return false;
 };
 if(await stageIfDry())return "staged";
 const expected={conversation:grant.conversation,count:before.count,text:before.text,textToSend:grant.text};
 const check=()=>{
  const current=rawObservation(),active=resolveComposer(document);
  if(attaching)return {reason:"attachment-in-progress"};
  if(!active)return {reason:"composer-unavailable",wait:true};
  const reason=dispatchGuard(current,expected,manual,before.manual,composerText(active).trim());
  if(reason)return {reason,wait:reason==="response-changed"||reason==="draft-changed"&&!composerText(active).trim()};
  if(allVisible(document,selectors.stop).length||allVisible(document,selectors.alert).length)return {reason:"site-busy-or-blocked"};
  return {editor:active};
 };
 // Gemini may replace the editor and send control while rendering the draft.
 for(let i=0;i<15;i++){
  const checked=check();
  if(checked.reason&&!checked.wait){lastDispatch=checked.reason;return false;}
  if(checked.editor){
   editor=checked.editor;
   const button=resolveSendControl(editor,controls);
   if(button){
    const store=(await browser.storage.local.get("geminovaContinuationV1")).geminovaContinuationV1;
    if(store?.dryRun===true){lastDispatch="dry-run-staged";return "staged";}
    const final=check();
    if(!store?.armed||store.journal?.[grant.identity]?.status!=="reserved"||!final.editor||
     resolveSendControl(final.editor,controls)!==button||!buttonEnabled(button)){lastDispatch=final.reason||"dispatch-recheck-held";return false;}
    mcpGate.begin(rawObservation());mcpTurns.begin(latestResponseRating(document));
    lastSentText=grant.text;lastDispatch="click-attempted";button.click();return true;
   }
  }
  await new Promise(r=>setTimeout(r,100));
 }
 // Try the composer's own Enter handler once when no send control is identifiable.
 const store=(await browser.storage.local.get("geminovaContinuationV1")).geminovaContinuationV1;
 if(store?.dryRun===true){lastDispatch="dry-run-staged";return "staged";}
 const final=check();
 if(!store?.armed||store.journal?.[grant.identity]?.status!=="reserved"||!final.editor){lastDispatch=final.reason||"dispatch-recheck-held";return false;}
 final.editor.focus();
 const recheck=check();
 if(!recheck.editor||recheck.editor!==final.editor){lastDispatch=recheck.reason||"composer-changed";return false;}
 mcpGate.begin(rawObservation());mcpTurns.begin(latestResponseRating(document));
 lastSentText=grant.text;lastDispatch="enter-attempted";
 recheck.editor.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",code:"Enter",keyCode:13,which:13,bubbles:true,cancelable:true,composed:true}));
 return true;
}
let autoChecked="",autoFound="",autoAt=0,autoProposal=null;
const autoAttempted=new Set(),autoRetries=new Map();
async function discoverMcp(raw){
 if(batchBusy||!mcpGate.allows(raw)||raw.mcpPending||raw.state!=="completed"||raw.latest!=="assistant"||!raw.conversation)return;
 const key=JSON.stringify([raw.conversation,raw.count,raw.text,raw.responseId,raw.mcpTurn]);
 if(key!==autoFound){
  if(key===autoChecked&&Date.now()-autoAt<10000)return;
  autoChecked=key;autoAt=Date.now();
  const found=await proposal({prepare:true});
  if(!found.ok)return;
  const current=rawObservation();
  if(!mcpGate.allows(current))return;
  autoFound=JSON.stringify([current.conversation,current.count,current.text,current.responseId,current.mcpTurn]);
  autoProposal=found;hud?.suggest(found);
 }
 const found=autoProposal;
 if(!found||!lastView?.armed||!lastView.autoApproveMcp||autoAttempted.has(found.identity))return;
 const cache=await batchCache(found.identity),editor=resolveComposer(document),current=rawObservation();
 if(!editor||current.attachment||current.draft!==false&&!batchDraftMatches(editor,cache))return;
 if(cache&&(!cache.complete&&cache.status!=="retryable"||cache.status==="send-attempted"))return;
 if(cache?.status==="staged"&&lastView.dryRun)return;
 if(!cache){
  const journal=await browser.runtime.sendMessage({type:"geminova:mcp-seen",identity:found.identity});
  if(journal?.seen!==false){autoAttempted.add(found.identity);return;}
 }
 if(!mcpGate.allows(rawObservation()))return;
 autoAttempted.add(found.identity);
 void runMcpBatch(found,{automatic:true}).then(async result=>{
  if(result.ok)return;
  hud?.notice(result.reason||"Automatic MCP batch held.");
  const saved=await batchCache(found.identity),retries=autoRetries.get(found.identity)||0;
  if(saved?.status==="retryable"&&retries<2){
   autoRetries.set(found.identity,retries+1);
   setTimeout(()=>autoAttempted.delete(found.identity),1000*(retries+1));
  }
 }).catch(()=>hud?.notice("Automatic MCP batch stopped. Check the cache."));
}
async function tick(command="tick"){
 if(working||attaching)return {busy:true};working=true;
 try{
  const {raw,safe,expectedDigest}=await observation();
  hudState=raw.state;
  const answer=await browser.runtime.sendMessage({type:"geminova:tick",observation:safe,command,expectedDigest,expectedText});
  if(answer?.view){
   lastView=answer.view;expectedText=lastView.continuationText;
   if(!lastView.armed)mcpGate.disarm();
   else if(command==="arm"||!mcpGate.isArmed()){
    mcpGate.arm(raw);autoFound="";autoProposal=null;hud?.resetMcp();
   }else mcpGate.observe(raw);
   if(["click-attempted","enter-attempted"].includes(lastDispatch)&&lastView.acknowledged){
    lastDispatch="acknowledged";hud?.notice("Submission acknowledged.");
   }
  }
  if(answer?.send){
   // Recheck arming after reservation; if disarmed or stale, hold the reservation.
   const stored=(await browser.storage.local.get("geminovaContinuationV1")).geminovaContinuationV1;
   if(stored?.armed&&stored.journal?.[answer.identity]?.status==="reserved"&&stored.continuationText===answer.text){
    const sent=await submit(answer,raw);
    if(sent==="staged"){
     await browser.runtime.sendMessage({type:"geminova:dry-run-staged",identity:answer.identity});
     hud?.notice("Dry run: Continue staged, never sent.");
    }else if(!sent){
     await browser.runtime.sendMessage({type:"geminova:dispatch-not-attempted",identity:answer.identity});
     hud?.notice("Send held: "+lastDispatch+". Check the draft.");
    }else hud?.notice("Submission attempted. Waiting for Gemini.");
   }
  }
  if(!answer?.send&&command==="tick")await discoverMcp(raw);
  return {state:raw.state,reason:raw.stateReason,view:lastView};
 }catch{return {state:"unknown",reason:"continuation-adapter-error",view:lastView};}
 finally{working=false;hud?.update(lastView,hudState);}
}
browser.runtime.onMessage.addListener((m,sender)=>{
 if(sender.id!==browser.runtime.id||sender.tab)return undefined;
 if(m?.type==="geminova:proposal")return proposal({prepare:m.prepare===true});
 if(m?.type==="geminova:run-batch")return runMcpBatch(m.selected);
 if(m?.type==="geminova:snapshot")return Promise.resolve({ ...snapshot(document,location),view:lastView,attachment:lastAttachment,attaching});
 if(m?.type==="geminova:force-attach")return forceAttach();
 if(m?.type==="geminova:command"&&["arm","disarm","resume","cancel","reset"].includes(m.command))return tick(m.command);
 return undefined;
});
async function hudCommand(command){
 if(batchBusy&&["disarm","cancel"].includes(command))batchCancelled=true;
 if(command==="disarm"){
  mcpGate.disarm();hud?.resetMcp("Disarmed.");
  lastView=await browser.runtime.sendMessage({type:"geminova:page-disarm"});
  hud?.update(lastView,hudState);return {};
 }
 for(let i=0;working&&i<40;i++)await new Promise(r=>setTimeout(r,50));
 return tick(command);
}
hud=mountHud({command:hudCommand,attach:()=>batchBusy?Promise.resolve({ok:false,reason:"batch-busy"}):forceAttach(),proposal,runBatch:runMcpBatch,batchCache,clearBatch,
 diagnostics:()=>({state:hudState,decision:lastView?.reason||null,...composerDiagnostics(document),
  turns:rawObservation().count,latest:rawObservation().latest,marker:rawObservation().marker.kind,lastDispatch,
  draftPresent:!!resolveComposer(document)&&!!composerText(resolveComposer(document)).trim(),
  attachmentPresent:composerHasAttachments(document),fileInputCount:composerFiles(document).length,
  fileInputs:fileInputDiagnostics(document),
  lastAttachmentReason:lastAttachment?.reason||null,lastTransport:lastAttachment?.transport||null,
  signalReason:snapshot(document,location).reason}),
 message:m=>browser.runtime.sendMessage(m),refresh:()=>tick()});
void tick();setInterval(()=>{void tick();},1000);

