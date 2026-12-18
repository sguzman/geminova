"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {endpoint,httpSession}=require("../host/http-mcp.cjs");
const {protocol}=require("../host/mcp.cjs");
test("HTTP endpoints are limited to loopback",()=>{
 assert.equal(endpoint("http://localhost:1234/mcp").hostname,"127.0.0.1");
 for(const url of ["https://example.org/mcp","http://127.0.0.1.evil/mcp","file:///tmp/a","http://user@127.0.0.1/mcp"])
  assert.throws(()=>endpoint(url));
});
test("streamable HTTP initializes, lists and calls with session headers",async()=>{
 const calls=[],tool={name:"hello",inputSchema:{type:"object",properties:{},additionalProperties:false}};
 const fetcher=async(url,opt)=>{
  calls.push({url:String(url),...opt});
  if(opt.method==="DELETE")return new Response(null,{status:204});
  const m=JSON.parse(opt.body);
  if(m.method==="notifications/initialized")return new Response(null,{status:202});
  const result=m.method==="initialize"?{protocolVersion:"2025-03-26"}:
   m.method==="tools/list"?{tools:[tool]}:{content:[{type:"text",text:"hello"}]};
  const payload=JSON.stringify({jsonrpc:"2.0",id:m.id,result});
  return new Response(m.method==="tools/list"?"event: message\ndata: "+payload+"\n\n":payload,{
   headers:{"content-type":m.method==="tools/list"?"text/event-stream":"application/json","mcp-session-id":"test-session"}});
 };
 const config={url:"http://127.0.0.1:1234/mcp",allow:["hello"]};
 const result=await httpSession(config,"call",{name:"hello",arguments:{}},protocol,fetcher);
 assert.equal(result.content[0].text,"hello");
 assert.equal(calls[1].headers["Mcp-Session-Id"],"test-session");
 assert.equal(calls[2].headers["MCP-Protocol-Version"],"2025-03-26");
 assert.equal(calls.at(-1).method,"DELETE");
 await assert.rejects(httpSession({...config,allow:[]},"call",{name:"hello",arguments:{}},protocol,fetcher),/denied/);
});
