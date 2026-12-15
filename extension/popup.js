"use strict";
const state=document.getElementById("state"),reason=document.getElementById("reason");
async function refresh(){
  try{
    const [tab]=await browser.tabs.query({active:true,currentWindow:true});
    if(!Number.isInteger(tab?.id))throw Error("No active tab");
    const result=await browser.tabs.sendMessage(tab.id,{type:"geminova:snapshot"});
    state.textContent=result.state;
    reason.textContent=result.reason;
  }catch{
    state.textContent="unknown";
    reason.textContent="Open or refresh a Gemini conversation.";
  }
}
let polling=false;
async function poll(){if(polling)return;polling=true;try{await refresh();}finally{polling=false;}}
void poll();setInterval(poll,1000);
