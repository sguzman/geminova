"use strict";
// Streamable HTTP MCP for explicitly configured loopback servers.
const MAX=512*1024;
function endpoint(value){
 const u=new URL(value);
 if(!["http:","https:"].includes(u.protocol)||!["127.0.0.1","[::1]","localhost"].includes(u.hostname)||
    u.username||u.password||u.hash)throw Error("Only loopback MCP URLs are supported");
 // Avoid DNS resolution of localhost.
 if(u.hostname==="localhost")u.hostname="127.0.0.1";
 return u;
}
async function readMessage(response,id){
 const type=(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
 if(!["application/json","text/event-stream"].includes(type))throw Error("Invalid MCP response type");
 const reader=response.body?.getReader();if(!reader)throw Error("Empty MCP response");
 const decoder=new TextDecoder();let buffer="",bytes=0;
 const match=m=>m&&m.jsonrpc==="2.0"&&m.id===id&&!m.method;
 const result=m=>{if(m.error||!Object.hasOwn(m,"result"))throw Error("MCP request failed");return m.result;};
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(value){bytes+=value.byteLength;if(bytes>MAX)throw Error("MCP response too large");buffer+=decoder.decode(value,{stream:true});}
   if(done)buffer+=decoder.decode();
   if(type==="text/event-stream"){
    let sep;
    while((sep=/\r?\n\r?\n/.exec(buffer))){
     const event=buffer.slice(0,sep.index);buffer=buffer.slice(sep.index+sep[0].length);
     const data=event.split(/\r?\n/).filter(l=>l.startsWith("data:")).map(l=>l.slice(5).replace(/^ /,"")).join("\n");
     if(!data)continue;
     const m=JSON.parse(data);if(match(m))return result(m);
    }
   }
   if(done){if(type==="application/json"){const m=JSON.parse(buffer);if(match(m))return result(m);}throw Error("Missing MCP response");}
  }
 }finally{await reader.cancel().catch(()=>{});}
}
async function httpSession(config,operation,params,protocol,fetcher=fetch){
 const url=endpoint(config.url),signal=AbortSignal.timeout(30000);
 let id=0,sessionId=null,version=null;
 const headers={"Content-Type":"application/json","Accept":"application/json, text/event-stream"};
 for(const [key,env] of Object.entries(config.headersFromEnv||{})){
  if(!/^[a-zA-Z0-9-]+$/.test(key)||/^(accept|content-type|mcp-|host)/i.test(key)||
     typeof env!=="string"||!process.env[env])throw Error("Invalid MCP header configuration");
  headers[key]=process.env[env];
 }
 async function send(method,params,notification=false,negotiated){
  if(negotiated)version=negotiated;
  const body={jsonrpc:"2.0",method,params};if(!notification)body.id=++id;
  const h={...headers,...(sessionId?{"Mcp-Session-Id":sessionId}:{}),...(version?{"MCP-Protocol-Version":version}:{})};
  const r=await fetcher(url,{method:"POST",headers:h,body:JSON.stringify(body),signal,redirect:"error"});
  if(!r.ok)throw Error("MCP HTTP request failed");
  const sid=r.headers.get("mcp-session-id");
  if(sid){if(sessionId&&sid!==sessionId)throw Error("MCP session changed");sessionId=sid;}
  if(notification){await r.body?.cancel();return;}
  return readMessage(r,body.id);
 }
 try{return await protocol(send,config,operation,params,"2025-03-26");}
 finally{
  if(sessionId){
   const h={...headers,"Mcp-Session-Id":sessionId,...(version?{"MCP-Protocol-Version":version}:{})};
   await fetcher(url,{method:"DELETE",headers:h,signal:AbortSignal.timeout(2000),redirect:"error"}).then(r=>r.body?.cancel()).catch(()=>{});
  }
 }
}
module.exports={endpoint,readMessage,httpSession};
