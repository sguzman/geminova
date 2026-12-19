"use strict";
function buttonMeaning(button) {
 const attrs=["aria-label","title","data-test-id","data-testid","class"].map(k=>button.getAttribute(k)||"");
 const icon=button.querySelector("mat-icon, [data-icon], svg[aria-label], svg title");
 if(icon)attrs.push(icon.getAttribute("fonticon")||icon.getAttribute("data-icon")||icon.getAttribute("aria-label")||icon.textContent||"");
 return attrs.join(" ").toLowerCase();
}
function sendMeaning(label) {
 return /(?:^|[\s_-])(?:send(?: message| prompt|-button)?|arrow[_ -]?up(?:ward)?|north)(?:$|[\s_-])/.test(label);
}
function excludedButton(label) {
 return /(?:microphone|voice|mic\b|upload|attach|add files|menu|model|settings|stop|cancel|regenerate|copy|feedback|clear|remove|dismiss|expand|share)/.test(label);
}
function buttonEnabled(b){return !!b&&!b.disabled&&b.getAttribute("aria-disabled")!=="true";}
function nearbyButtons(editor) {
 const er=editor.getBoundingClientRect(),found=new Set();let scope=editor.parentElement;
 for(let depth=0;scope&&depth<16&&!scope.matches("body,html");depth++,scope=scope.parentElement){
  for(const b of allVisible(scope,"button")){
   if(b.closest(selectors.assistant+","+selectors.user)||b.hasAttribute("aria-haspopup")||b.hasAttribute("aria-expanded"))continue;
   const r=b.getBoundingClientRect(),x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;
   if(x>=er.left&&x<=er.right+120&&y>=er.top-70&&y<=er.bottom+120)found.add(b);
  }
  if(scope.matches("main"))break;
 }
 return [...found];
}
function buttonSignature(b){return buttonMeaning(b)+"|"+b.innerHTML+"|"+String(buttonEnabled(b));}
function captureSendControls(editor){
 return new Map(nearbyButtons(editor).map(b=>[b,{signature:buttonSignature(b),enabled:buttonEnabled(b)}]));
}
function chooseSendControl(candidates,before,nearRight=new Set(candidates)) {
 const eligible=candidates.filter(b=>buttonEnabled(b)&&!excludedButton(buttonMeaning(b)));
 const explicit=eligible.filter(b=>sendMeaning(buttonMeaning(b))||b.getAttribute("type")==="submit");
 if(explicit.length===1)return explicit[0];
 if(explicit.length>1)return null;
 const changed=eligible.filter(b=>{
  if(!nearRight.has(b)||b.textContent?.trim())return false;
  const old=before.get(b);
  return !old||!old.enabled||old.signature!==buttonSignature(b);
 });
 return changed.length===1?changed[0]:null;
}
// Gemini can place the send button outside the editor's rectangle after a
// long draft expands. Match explicit send controls within the composer area.
function sharesComposerArea(editor,button){
 const ancestors=new Set();let n=editor;
 for(let i=0;n&&i<48&&!n.matches?.("body,html");i++,n=n.parentElement||n.getRootNode?.().host)ancestors.add(n);
 n=button;
 for(let i=0;n&&i<48&&!n.matches?.("body,html");i++,n=n.parentElement||n.getRootNode?.().host){
  if(ancestors.has(n))return true;
 }
 return false;
}
function resolveSendControl(editor,before){
 if(!editor)return null;
 const explicit=allVisible(document,selectors.send).filter(b=>buttonEnabled(b)&&
  !b.closest(selectors.assistant+","+selectors.user)&&sharesComposerArea(editor,b));
 if(explicit.length===1)return explicit[0];
 if(explicit.length>1)return null;
 const named=allVisible(document,"button").filter(b=>buttonEnabled(b)&&
  !b.closest(selectors.assistant+","+selectors.user)&&!excludedButton(buttonMeaning(b))&&
  sendMeaning(buttonMeaning(b))&&sharesComposerArea(editor,b));
 if(named.length===1)return named[0];
 if(named.length>1)return null;
 const buttons=nearbyButtons(editor),r=editor.getBoundingClientRect();
 const nearRight=new Set(buttons.filter(b=>{const q=b.getBoundingClientRect();return (q.left+q.right)/2>=r.right-80;}));
 return chooseSendControl(buttons,before,nearRight);
}
function dispatchGuard(current,expected,manual,initialManual,draft){
 if(current.conversation!==expected.conversation)return "conversation-changed";
 if(current.count!==expected.count||current.text!==expected.text||current.latest!=="assistant")return "response-changed";
 if(manual!==initialManual)return "user-interaction";
 if(draft!==expected.textToSend)return "draft-changed";
 return null;
}
if(typeof module!=="undefined")module.exports={sendMeaning,excludedButton,chooseSendControl,sharesComposerArea,dispatchGuard};
