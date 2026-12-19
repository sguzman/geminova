"use strict";
function fileSpec(text,now,nonce,maxBytes=8*1024*1024){
 if(typeof text!=="string"||!text.length||!text.trim())return {ok:false,reason:"empty-clipboard"};
 const bytes=new TextEncoder().encode(text).length;
 if(bytes>maxBytes)return {ok:false,reason:"clipboard-too-large",bytes};
 if(!/^[a-f0-9]{8,32}$/.test(nonce))return {ok:false,reason:"invalid-nonce"};
 return {ok:true,name:"clipboard-"+new Date(now).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z")+"-"+nonce+".txt",bytes,type:"text/plain"};
}

function acceptsText(accept){return !accept||accept.split(",").map(s=>s.trim().toLowerCase()).some(s=>[".txt","text/plain","text/*","*/*"].includes(s));}

function selectTransport(inputs){
 const eligible=inputs.filter(x=>!x.disabled&&!x.occupied&&acceptsText(x.accept));
 const named=eligible.filter(x=>x.name==="Filedata"&&(x.distance===undefined||x.distance<=48));
 const available=eligible.filter(x=>x.distance===undefined||x.distance<=12);
 const pool=named.length?named:available;
 if(pool.length===1)return {kind:"input",index:pool[0].index};
 if(pool.length>1&&pool.every(x=>Number.isFinite(x.distance))){
  const sorted=[...pool].sort((a,b)=>a.distance-b.distance);
  if(sorted[1].distance-sorted[0].distance>=2)return {kind:"input",index:sorted[0].index};
 }
 // A file drop avoids ambiguous input assignment.
 return {kind:"drop-file"};
}
function composedParent(n){return n?.parentElement||n?.getRootNode?.().host||null;}
function treeDistance(a,b){
 const ancestors=new Map();let n=a,d=0;
 while(n&&d<48){ancestors.set(n,d++);n=composedParent(n);}
 n=b;d=0;
 while(n&&d<48){if(ancestors.has(n))return d+ancestors.get(n);n=composedParent(n);d++;}
 return Infinity;
}
// File inputs may be hidden inside Gemini's component shadow roots.
function uploadFileInputs(doc){
 const roots=[doc],found=[],seen=new Set();let budget=30000;
 for(let i=0;i<roots.length&&budget>0;i++){
  const root=roots[i];
  for(const input of root.querySelectorAll('input[type="file"]')){
   let n=input,history=false;
   while(n){if(n.matches?.(selectors.assistant+","+selectors.user)){history=true;break;}n=composedParent(n);}
   if(!history&&!seen.has(input)){seen.add(input);found.push(input);}
  }
  const nodes=root.querySelectorAll("*");budget-=nodes.length;
  if(budget<0)break;
  for(const node of nodes){let shadow;try{shadow=node.openOrClosedShadowRoot||node.shadowRoot;}catch{}
   if(shadow)roots.push(shadow);
  }
 }
 return found;
}
function fileInputDiagnostics(doc){
 const editor=resolveComposer(doc);
 return composerFiles(doc).map(n=>({disabled:!!n.disabled,multiple:!!n.multiple,
  namedFiledata:n.name==="Filedata",acceptsText:acceptsText(n.accept),
  distance:editor&&Number.isFinite(treeDistance(editor,n))?treeDistance(editor,n):null}));
}

function checkAttachment(e){if(!e.sameComposer||e.blocked||e.draftChanged)return "interrupted";if(e.filenameVisible&&!e.busy)return "attached";return e.expired?"unconfirmed":"pending";}

const attachmentChipSelector='[data-test-id*="attachment"], [data-test-id*="file-chip"], .attachment-chip, .file-chip, [aria-label^="Remove file"], [aria-label^="Remove attachment"], [class*="attachment"], [class*="file-chip"], [class*="file-preview"]';
function outsideHistory(n){return !n.closest(selectors.assistant+","+selectors.user);}
function composerFiles(doc){return Array.from(doc.querySelectorAll('input[type="file"]')).filter(outsideHistory);}
function composerHasAttachments(doc){
 // Do not treat the ordinary Add files/attachment button as an attached file.
 const chips='[data-test-id*="file-chip"], [data-test-id*="attachment-chip"], .attachment-chip, .file-chip, [class*="file-chip"], [class*="file-preview"], [aria-label^="Remove file"], [aria-label^="Remove attachment"]';
 return composerFiles(doc).some(n=>n.files?.length>0)||allVisible(doc,chips).filter(outsideHistory).length>0;
}
function editorForAttachment(){return resolveComposer(document);}
function attachmentEvidence(filename,editor,path,draft,deadline){
 // Gemini may replace the editor while displaying the upload chip.
 const active=editorForAttachment();
 const sameComposer=!!active&&(active===editor||!editor.isConnected)&&location.pathname===path;
 const roots=allVisible(document,attachmentChipSelector+", [title], [aria-label]").filter(outsideHistory);
 const exact=n=>[n.getAttribute("title"),n.getAttribute("aria-label"),n.innerText?.trim()].some(v=>v===filename||v==="Remove "+filename||v==="Remove file "+filename||v==="Remove attachment "+filename);
 const walker=document.createTreeWalker(document.body,4);let textNode,filenameText=false,scanned=0;
 while((textNode=walker.nextNode())&&scanned++<30000){
  const p=textNode.parentElement;
  if(textNode.nodeValue?.trim()===filename&&p&&visible(p)&&outsideHistory(p)&&!p.closest("[contenteditable],textarea")){filenameText=true;break;}
 }
 const filenameVisible=roots.some(exact)||filenameText;
 const busy=roots.some(n=>exact(n)&&(n.getAttribute("aria-busy")==="true"||!!n.closest('[aria-busy="true"]')||allVisible(n,'[role="progressbar"], [aria-busy="true"]').length>0))||allVisible(document,'[role="progressbar"], [aria-busy="true"]').some(n=>outsideHistory(n)&&!!n.closest(attachmentChipSelector));
 return {sameComposer,filenameVisible,busy,blocked:allVisible(document,selectors.alert).length>0||allVisible(document,selectors.stop).length>0,draftChanged:!active||composerText(active)!==draft,expired:Date.now()>=deadline};
}
// Use the content script's clean DOM constructors first. Firefox wraps page
// objects in a separate realm, so page constructors cannot safely consume
// content-script arrays and dictionaries directly.
function makeAttachmentTransfer(text,spec){
 try{
  const file=new File([text],spec.name,{type:spec.type});
  const transfer=new DataTransfer();transfer.items.add(file);
  if(transfer.files?.[0]?.name===spec.name)return transfer;
 }catch{}
 // Firefox can clone constructor arguments into the page when native
 // construction is unavailable. This fallback runs before any event is sent.
 if(typeof cloneInto==="function"&&window.wrappedJSObject){
  const page=window.wrappedJSObject;
  const file=new page.File(cloneInto([text],window),spec.name,cloneInto({type:spec.type},window));
  const transfer=new page.DataTransfer();transfer.items.add(file);
  if(transfer.files?.[0]?.name===spec.name)return transfer;
 }
 throw new Error("File transfer unavailable");
}
function attachmentFailure(step,error){
 const name=["TypeError","ReferenceError","SecurityError","NotAllowedError","InvalidStateError","PermissionDeniedError"].includes(error?.name)?error.name:"Error";
 return {ok:false,reason:step+"-"+name};
}
function assignTransferToInput(input,dt){
 const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"files")?.set;
 if(!setter)return false;
 setter.call(input,dt.files);
 if(input.files?.length!==1||input.files[0].name!==dt.files[0].name)return false;
 input.dispatchEvent(new Event("input",{bubbles:true,composed:true}));
 input.dispatchEvent(new Event("change",{bubbles:true,composed:true}));
 return true;
}
function controlLabel(n){
 return (n.getAttribute("aria-label")||n.getAttribute("title")||n.innerText||"").trim().toLowerCase().replace(/\s+/g," ");
}
function uniqueControl(nodes,labels){
 const matches=nodes.filter(n=>labels.includes(controlLabel(n)));
 return matches.length===1?matches[0]:null;
}
// Open Gemini's own upload menu to expose its file input. Intercept the
// picker click only during this operation, and only for a file input.
async function tryGeminiUploadMenu(dt,editor,path,draft){
 const controls=allVisible(document,"button, [role=button]").filter(n=>
  outsideHistory(n)&&treeDistance(editor,n)<=20&&!n.disabled);
 const add=uniqueControl(controls,["add files","add file","add attachments","add attachment","open upload file menu","open upload files menu","upload and more","add files and more"]);
 if(!add)return {attempted:false};
 let attempted=false,failed=false;
 const intercept=e=>{
  if(e.isTrusted)return;
  const input=e.composedPath().find(n=>n?.tagName==="INPUT"&&n.type==="file");
  if(!input||input.disabled||!acceptsText(input.accept))return;
  e.preventDefault();e.stopImmediatePropagation();attempted=true;
  queueMicrotask(()=>{try{if(!assignTransferToInput(input,dt))failed=true;}catch{failed=true;}});
 };
 window.addEventListener("click",intercept,true);
 try{
  add.click();
  for(let i=0;i<8;i++){
   await new Promise(r=>setTimeout(r,100));
   const active=resolveComposer(document);
   if(!active||location.pathname!==path||composerText(active)!==draft)return {attempted:true,failed:true};
   const inputs=uploadFileInputs(document);
   const pick=selectTransport(inputs.map((n,index)=>({index,disabled:n.disabled,occupied:!!n.files?.length,
    accept:n.accept,name:n.name,distance:treeDistance(active,n)})));
   if(pick.kind==="input"&&assignTransferToInput(inputs[pick.index],dt))return {attempted:true};
   const options=allVisible(document,'[role="menuitem"], [role="menu"] button, [role="menu"] [role="button"]');
   const upload=uniqueControl(options,["upload files","upload file","upload from computer","upload from device"]);
   if(upload){
    upload.click();
    await new Promise(r=>setTimeout(r,100));
    return {attempted:true,failed:failed||!attempted};
   }
  }
  return {attempted:false};
 }catch{return {attempted:true,failed:true};}
 finally{window.removeEventListener("click",intercept,true);}
}
// Upload once using a file-only transport. The caller owns the attachment lock.
async function uploadTextAttachment(text,spec,editor,path,draft){
 let step="select-input";
 try{
  const inputs=uploadFileInputs(document);
  const transport=selectTransport(inputs.map((n,index)=>({index,disabled:n.disabled,occupied:!!n.files?.length,accept:n.accept,name:n.name,distance:treeDistance(editor,n)})));
  if(transport.kind==="hold")return {ok:false,reason:transport.reason};
  step="create-file";
  const dt=makeAttachmentTransfer(text,spec);
  if(transport.kind==="input"){
   step="assign-file";
   const input=inputs[transport.index];
   step="dispatch-input";
   if(!assignTransferToInput(input,dt))return {ok:false,reason:"file-assignment-failed"};
  }else{
   step="upload-menu";
   const menu=await tryGeminiUploadMenu(dt,editor,path,draft);
   if(menu.attempted){
    if(menu.failed)return {ok:false,reason:"upload-menu-unconfirmed"};
   }else{
    step="create-drop";
    const drop=new DragEvent("drop",{bubbles:true,cancelable:true,composed:true,dataTransfer:dt});
    if(!drop.dataTransfer?.files?.length)return {ok:false,reason:"drop-file-unavailable"};
    step="dispatch-drop";editor.dispatchEvent(drop);
   }
  }
  step="confirm-upload";
  const deadline=Date.now()+20000;
  for(;;){
   const state=checkAttachment(attachmentEvidence(spec.name,editor,path,draft,deadline));
   if(state==="attached")return {ok:true,reason:"filename-confirmed",name:spec.name,bytes:spec.bytes,transport:transport.kind};
   if(state!=="pending")return {ok:false,reason:state,name:spec.name,bytes:spec.bytes,transport:transport.kind};
   await new Promise(resolve=>setTimeout(resolve,250));
  }
 }catch(error){return attachmentFailure(step,error);}
}
let attaching=false,lastAttachment=null;
async function forceAttach(){
 if(attaching)return {ok:false,reason:"extension-busy"};
 const finish=result=>{lastAttachment=result;return result;};
 const editor=editorForAttachment(),path=location.pathname;
 if(location.origin!=="https://gemini.google.com"||!/^\/app(?:\/[^/]+)?\/?$/.test(path))return finish({ok:false,reason:"unsupported-page"});
 if(!editor)return finish({ok:false,reason:"composer-not-found-or-ambiguous"});
 if(allVisible(document,selectors.stop).length||allVisible(document,selectors.alert).length)return finish({ok:false,reason:"site-busy-or-blocked"});
 const draft=composerText(editor);attaching=true;manual++;
 // All returned diagnostics omit clipboard contents.
 try{
  for(let i=0;working&&i<30;i++)await new Promise(r=>setTimeout(r,100));
  if(working)return finish({ok:false,reason:"extension-busy"});
  let text;
  try{text=await navigator.clipboard.readText();}catch{
   const clip=await browser.runtime.sendMessage({type:"geminova:read-clipboard"}).catch(()=>null);
   if(!clip?.ok||typeof clip.text!=="string")return finish({ok:false,reason:"clipboard-read-denied"});
   text=clip.text;
  }
  const spec=fileSpec(text,Date.now(),crypto.randomUUID().replace(/-/g,"").slice(0,12));
  if(!spec.ok)return finish(spec);
  if(!editor.isConnected||editorForAttachment()!==editor||location.pathname!==path||composerText(editor)!==draft||allVisible(document,selectors.stop).length||allVisible(document,selectors.alert).length)return finish({ok:false,reason:"composer-changed"});
  return finish(await uploadTextAttachment(text,spec,editor,path,draft));
 }catch{return finish({ok:false,reason:"clipboard-or-upload-error"});}
 finally{attaching=false;manual++;}
}
