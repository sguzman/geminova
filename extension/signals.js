"use strict";
// Pure signal classification and provisional Gemini DOM adapter.
const selectors = Object.freeze({
  "composer": "rich-textarea [contenteditable=\"true\"], div.ql-editor[contenteditable=\"true\"]",
  "send": "button.send-button, button[aria-label=\"Send message\"], button[data-test-id=\"send-button\"]",
  "stop": "button.stop-button, button[aria-label=\"Stop response\"], button[aria-label=\"Stop generating\"], button[data-test-id=\"stop-button\"]",
  "assistant": "model-response",
  "user": "user-query",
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
  if (!e.composer || !e.send) return {state:"unknown",reason:"composer-not-ready"};
  if (e.latest==="assistant" && e.feedback && e.responseText && !e.responseBusy)
    return {state:"completed",reason:"latest-response-feedback"};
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

function collectEvidence(doc, loc) {
  const supported=loc.origin==="https://gemini.google.com" && /^\/app(?:\/[^/]+)?\/?$/.test(loc.pathname);
  if (!supported) return {supported:false};
  const editors=allVisible(doc,selectors.composer), sends=allVisible(doc,selectors.send);
  const stops=allVisible(doc,selectors.stop);
  const editorsReady=editors.filter(n=>n.getAttribute("contenteditable")==="true" && n.getAttribute("aria-disabled")!=="true");
  const turns=topLevel(allVisible(doc,selectors.assistant+","+selectors.user),selectors.assistant+","+selectors.user);
  const last=turns.at(-1);
  const assistant=!!last?.matches(selectors.assistant);
  const alert=allVisible(doc,selectors.alert).length>0;
  const login=!editors.length && allVisible(doc,selectors.signIn).length>0;
  const responseBusy=assistant && (last.getAttribute("aria-busy")==="true" || allVisible(last,selectors.busy).length>0);
  const draft=editorsReady.length===1?!!(editorsReady[0].innerText||"").replace(/[\u200b\u200c\u200d\ufeff]/g,"").trim():null;
  return {
    supported, blocked:alert?"visible-alert-or-dialog":login?"sign-in-required":null,
    stop:stops.length>0, busy:!!responseBusy, ambiguous:editorsReady.length>1||sends.length>1,
    composer:editorsReady.length===1, send:sends.length===1,
    sendEnabled:sends.length===1&&!sends[0].disabled&&sends[0].getAttribute("aria-disabled")!=="true",
    latest:last?(assistant?"assistant":"user"):"none",
    feedback:assistant&&allVisible(last,selectors.feedback).length>0,
    responseText:assistant&&!!(last.innerText||"").trim(), responseBusy:!!responseBusy,
    draft, turnCount:turns.length
  };
}

function snapshot(doc,loc) {
  const e=collectEvidence(doc,loc);
  return {...classify(e),evidence:e};
}
