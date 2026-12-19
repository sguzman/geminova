"use strict";
// Some Gemini layouts omit the custom elements used by the primary adapter.
function finalStatusLine(text) {
 const line=String(text||"").trimEnd().split(/\r?\n/).at(-1)?.trim()||"";
 return /^\[\[(?:CONTINUE|ALL_DONE|QA_REQUIRED|INPUT_REQUIRED|BLOCKED|CONTEXT_LIMIT|WAITING(?:: [1-9]\d*[smh])?)\]\]$/.test(line)?line:null;
}
function actionDescription(button) {
 const fields=["aria-label","title","data-test-id","data-testid"].map(k=>button.getAttribute(k)||"");
 const icon=button.querySelector("mat-icon, [data-icon]");
 if(icon)fields.push(icon.getAttribute("fonticon")||icon.getAttribute("data-icon")||icon.textContent||"");
 return fields.join(" ");
}
function responseAction(button) {return /(?:good.response|bad.response|copy.response|copy.answer|thumb.?up|thumb.?down|content.?copy|regenerate|rate.response)/i.test(actionDescription(button));}
function responseRating(button) {return /(?:good.response|bad.response|thumb.?up|thumb.?down|regenerate|rate.response)/i.test(actionDescription(button));}
function markedReplies(doc) {
 if(!doc.body||!doc.createTreeWalker)return [];
 const walker=doc.createTreeWalker(doc.body,4),found=[];
 let node,scanned=0;
 while((node=walker.nextNode())&&scanned++<30000){
  if(!node.nodeValue?.includes("[["))continue;
  const parent=node.parentElement;
  if(!parent||!visible(parent)||parent.closest("pre,code,blockquote,textarea,[contenteditable],script,style,[role='dialog'],"+selectors.user))continue;
   const marker=finalStatusLine(node.nodeValue);
   if(!marker)continue;
  let root=parent;
  for(let depth=0;root&&root!==doc.body&&depth<9;depth++,root=root.parentElement){
   if(root.matches("main,body,html")||root.querySelector("[contenteditable='true'],textarea"))break;
   const actions=allVisible(root,"button,[role='button']").filter(responseAction);
   if(!actions.some(responseRating))continue;
   // The action must follow the marker with no intervening response text.
   const action=actions.find(b=>{
    try{
     if(!(node.compareDocumentPosition(b)&4))return false;
     const r=doc.createRange();r.setStartAfter(node);r.setEndBefore(b);
     return !r.toString().trim();
    }catch{return false;}
   });
   if(!action)continue;
   try{
    const rendered=root.innerText||"",index=rendered.lastIndexOf(marker);
    if(index<0)continue;
    const text=rendered.slice(0,index+marker.length).trim();
    if(finalStatusLine(text)&&!found.some(x=>x.root===root))found.push({root,text});
   }catch{}
   break;
  }
 }
 return found;
}
function conversationStructure(doc) {
 const turns=topLevel(allVisible(doc,selectors.assistant+","+selectors.user),selectors.assistant+","+selectors.user);
 const last=turns.at(-1);
 if(last?.matches(selectors.assistant))return {turns,last,fallback:null};
 const replies=markedReplies(doc),reply=replies.at(-1);
 if(reply&&(!last||!!(last.compareDocumentPosition(reply.root)&4))){
  return {turns,last:reply.root,fallback:{text:reply.text,count:Math.max(turns.length,2*replies.length)}};
 }
 return {turns,last,fallback:null};
}
// Rating controls can identify a completed answer even when it has no status
// marker and Gemini omits its custom response elements.
function latestResponseRating(doc){
 return allVisible(doc,"button,[role='button']").filter(responseRating).at(-1)||null;
}
function newResponseRating(before,after){
 if(!after||after===before)return false;
 if(!before||before.isConnected===false)return true;
 try{return !!(before.compareDocumentPosition(after)&4);}catch{return false;}
}
if(typeof module!=="undefined")module.exports={finalStatusLine,responseAction,latestResponseRating,newResponseRating};
