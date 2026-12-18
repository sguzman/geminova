"use strict";
const documentId=crypto.randomUUID();
let manual=0,working=false,internalEdit=false,expectedText="Continue",defaultSeconds=300,lastView=null,hud=null,hudState="unknown";
const attachmentSelector='input[type="file"], [data-test-id*="attachment"], [data-test-id*="file-chip"], .attachment-chip, .file-chip, [aria-label^="Remove file"], [aria-label^="Remove attachment"]';
for(const type of ["input","paste","drop","change","click","keydown"])document.addEventListener(type,e=>{
 if(!e.isTrusted||internalEdit||e.composedPath().includes(hud?.host))return;
 const target=e.target;
 if(target?.closest?.(selectors.composer+","+selectors.send+","+attachmentSelector)||type==="paste"||type==="drop")manual++;
},true);
function rawObservation(){
 const s=snapshot(document,location),e=s.evidence;
 const path=location.pathname.replace(/\/$/,"");
 const conversation=/^\/app\/[A-Za-z0-9_-]+$/.test(path)?path:null;
 const turns=topLevel(allVisible(document,selectors.assistant+","+selectors.user),selectors.assistant+","+selectors.user);
 const last=turns.at(-1),prior=turns.at(-2);
 const assistant=last?.matches(selectors.assistant);
 const bodyCandidates=assistant?topLevel(allVisible(last,"message-content, .markdown"),"message-content, .markdown"):[];
 const body=bodyCandidates.length===1?bodyCandidates[0]:null;
 const text=body?.innerText?.trimEnd()||"";
 let terminal=body;
 while(terminal){const children=Array.from(terminal.children).filter(n=>visible(n)&&n.innerText?.trim());if(!children.length)break;terminal=children.at(-1);}
 const standalone=!!terminal&&standaloneRenderedMarker(text,terminal.innerText)&&!terminal.closest("pre,code,blockquote,li,table,details");
 const marker=standalone?parseMarker(text,defaultSeconds):{kind:"hold",reason:"no-standalone-rendered-marker"};
 if(assistant&&requestsIn(last).length){marker.kind="hold";marker.reason="tool-request-awaiting-review";}
 if(standalone&&text.trimEnd().endsWith("[[WAITING]]"))marker.defaultWait=true;
 const userText=n=>{if(!n?.matches(selectors.user))return "";const nodes=topLevel(allVisible(n,"user-query-content, .query-text"),"user-query-content, .query-text");return nodes.length===1?nodes[0].innerText.trim():(n.innerText||"").trim();};
 const editor=allVisible(document,selectors.composer);
 const attachments=attaching||composerHasAttachments(document);
 const unsafeEditor=editor.length!==1||!!editor[0]?.querySelector("img,video,audio,[contenteditable=false]");
 const ready=e.composer===true&&e.send===true&&e.draft===false&&!attachments&&!unsafeEditor;
 return {conversation,document:documentId,count:turns.length,latest:e.latest,state:s.state,marker,draft:e.draft,attachment:attachments||unsafeEditor,ready,manual,text,user:userText(last),previousUser:userText(prior),responseId:last?.getAttribute("data-response-id")||last?.id||"",stateReason:s.reason};
}
async function hash(text){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");}
async function observation(){
 const raw=rawObservation();
 const [identity,userDigest,previousUserDigest,expectedDigest]=await Promise.all([raw.conversation&&raw.latest==="assistant"&&raw.text&&raw.previousUser?hash(JSON.stringify([raw.conversation,raw.count,raw.previousUser,raw.text])):null,hash(raw.user),hash(raw.previousUser),hash(expectedText)]);
 const {text,user,previousUser,responseId,...safe}=raw;
 return {raw,expectedDigest,safe:{...safe,identity,userDigest,previousUserDigest}};
}
function unchanged(a,b){return a.conversation===b.conversation&&a.count===b.count&&a.latest===b.latest&&a.state===b.state&&a.manual===b.manual&&a.text===b.text&&a.previousUser===b.previousUser&&a.ready===b.ready&&a.draft===b.draft&&a.attachment===b.attachment;}
function submit(grant,before){
 const now=rawObservation();
 if(!unchanged(before,now)||now.state!=="completed"||!now.ready||now.conversation!==grant.conversation||!["continue","wait"].includes(now.marker.kind))return false;
 const editors=allVisible(document,selectors.composer);if(editors.length!==1)return false;
 const editor=editors[0];editor.focus();
 if(rawObservation().manual!==before.manual||rawObservation().draft!==false)return false;
 // Browser editing API preserves the site's input pipeline. Do not synthesize Enter or retry.
 let inserted=false;internalEdit=true;try{inserted=document.execCommand("insertText",false,grant.text);}finally{internalEdit=false;}if(!inserted)return false;
 const buttons=allVisible(document,selectors.send);
 if(location.pathname.replace(/\/$/,"")!==grant.conversation||manual!==before.manual||editor.innerText.trim()!==grant.text||buttons.length!==1||buttons[0].disabled||buttons[0].getAttribute("aria-disabled")==="true"||allVisible(document,selectors.stop).length||allVisible(document,selectors.alert).length)return false;
 buttons[0].click();return true;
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
   if(stored?.armed&&stored.journal?.[answer.identity]?.status==="reserved"&&stored.continuationText===answer.text)submit(answer,raw);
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
 message:m=>browser.runtime.sendMessage(m),refresh:()=>tick()});
void tick();setInterval(()=>{void tick();},1000);

