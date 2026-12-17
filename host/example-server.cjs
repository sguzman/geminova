"use strict";
// Optional read-only MCP server. The root directory must be supplied explicitly.
const fs = require("node:fs/promises");
const path = require("node:path");
const readline = require("node:readline");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const run = promisify(execFile);
const rootArg = process.argv[2];
if (!rootArg || !path.isAbsolute(rootArg)) throw Error("Absolute root required");
const tools = [
 {name:"read_text",description:"Read a UTF-8 file under the configured root.",inputSchema:{type:"object",properties:{path:{type:"string",minLength:1,maxLength:1024}},required:["path"],additionalProperties:false}},
 {name:"node_version",description:"Run the installed Node executable with --version.",inputSchema:{type:"object",properties:{},additionalProperties:false}}
];
async function call(name,args) {
 if(name==="node_version"){const r=await run(process.execPath,["--version"],{timeout:5000,maxBuffer:4096});return r.stdout.trim();}
 if(name!=="read_text"||typeof args?.path!=="string"||path.isAbsolute(args.path))throw Error("Denied");
 const root=await fs.realpath(rootArg), target=await fs.realpath(path.resolve(root,args.path));
 const relative=path.relative(root,target);
 if(!relative||relative.startsWith(".."+path.sep)||relative===".."||path.isAbsolute(relative))throw Error("Denied");
 const file=await fs.open(target,"r");
 try {
  const stat=await file.stat();if(!stat.isFile()||stat.size>16384)throw Error("File too large");
  const buf=Buffer.alloc(16385),{bytesRead}=await file.read(buf,0,buf.length,0);
  if(bytesRead>16384)throw Error("File too large");
  return buf.subarray(0,bytesRead).toString("utf8");
 }finally{await file.close();}
}
readline.createInterface({input:process.stdin}).on("line",line=>{void (async()=>{
 let m;try{m=JSON.parse(line);}catch{return;}
 if(m.id===undefined)return;
 let result;
 try{
  if(m.method==="initialize")result={protocolVersion:"2024-11-05",capabilities:{tools:{}},serverInfo:{name:"geminova-example",version:"0.1.0"}};
  else if(m.method==="tools/list")result={tools};
  else if(m.method==="tools/call")result={content:[{type:"text",text:await call(m.params?.name,m.params?.arguments)}]};
  else throw Error("Unsupported method");
  process.stdout.write(JSON.stringify({jsonrpc:"2.0",id:m.id,result})+"\n");
 }catch{process.stdout.write(JSON.stringify({jsonrpc:"2.0",id:m.id,error:{code:-32603,message:"Request denied"}})+"\n");}
 })();});
