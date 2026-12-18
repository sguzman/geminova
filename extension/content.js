"use strict";
const documentId=crypto.randomUUID();
let manual=0,working=false,internalEdit=false,expectedText="Continue",defaultSeconds=300,lastView=null,hud=null,hudState="unknown",lastSentText="",lastDispatch=null;
const attachmentSelector='input[type="file"], [data-test-id*="attachment"], [data-test-id*="file-chip"], .attachment-chip, .file-chip, [aria-label^="Remove file"], [aria-label^="Remove attachment"]';
for(const type of ["input","paste","drop","change","click","keydown"])document.addEventListener(type,e=>{
 if(!e.isTrusted||internalEdit||e.composedPath().includes(hud?.host))return;
 const target=e.target;
 const editor=resolveComposer(document);
 const sending=editor&&((type==="click"&&!!target?.closest?.(selectors.send))||
  (type==="keydown"&&e.key==="Enter"&&!e.shiftKey&&!e.isComposing&&!!target?.closest?.(selectors.composer)));
 if(sending&&composerText(editor).trim()){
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
 if(standalone&&text.trimEnd().endsWith("[[WAITING]]"))marker.defaultWait=true;
 const userText=n=>{if(!n?.matches(selectors.user))return "";const nodes=topLevel(allVisible(n,"user-query-content, .query-text"),"user-query-content, .query-text");return nodes.length===1?nodes[0].innerText.trim():(n.innerText||"").trim();};
 const editor=resolveComposer(document);
 const attachments=attaching||composerHasAttachments(document);
 const unsafeEditor=!editor||!!editor.querySelector("img,video,audio,[contenteditable=false]");
 const ready=e.composer===true&&e.draft===false&&!attachments&&!unsafeEditor;
 return {conversation,document:documentId,count:fallback?.count||turns.length,latest:e.latest,state:s.state,marker,draft:e.draft,attachment:attachments||unsafeEditor,ready,manual,text,user:userText(last),previousUser:fallback?(lastSentText||"observed-user-turn"):userText(prior),responseId:last?.getAttribute("data-response-id")||last?.id||"",stateReason:s.reason};
}
async function hash(text){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");}
async function observation(){
 const raw=rawObservation();
 const [identity,userDigest,previousUserDigest,expectedDigest]=await Promise.all([raw.conversation&&raw.latest==="assistant"&&raw.text&&raw.previousUser?hash(JSON.stringify([raw.conversation,raw.count,raw.previousUser,raw.text])):null,hash(raw.user),hash(raw.previousUser),hash(expectedText)]);
 const {text,user,previousUser,responseId,...safe}=raw;
 return {raw,expectedDigest,safe:{...safe,identity,userDigest,previousUserDigest}};
}
function unchanged(a,b){return a.conversation===b.conversation&&a.count===b.count&&a.latest===b.latest&&a.state===b.state&&a.manual===b.manual&&a.text===b.text&&a.previousUser===b.previousUser&&a.ready===b.ready&&a.draft===b.draft&&a.attachment===b.attachment;}
async function submit(grant,before){
 lastDispatch="preflight-held";
 if(attaching)return false;
 const now=rawObservation();
 if(!unchanged(before,now)||now.state!=="completed"||!now.ready||now.conversation!==grant.conversation||!["continue","wait"].includes(now.marker.kind))return false;
 const editor=resolveComposer(document);if(!editor)return false;
 editor.focus();
 if(rawObservation().manual!==before.manual||rawObservation().draft!==false)return false;
 const controls=captureSendControls(editor);
 // Browser editing API preserves the site's input pipeline. Do not synthesize Enter or retry.
 let inserted=false;internalEdit=true;try{inserted=document.execCommand("insertText",false,grant.text);}finally{internalEdit=false;}if(!inserted)return false;
 lastDispatch="draft-inserted";
 // Gemini may only render the send button after processing the inserted draft.
 for(let i=0;i<15;i++){
  const now=rawObservation(),button=resolveSendControl(editor,controls);
  if(now.conversation!==grant.conversation||now.count!==before.count||now.text!==before.text||
   now.latest!=="assistant"||manual!==before.manual||resolveComposer(document)!==editor||
   composerText(editor).trim()!==grant.text||allVisible(document,selectors.stop).length||allVisible(document,selectors.alert).length)return false;
  if(button){
   const store=(await browser.storage.local.get("geminovaContinuationV1")).geminovaContinuationV1;
   const current=rawObservation();
   if(attaching||!store?.armed||store.journal?.[grant.identity]?.status!=="reserved"||
    current.text!==before.text||current.count!==before.count||current.latest!=="assistant"||
    manual!==before.manual||location.pathname.replace(/\/$/,"")!==grant.conversation||
    resolveComposer(document)!==editor||composerText(editor).trim()!==grant.text||
    resolveSendControl(editor,controls)!==button||!buttonEnabled(button)||
    allVisible(document,selectors.stop).length||allVisible(document,selectors.alert).length)return false;
   lastSentText=grant.text;lastDispatch="clicked";button.click();return true;
  }
  await new Promise(r=>setTimeout(r,100));
 }
 lastDispatch="send-control-not-found";return false;
}
async function tick(command="tick"){
 if(working||attaching)return {busy:true};working=true;
 try{
  const {raw,safe,expectedDigest}=await observation();
  hudState=raw.state;
  const answer=await browser.runtime.sendMessage({type:"geminova:tick",observation:safe,command,expectedDigest,expectedText});
  if(answer?.view){lastView=answer.view;expectedText=lastView.continuationText;defaultSeconds=lastView.defaultSeconds;}
  if(answer?.send){
   // Recheck arming after reservation; if disarmed or stale, hold the reservation.
   const stored=(await browser.storage.local.get("geminovaContinuationV1")).geminovaContinuationV1;
   if(stored?.armed&&stored.journal?.[answer.identity]?.status==="reserved"&&stored.continuationText===answer.text){
    const sent=await submit(answer,raw);
    if(!sent&&["draft-inserted","send-control-not-found"].includes(lastDispatch))hud?.notice("Send held. Check the draft before sending manually.");
   }
  }
  return {state:raw.state,reason:raw.stateReason,view:lastView};
 }catch{return {state:"unknown",reason:"continuation-adapter-error",view:lastView};}
 finally{working=false;hud?.update(lastView,hudState);}
}
browser.runtime.onMessage.addListener((m,sender)=>{
 if(sender.id!==browser.runtime.id||sender.tab)return undefined;
 if(m?.type==="geminova:proposal")return proposal();
 if(m?.type==="geminova:stage")return stageResult(m);
 if(m?.type==="geminova:snapshot")return Promise.resolve({ ...snapshot(document,location),view:lastView,attachment:lastAttachment,attaching});
 if(m?.type==="geminova:force-attach")return forceAttach();
 if(m?.type==="geminova:command"&&["arm","disarm","resume","cancel","reset"].includes(m.command))return tick(m.command);
 return undefined;
});
async function hudCommand(command){
 if(command==="disarm"){
  lastView=await browser.runtime.sendMessage({type:"geminova:page-disarm"});
  hud?.update(lastView,hudState);return {};
 }
 for(let i=0;working&&i<40;i++)await new Promise(r=>setTimeout(r,50));
 return tick(command);
}
hud=mountHud({command:hudCommand,attach:forceAttach,proposal,stage:stageResult,
 diagnostics:()=>({state:hudState,decision:lastView?.reason||null,...composerDiagnostics(document),
  turns:rawObservation().count,latest:rawObservation().latest,marker:rawObservation().marker.kind,lastDispatch,
  draftPresent:!!resolveComposer(document)&&!!composerText(resolveComposer(document)).trim(),
  attachmentPresent:composerHasAttachments(document),fileInputCount:composerFiles(document).length,
  fileInputs:fileInputDiagnostics(document),
  lastAttachmentReason:lastAttachment?.reason||null,lastTransport:lastAttachment?.transport||null,
  signalReason:snapshot(document,location).reason}),
 message:m=>browser.runtime.sendMessage(m),refresh:()=>tick()});
void tick();setInterval(()=>{void tick();},1000);

