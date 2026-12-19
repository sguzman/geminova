"use strict";
const storageKey="geminovaContinuationV1";
let queue=Promise.resolve();
function serial(fn){const job=queue.then(fn);queue=job.catch(()=>{});return job;}
async function readStore(){return normalizeStore((await browser.storage.local.get(storageKey))[storageKey]||initialStore());}
async function writeStore(s){await browser.storage.local.set({[storageKey]:s});}
function view(s,id){const t=s.tabs[String(id)];return {armed:s.armed,defaultWaitMs:s.defaultWaitMs,randomMaxMs:s.randomMaxMs,dryRun:s.dryRun,autoApproveMcp:s.autoApproveMcp,continuationText:s.continuationText,reason:t?.reason||"no-conversation",due:t?.pending?.due||null,marker:t?.marker||null,uncertain:!!t?.flight,acknowledged:!!t?.acknowledged};}
// Remove abandoned result files after 24 hours. The separate call journal remains.
async function pruneBatchCache(){
 const all=await browser.storage.local.get(null),cutoff=Date.now()-24*60*60*1000;
 const expired=Object.keys(all).filter(k=>k.startsWith("geminovaBatchV1:")&&
  (!Number.isFinite(all[k]?.created)||all[k].created<cutoff));
 if(expired.length)await browser.storage.local.remove(expired);
}
browser.alarms.onAlarm.addListener(a=>{if(a.name==="prune-mcp-cache")void pruneBatchCache().catch(()=>{});});
void (async()=>{
 if(!await browser.alarms.get("prune-mcp-cache"))await browser.alarms.create("prune-mcp-cache",{periodInMinutes:60});
 await pruneBatchCache();
})().catch(()=>{});
browser.runtime.onMessage.addListener((m,sender)=>{
 if(sender.id!==browser.runtime.id)return undefined;
 const page=!!sender.tab&&sender.frameId===0&&sender.url?.startsWith("https://gemini.google.com/");
 const extensionPage=!sender.tab&&sender.url?.startsWith(browser.runtime.getURL(""));
 if(m?.type==="geminova:read-clipboard"&&page)return navigator.clipboard.readText().then(text=>({ok:true,text}),()=>({ok:false}));
 if(m?.type==="geminova:dry-run-staged"&&page&&typeof m.identity==="string")return serial(async()=>{
  const s=await readStore();if(markDryRun(s,sender.tab.id,m.identity))await writeStore(s);
 });
 if(m?.type==="geminova:dispatch-not-attempted"&&page&&typeof m.identity==="string")return serial(async()=>{
  const s=await readStore();
  if(releaseUndispatched(s,sender.tab.id,m.identity))await writeStore(s);
 });
 if(m?.type==="geminova:new-chat-intent"&&page){
  let path;try{path=new URL(sender.url).pathname;}catch{return undefined;}
  if(!/^\/app\/?$/.test(path)||typeof m.document!=="string"||!Number.isSafeInteger(m.manual))return undefined;
  return serial(async()=>{
   const s=await readStore(),k=String(sender.tab.id);
   if(!s.armed)return;
   let t=s.tabs[k];
   if(!t||t.conversation!==null)t=s.tabs[k]=tabSession({document:m.document,manual:m.manual});
   t.startIntentAt=Date.now();await writeStore(s);
  });
 }
 if(m?.type==="geminova:page-disarm"&&page)return serial(async()=>{const s=await readStore();decide(s,sender.tab.id,{},Date.now(),"disarm");await writeStore(s);return view(s,sender.tab.id);});
 if(m?.type==="geminova:page-settings"&&page)return serial(async()=>{
  const s=await readStore();
  if(!validSettings(m))throw Error("Invalid settings");
  s.defaultWaitMs=m.defaultWaitMs;s.randomMaxMs=m.randomMaxMs;s.dryRun=m.dryRun;if(typeof m.autoApproveMcp==="boolean")s.autoApproveMcp=m.autoApproveMcp;s.continuationText=m.text.trim();
  for(const t of Object.values(s.tabs)){t.pending=null;t.seenActivity=false;t.stable=null;t.stableCount=0;}
  await writeStore(s);return view(s,sender.tab.id);
 });
 if(m?.type==="geminova:mcp-seen"&&page&&typeof m.identity==="string"&&/^[a-f0-9]{64}$/.test(m.identity))return serial(async()=>{
  const entries=(await browser.storage.local.get("geminovaMcpJournalV1")).geminovaMcpJournalV1||[];
  return {seen:entries.some(k=>k===m.identity||k.startsWith(m.identity+":"))};
 });
 if(m?.type==="geminova:mcp"&&extensionPage||m?.type==="geminova:page-mcp"&&page){
  if(!["list","call"].includes(m.operation)||typeof m.server!=="string"||!/^[a-zA-Z0-9_-]{1,64}$/.test(m.server))return Promise.resolve({ok:false,error:"Invalid request"});
  const request={operation:m.operation,server:m.server};
  if(m.operation==="call"){
   const tabId=page?sender.tab.id:m.tabId;
   if(typeof m.identity!=="string"||!/^[a-f0-9]{64}$/.test(m.identity)||!Number.isInteger(tabId))return Promise.resolve({ok:false,error:"Missing approval"});
   request.name=m.name;request.arguments=m.arguments;
   return (async()=>{
    const reservationResult=await serial(async()=>{
     const state=await readStore();if(!state.armed)return "disarmed";
     const proposal=await browser.tabs.sendMessage(tabId,{type:"geminova:proposal"}).catch(()=>null);
     const index=m.index===undefined?0:m.index;
     if(!Number.isInteger(index)||index<0||index>=8||!proposal?.ok||proposal.identity!==m.identity||
      JSON.stringify(proposal.requests?.[index])!==JSON.stringify({server:m.server,name:m.name,arguments:m.arguments}))return "proposal-changed";
     const key="geminovaMcpJournalV1", entries=(await browser.storage.local.get(key))[key]||[];
     const reservation=m.identity+":"+index;
     const legacy=Array.isArray(proposal.legacyIdentities)?proposal.legacyIdentities.filter(x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x)):[];
     if(entries.includes(reservation)||entries.includes(m.identity)||legacy.some(id=>entries.includes(id)||entries.some(k=>k.startsWith(id+":"))))return "already-attempted";
     entries.push(reservation);await browser.storage.local.set({[key]:entries.slice(-200)});return "reserved";
    });
    if(reservationResult!=="reserved")return {ok:false,notStarted:true,code:reservationResult,error:
     reservationResult==="already-attempted"?"This call was already attempted. Check the previous result.":
     reservationResult==="disarmed"?"Geminova is disarmed.":"The proposal changed before the tool ran."};
    // A failed transport may still have executed the tool. Keep the reservation.
    return await browser.runtime.sendNativeMessage("io.geminova.mcp",request).catch(()=>({ok:false,error:"Outcome uncertain; check the local tool"}));
   })().catch(()=>({ok:false,error:"Local bridge unavailable"}));
  }
  return browser.runtime.sendNativeMessage("io.geminova.mcp",request).catch(()=>({ok:false,error:"Local bridge unavailable"}));
 }
 if(m?.type==="geminova:tick"&&sender.tab&&sender.frameId===0&&sender.url?.startsWith("https://gemini.google.com/")){
  return serial(async()=>{
   const s=await readStore(),o=m.observation;
   if(!o||typeof o.document!=="string")return {send:false};
   // Use only the trusted extension's configured text/interval, not model-supplied settings.
   if(o.marker?.defaultWait===true)o.marker.seconds=0;
   o.userTextMatch=o.userDigest===m.expectedDigest&&m.expectedText===s.continuationText;
   o.previousUserTextMatch=o.previousUserDigest===m.expectedDigest&&m.expectedText===s.continuationText;
   const command=["arm","disarm","resume","cancel","reset"].includes(m.command)?m.command:"tick";
   const result=decide(s,sender.tab.id,o,Date.now(),command);
   await writeStore(s); // no grant until durable reservation completes
   return {...result,view:view(s,sender.tab.id)};
  });
 }
 if(sender.tab||!sender.url?.startsWith(browser.runtime.getURL("")))return undefined;
 if(m?.type==="geminova:view")return serial(async()=>view(await readStore(),m.tabId));
 if(m?.type==="geminova:settings")return serial(async()=>{
  const s=await readStore();
  if(!validSettings(m))throw Error("Invalid settings");
  s.defaultWaitMs=m.defaultWaitMs;s.randomMaxMs=m.randomMaxMs;s.dryRun=m.dryRun;if(typeof m.autoApproveMcp==="boolean")s.autoApproveMcp=m.autoApproveMcp;s.continuationText=m.text.trim();
  for(const t of Object.values(s.tabs)){t.pending=null;t.seenActivity=false;t.stable=null;t.stableCount=0;}
  await writeStore(s);return view(s,m.tabId);
 });
 if(m?.type==="geminova:global-disarm")return serial(async()=>{const s=await readStore();decide(s,m.tabId,{},Date.now(),"disarm");await writeStore(s);return view(s,m.tabId);});
 return undefined;
});
browser.tabs.onRemoved.addListener(id=>{void serial(async()=>{const s=await readStore();delete s.tabs[String(id)];await writeStore(s);}).catch(()=>{});});
browser.tabs.onUpdated.addListener((id,change)=>{if(!change.url)return;void serial(async()=>{const s=await readStore(),t=s.tabs[String(id)];if(!t)return;let path=null;try{const u=new URL(change.url);if(u.origin==="https://gemini.google.com")path=u.pathname.replace(/\/$/,"");}catch{}if(t.conversation===null&&/^\/app\/[A-Za-z0-9_-]+$/.test(path||""))return;if(path!==t.conversation){delete s.tabs[String(id)];await writeStore(s);}}).catch(()=>{});});

browser.commands.onCommand.addListener(async command=>{
 if(command!=="force-attach")return;
 try{
  const [tab]=await browser.tabs.query({active:true,currentWindow:true});
  if(!Number.isInteger(tab?.id))return;
  const result=await browser.tabs.sendMessage(tab.id,{type:"geminova:force-attach"});
  await browser.action.setBadgeText({tabId:tab.id,text:result?.ok?"OK":"!"});
  await browser.action.setBadgeBackgroundColor({tabId:tab.id,color:result?.ok?"#16774a":"#a15c0a"});
 }catch{}
});

