"use strict";
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
function locations(){
 const home=os.homedir(),config=path.join(process.env.XDG_CONFIG_HOME||path.join(home,".config"),"geminova");
 return {config,registration:path.join(config,"nix-registration.json"),defaultConfig:path.join(config,"servers.json"),
  manifest:path.join(home,".mozilla/native-messaging-hosts/io.geminova.mcp.json"),
  roots:path.join(process.env.XDG_STATE_HOME||path.join(home,".local/state"),"geminova/nix-roots"),
  legacyWrapper:path.join(home,".config/geminova/native-host")};
}
function readJson(file,fallback){try{return JSON.parse(fs.readFileSync(file,"utf8"));}catch(e){if(e.code==="ENOENT")return fallback;throw e;}}
function atomicJson(file,value){
 fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
 const tmp=file+"."+process.pid+".tmp";
 try{fs.writeFileSync(tmp,JSON.stringify(value,null,2)+"\n",{mode:0o600,flag:"wx"});fs.renameSync(tmp,file);}
 finally{try{fs.unlinkSync(tmp);}catch{}}
}
function loadServers(){
 const loc=locations(),registration=readJson(loc.registration,{});
 const file=registration.configPath||loc.defaultConfig;
 const config=readJson(file,{servers:{}});
 if(!config||!config.servers||typeof config.servers!=="object"||Array.isArray(config.servers))throw Error("Invalid server configuration");
 const servers={...config.servers};
 const builtin={command:process.execPath,args:[path.join(__dirname,"builtin-server.cjs")],allow:["hello","local_time"]};
 const old=servers.local;
 const isBuiltin=x=>x&&Array.isArray(x.args)&&typeof x.args[0]==="string"&&path.basename(x.args[0])==="builtin-server.cjs"&&
  Array.isArray(x.allow)&&x.allow.length===2&&x.allow.includes("hello")&&x.allow.includes("local_time");
 let builtinName="local";
 if(!old||isBuiltin(old))servers.local=builtin;
 else{
  builtinName="geminova_builtin";
  if(servers[builtinName]&&!isBuiltin(servers[builtinName]))throw Error("Built-in server name is occupied");
  servers[builtinName]=builtin;
 }
 return {servers,builtinName};
}
module.exports={locations,readJson,atomicJson,loadServers};
