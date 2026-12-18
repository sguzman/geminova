"use strict";
// Pure signal classification and provisional Gemini DOM adapter.
const selectors = Object.freeze({
  "composer": "[contenteditable], textarea",
  "send": "button.send-button, button[aria-label=\"Send message\"], button[aria-label=\"Send prompt\"], button[title=\"Send message\"], button[data-test-id=\"send-button\"]",
  "stop": "button.stop-button, button[aria-label=\"Stop response\"], button[aria-label=\"Stop generating\"], button[data-test-id=\"stop-button\"]",
  "assistant": "model-response, message-content, [data-message-author-role='assistant']",
  "user": "user-query, user-query-content, [data-message-author-role='user']",
  "feedback": "button[aria-label=\"Good response\"], button[aria-label=\"Bad response\"], button[data-test-id=\"good-response-button\"], button[data-test-id=\"bad-response-button\"]",
  "busy": "[aria-busy=\"true\"]",
  "alert": "[role=\"alert\"], [aria-modal=\"true\"], dialog[open]",
  "signIn": "a[href^=\"https://accounts.google.com/ServiceLogin\"], a[href^=\"https://accounts.google.com/v3/signin\"]"
});
function classify(e) {
  if (!e.supported) return {state:"unknown",reason:"unsupported-route"};
  if (e.blocked) return {state:"blocked",reason:e.blocked};
  if (e.stop || e.busy) return {state:"generating",reason:e.stop?"stop-control":"busy-indicator"};
  if (e.ambiguous) return {state:"unknown",reason:"ambiguous-controls"};
  if (!e.composer) return {state:"unknown",reason:"composer-not-ready"};
  if (e.latest==="assistant" && e.feedback && e.responseText && !e.responseBusy)
    return {state:"completed",reason:"latest-response-feedback"};
  if (e.latest==="assistant" && e.finalMarker && !e.responseBusy)
    return {state:"completed",reason:"latest-response-final-marker"};
  if (e.latest==="none") return {state:"idle",reason:"empty-conversation"};
  return {state:"unknown",reason:"no-positive-completion"};
}

function visible(node) {
  return !!node && node.isConnected !== false && node.getClientRects().length > 0 &&
    !node.closest('[hidden], [aria-hidden="true"], [inert]') &&
    !["hidden","collapse"].includes(node.ownerDocument.defaultView.getComputedStyle(node).visibility);
}

function allVisible(root,selector) {
  return Array.from(root.querySelectorAll(selector)).filter(visible);
}

function topLevel(nodes,selector) {
  return nodes.filter(n=>!n.parentElement?.closest(selector));
}

// Gemini can render a soft line break as <br> inside one paragraph.
function standaloneRenderedMarker(text, terminalText) {
  const lastLine=s=>String(s||"").trimEnd().split(/\r?\n/).at(-1)?.trim()||"";
  const marker=lastLine(text);
  return /^\[\[[^\n]+\]\]$/.test(marker)&&lastLine(terminalText)===marker;
}
function renderedResponse(last) {
  if(!last)return {text:"",standalone:false};
  const bodySelector="message-content, .markdown, .response-content";
  const bodies=last.matches(bodySelector)?[last]:topLevel(allVisible(last,bodySelector),bodySelector);
  const body=bodies.length===1?bodies[0]:null;
  const text=body?.innerText?.trimEnd()||"";
  let terminal=body;
  while(terminal){const children=Array.from(terminal.children).filter(n=>visible(n)&&n.innerText?.trim());if(!children.length)break;terminal=children.at(-1);}
  const standalone=!!terminal&&standaloneRenderedMarker(text,terminal.innerText)&&!terminal.closest("pre,code,blockquote,li,table,details");
  return {text,standalone};
}

function composerText(node) {
  return node?.tagName==="TEXTAREA"?node.value:node?.innerText||"";
}
// Prefer Gemini's rich editor. Generic textboxes must be unambiguous.
function composerCandidates(doc) {
  return allVisible(doc,selectors.composer).filter(n=>{
    const editable=n.getAttribute("contenteditable");
    const enabled=n.tagName==="TEXTAREA"||["","true","plaintext-only"].includes(editable);
    const plausible=n.tagName==="TEXTAREA"||n.getAttribute("role")==="textbox"||
      !!n.closest("rich-textarea")||!!n.classList?.contains("ql-editor");
    return enabled&&plausible&&!n.disabled&&!n.readOnly&&n.getAttribute("aria-disabled")!=="true"&&
      !n.closest(selectors.assistant+","+selectors.user+",[role='dialog'],[role='search']")&&
      !n.parentElement?.closest("[contenteditable='true'],[contenteditable='plaintext-only']")&&
      !/search/i.test((n.getAttribute("aria-label")||"")+" "+(n.getAttribute("placeholder")||""));
  }).map(node=>({node,score:node.closest("rich-textarea")?100:node.classList?.contains("ql-editor")?90:
      node.getAttribute("role")==="textbox"?50:node.tagName==="TEXTAREA"?40:30}));
}
function resolveComposer(doc) {
  const candidates=composerCandidates(doc);
  const best=Math.max(...candidates.map(c=>c.score));
  const winners=candidates.filter(c=>c.score===best);
  return winners.length===1?winners[0].node:null;
}
function sendButtons(doc) {
  return allVisible(doc,selectors.send).filter(n=>!n.closest(selectors.assistant+","+selectors.user));
}
function composerDiagnostics(doc) {
  return {candidates:composerCandidates(doc).map(({node,score})=>({tag:node.tagName,
    role:node.getAttribute("role")==="textbox"?"textbox":"other",
    editable:node.getAttribute("contenteditable")||"none",rich:!!node.closest("rich-textarea"),score})),
    resolved:!!resolveComposer(doc),sendCount:sendButtons(doc).length,stopCount:allVisible(doc,selectors.stop).length};
}

function collectEvidence(doc, loc, structure=conversationStructure(doc)) {
  const supported=loc.origin==="https://gemini.google.com" && /^\/app(?:\/[^/]+)?\/?$/.test(loc.pathname);
  if (!supported) return {supported:false};
  const editor=resolveComposer(doc), sends=sendButtons(doc);
  const stops=allVisible(doc,selectors.stop);
  const {turns,last,fallback}=structure;
  const assistant=!!fallback||!!last?.matches(selectors.assistant);
  const alert=allVisible(doc,selectors.alert).length>0;
  const login=!editor && allVisible(doc,selectors.signIn).length>0;
  const responseBusy=assistant && (last.getAttribute("aria-busy")==="true" || allVisible(last,selectors.busy).length>0);
  const response=fallback?{text:fallback.text,standalone:true}:assistant?renderedResponse(last):null;
  const finalMarker=!!response?.standalone&&/^(?:\[\[(?:CONTINUE|ALL_DONE|QA_REQUIRED|INPUT_REQUIRED|BLOCKED|CONTEXT_LIMIT|WAITING(?:: [1-9]\d*[smh])?)\]\])$/.test(response.text.split(/\r?\n/).at(-1)?.trim()||"");
  const draft=editor?!!composerText(editor).replace(/[\u200b\u200c\u200d\ufeff]/g,"").trim():null;
  return {
    supported, blocked:alert?"visible-alert-or-dialog":login?"sign-in-required":null,
    stop:stops.length>0, busy:!!responseBusy, ambiguous:(!editor&&composerCandidates(doc).length>1)||sends.length>1,
    composer:!!editor, send:sends.length===1,
    sendEnabled:sends.length===1&&!sends[0].disabled&&sends[0].getAttribute("aria-disabled")!=="true",
    latest:last?(assistant?"assistant":"user"):"none",
    feedback:assistant&&allVisible(last,selectors.feedback).length>0,
    responseText:assistant&&!!(last.innerText||"").trim(), responseBusy:!!responseBusy,finalMarker,
    draft, turnCount:fallback?.count||turns.length
  };
}

function snapshot(doc,loc,structure=conversationStructure(doc)) {
  const e=collectEvidence(doc,loc,structure);
  return {...classify(e),evidence:e};
}
