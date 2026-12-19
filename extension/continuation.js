"use strict";
function parseMarker(text,defaultSeconds=300){
 const lines=String(text??"").trimEnd().split(/\r?\n/),last=lines.at(-1)?.trim()||"";let fence=null;
 for(const line of lines){const m=line.match(/^\s*(`{3,}|~{3,})(.*)$/);if(m){if(!fence)fence=m[1];else if(m[1][0]===fence[0]&&m[1].length>=fence.length&&!m[2].trim())fence=null;}}
 if(fence||/^\s{4,}|^\t/.test(lines.at(-1)||""))return {kind:"hold",reason:"non-standalone-marker"};
 const meta={reasoning:lines.slice(0,-1).reverse().find(l=>/^\s*\[\[REASONING: (MEDIUM|HIGH|KEEP)\]\]\s*$/.test(l))?.trim().match(/MEDIUM|HIGH|KEEP/)?.[0]||null,milestone:lines.slice(0,-1).some(l=>l.trim()==="[[MILESTONE]]")};
 if(last==="[[CONTINUE]]")return {kind:"continue",seconds:0,...meta};
 if(last==="[[WAITING]]"&&Number.isInteger(defaultSeconds)&&defaultSeconds>=1&&defaultSeconds<=86400)return {kind:"wait",seconds:defaultSeconds,...meta};
 const w=last.match(/^\[\[WAITING: ([1-9]\d*)([smh])\]\]$/);
 if(w){const seconds=Number(w[1])*({s:1,m:60,h:3600}[w[2]]);if(Number.isSafeInteger(seconds)&&seconds<=86400)return {kind:"wait",seconds,...meta};}
 const terminal=last.match(/^\[\[(ALL_DONE|QA_REQUIRED|INPUT_REQUIRED|BLOCKED|CONTEXT_LIMIT)\]\]$/);
 return {kind:"hold",reason:terminal?terminal[1]:"missing-or-invalid-marker",...meta};
}

const MAX_WAIT_MS=86400000;
function initialStore(){return {armed:false,defaultWaitMs:300,randomMaxMs:5000,dryRun:false,autoApproveMcp:true,continuationText:"Continue",tabs:{},journal:{}};}
function normalizeStore(s){
 // Earlier builds displayed 300 in the seconds field. Adopt the requested millisecond setting.
 if(!Number.isInteger(s.defaultWaitMs))s.defaultWaitMs=Number.isInteger(s.defaultSeconds)?Math.min(MAX_WAIT_MS,Math.max(0,s.defaultSeconds)):300;
 if(!Number.isInteger(s.randomMaxMs))s.randomMaxMs=5000;
 if(typeof s.dryRun!=="boolean")s.dryRun=false;
 if(typeof s.autoApproveMcp!=="boolean")s.autoApproveMcp=true;
 delete s.defaultSeconds;return s;
}
function validSettings(m){
 return Number.isInteger(m.defaultWaitMs)&&m.defaultWaitMs>=0&&m.defaultWaitMs<=MAX_WAIT_MS&&
 Number.isInteger(m.randomMaxMs)&&m.randomMaxMs>=0&&m.randomMaxMs<=MAX_WAIT_MS&&
 typeof m.dryRun==="boolean"&&(m.autoApproveMcp===undefined||typeof m.autoApproveMcp==="boolean")&&typeof m.text==="string"&&!!m.text.trim()&&m.text.length<=200&&!/[\r\n]/.test(m.text);
}
function scheduleDelay(marker,s,random=Math.random){
 const base=marker.kind==="continue"||marker.defaultWait?s.defaultWaitMs:marker.seconds*1000;
 const jitter=Math.floor(Math.min(Math.max(random(),0),1-Number.EPSILON)*(s.randomMaxMs+1));
 return base+jitter;
}

function tabSession(o){return {conversation:o.conversation||null,baseline:o.identity||null,baseCount:o.count||0,seenActivity:false,document:o.document||null,manual:o.manual||0,pending:null,flight:null,stable:null,stableCount:0,reason:"baseline-established",marker:null,cancelled:null};}

function markDryRun(s,tabId,identity){
 const t=s.tabs[String(tabId)];
 if(!t||t.flight?.identity!==identity||s.journal[identity]?.status!=="reserved")return false;
 s.journal[identity].status="dry-run-staged";t.flight=null;t.pending=null;t.seenActivity=false;
 t.baseline=identity;t.reason="dry-run-staged";return true;
}
function releaseUndispatched(s,tabId,identity){
 const t=s.tabs[String(tabId)];
 if(!t||t.flight?.identity!==identity||s.journal[identity]?.status!=="reserved")return false;
 s.journal[identity].status="not-dispatched";t.flight=null;t.pending=null;t.seenActivity=false;
 t.reason="send-not-attempted";return true;
}

function decide(s,tabId,o,now,command="tick",random=Math.random){
 const k=String(tabId);let t=s.tabs[k];
 if(command==="disarm"){s.armed=false;for(const x of Object.values(s.tabs)){x.pending=null;x.seenActivity=false;x.reason="disarmed";}return {send:false,reason:"disarmed"};}
 if(command==="arm"){s.armed=true;s.tabs={};s.tabs[k]=tabSession(o);return {send:false,reason:"armed-awaiting-fresh-turn"};}
 if(!t||t.conversation!==o.conversation){
  const intent=!!t?.startIntentAt&&now>=t.startIntentAt&&now-t.startIntentAt<120000;
  const observed=!!t&&t.document===o.document&&(o.latest==="user"||o.state==="generating")&&o.count>0;
  const freshChat=!!t&&t.conversation===null&&!!o.conversation&&o.count<=2&&(intent||observed);
  t=s.tabs[k]=tabSession(o);
  if(freshChat){t.baseline=null;t.baseCount=0;t.seenActivity=true;}
  else if(command!=="resume")return {send:false,reason:t.reason};
 }
 else if(t.document!==o.document){const {pending,flight,cancelled}=t;t=s.tabs[k]=tabSession(o);t.cancelled=cancelled;if(pending?.identity===o.identity)t.pending=pending;if(flight)t.flight=flight;}
 const finish=(reason,send=false)=>{t.reason=reason;return {reason,send,...(send?{identity:o.identity,conversation:o.conversation,text:s.continuationText}:{})};};
 if(t.flight){
  const direct=o.latest==="user"&&o.count>t.flight.count&&o.userTextMatch===true||
   o.latest==="assistant"&&o.count>t.flight.count+1&&o.previousUserTextMatch===true;
  // Gemini can omit the user-turn element from its rendered tree. A distinct,
  // stable completed response is also positive acknowledgment.
  const newResponse=o.latest==="assistant"&&o.state==="completed"&&!!o.identity&&o.identity!==t.flight.identity&&
   (o.count>t.flight.count||!!t.flight.responseDigest&&!!o.responseDigest&&o.responseDigest!==t.flight.responseDigest&&o.count>=t.flight.count);
  if(newResponse&&t.flight.replyDigest===o.identity)t.flight.replyStable=(t.flight.replyStable||0)+1;
  else if(newResponse){t.flight.replyDigest=o.identity;t.flight.replyStable=1;}
  else {t.flight.replyDigest=null;t.flight.replyStable=0;}
  const ack=direct||t.flight.replyStable>=2;
  if(ack){if(s.journal[t.flight.identity])s.journal[t.flight.identity].status="acknowledged";t.flight=null;t.acknowledged=true;t.seenActivity=true;t.stable=null;t.stableCount=0;}
  else if(command==="reset"){t.flight=null;t.seenActivity=false;t.pending=null;t.baseline=o.identity;t.baseCount=o.count;return finish("uncertain-send-reset");}
  else return finish("awaiting-or-uncertain-acknowledgment");
 }
 if(command==="cancel"){t.pending=null;t.cancelled=o.identity;t.seenActivity=false;t.stable=null;t.stableCount=0;return finish("cancelled-current-turn");}
 if(!s.armed){t.pending=null;t.seenActivity=false;return finish("disarmed");}
 if(!o.conversation||!o.document){t.pending=null;return finish("no-stable-conversation");}
 if(t.manual!==o.manual){
  const newReply=o.latest==="assistant"&&o.state==="completed"&&!!o.identity&&o.identity!==t.baseline&&o.count>t.baseCount;
  t.manual=o.manual;t.pending=null;t.seenActivity=false;t.stable=null;t.stableCount=0;
  if(newReply){t.seenActivity=true;}
  else {t.baseline=o.identity;t.baseCount=o.count;if(o.latest==="user"||o.state==="generating")t.seenActivity=true;}
  return finish("manual-activity");
 }
 if(o.state==="blocked"||o.draft!==false||o.attachment!==false){t.pending=null;t.seenActivity=false;t.baseline=o.identity;t.baseCount=o.count;t.stable=null;t.stableCount=0;return finish(o.state==="blocked"?"site-blocked":"composer-not-empty");}
 if(o.state==="generating"||o.latest==="user"){if(o.count>=t.baseCount)t.seenActivity=true;t.pending=null;t.stable=null;t.stableCount=0;return finish("awaiting-response");}
 if(o.state==="unknown"){t.stable=null;t.stableCount=0;return finish("site-uncertain");}
 if(o.state!=="completed"||!o.identity||!o.marker){t.stable=null;t.stableCount=0;return finish("no-eligible-completion");}
 if(t.pending&&t.pending.identity!==o.identity)t.pending=null;
 if(command==="resume"){t.cancelled=null;t.seenActivity=true;t.baseline=null;t.baseCount=0;}
 if(t.cancelled===o.identity)return finish("cancelled-current-turn");
 if(s.journal[o.identity])return finish("already-reserved");
 if(!t.pending&&!(t.seenActivity&&o.identity!==t.baseline&&o.count>=t.baseCount))return finish("awaiting-fresh-turn");
 if(t.stable!==o.identity){t.stable=o.identity;t.stableCount=1;return finish("confirming-completion");}
 t.stableCount++;t.marker=o.marker;
 if(o.marker.kind==="hold"){t.pending=null;t.seenActivity=false;t.baseline=o.identity;t.baseCount=o.count;return finish(o.marker.reason||"terminal-hold");}
 if(!["continue","wait"].includes(o.marker.kind)||!Number.isInteger(o.marker.seconds)||o.marker.seconds<0||o.marker.seconds>86400)return finish("invalid-marker");
 if(!t.pending)t.pending={identity:o.identity,due:now+scheduleDelay(o.marker,s,random)};
 if(now<t.pending.due)return finish("scheduled-wait");
 if(!o.ready)return finish("composer-not-ready");
 s.journal[o.identity]={status:"reserved",conversation:o.conversation,at:now};
 t.acknowledged=false;t.flight={identity:o.identity,count:o.count,responseDigest:o.responseDigest||null};t.pending=null;t.seenActivity=false;return finish("reserved-send",true);
}
