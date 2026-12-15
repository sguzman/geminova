"use strict";
// G01 is read-only. No clipboard reads, network requests or composer mutation.
browser.runtime.onMessage.addListener((message,sender)=>{
  if(sender.id!==browser.runtime.id||message?.type!=="geminova:snapshot") return undefined;
  try { return Promise.resolve(snapshot(document,location)); }
  catch { return Promise.resolve({state:"unknown",reason:"adapter-exception",evidence:{}}); }
});
