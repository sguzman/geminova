"use strict";
// Small, side-effect-free MCP tools. Additional tools can live in separate servers.
const readline = require("node:readline");
const tools = [
 {name:"hello",description:"Return hello.",inputSchema:{type:"object",properties:{},additionalProperties:false}},
 {name:"local_time",description:"Return the current time in an IANA timezone, or the host timezone by default.",
  inputSchema:{type:"object",properties:{timeZone:{type:"string",minLength:1,maxLength:100}},additionalProperties:false}}
];
function call(name,args={}) {
 if(!args||typeof args!=="object"||Array.isArray(args))throw Error("Invalid arguments");
 if(name==="hello"&&Object.keys(args).length===0)return "hello";
 if(name==="local_time"&&Object.keys(args).every(k=>k==="timeZone")&&
    (args.timeZone===undefined||typeof args.timeZone==="string"&&args.timeZone.length>0&&args.timeZone.length<=100)){
  const timeZone=args.timeZone||Intl.DateTimeFormat().resolvedOptions().timeZone;
  const now=new Date();
  const local=new Intl.DateTimeFormat("en-CA",{timeZone,year:"numeric",month:"2-digit",day:"2-digit",
   hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23",timeZoneName:"longOffset"}).format(now);
  return JSON.stringify({timeZone,local,utc:now.toISOString()});
 }
 throw Error("Tool or arguments denied");
}
if(require.main===module){
 readline.createInterface({input:process.stdin}).on("line",line=>{
  let m;try{m=JSON.parse(line);}catch{return;}
  if(m.id===undefined)return;
  let response;
  try{
   let result;
   if(m.method==="initialize")result={protocolVersion:"2024-11-05",capabilities:{tools:{}},serverInfo:{name:"geminova-builtin",version:"0.2.0"}};
   else if(m.method==="tools/list")result={tools};
   else if(m.method==="tools/call")result={content:[{type:"text",text:call(m.params?.name,m.params?.arguments)}]};
   else throw Error("Unsupported method");
   response={jsonrpc:"2.0",id:m.id,result};
  }catch{response={jsonrpc:"2.0",id:m.id,error:{code:-32602,message:"Request denied"}};}
  process.stdout.write(JSON.stringify(response)+"\n");
 });
}
module.exports={call,tools};
