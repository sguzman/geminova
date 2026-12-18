"use strict";
// Registration is per user. Server definitions stay in the user's config.
const fs=require("node:fs"),path=require("node:path");
const {spawnSync}=require("node:child_process");
const {locations,readJson,atomicJson,loadServers}=require("./config.cjs");
const {handle}=require("./native.cjs");
const loc=locations(),pkg=process.env.GEMINOVA_PACKAGE,store=process.env.GEMINOVA_NIX_STORE;
const name="io.geminova.mcp",extension="geminova@sguzman.github.io";
function exists(p){return fs.existsSync(p);}
function owned(manifest,previous){
 return manifest?.name===name&&Array.isArray(manifest.allowed_extensions)&&manifest.allowed_extensions.length===1&&
  manifest.allowed_extensions[0]===extension&&
  (manifest.path===loc.legacyWrapper||!!previous?.package&&manifest.path===path.join(previous.package,"libexec/geminova-native"));
}
function rootTarget(target){
 if(!target)return null;
 const m=target.match(/^(\/nix\/store\/[^/]+)(?:\/|$)/);
 return m?m[1]:null;
}
function addRoot(target){
 fs.mkdirSync(loc.roots,{recursive:true,mode:0o700});
 const link=path.join(loc.roots,path.basename(target));
 if(exists(link)){
  if(fs.realpathSync(link)!==fs.realpathSync(target))throw Error("Conflicting GC root");
  return link;
 }
 const r=spawnSync(store,["--add-root",link,"--indirect","--realise",target],{encoding:"utf8"});
 if(r.error||r.status!==0||!exists(link))throw Error("Unable to create Nix GC root");
 return link;
}
function removeRoots(roots,keep=[]){
 for(const link of roots||[]){
  if(typeof link!=="string"||path.dirname(link)!==loc.roots||keep.includes(link))continue;
  try{if(fs.lstatSync(link).isSymbolicLink())fs.unlinkSync(link);}catch{}
 }
}
async function check(){
 const reg=readJson(loc.registration,null),manifest=readJson(loc.manifest,null);
 if(!reg||!owned(manifest,reg)||!exists(manifest.path))throw Error("Geminova native host is not registered");
 const {builtinName}=loadServers();
 const r=await handle({operation:"list",server:builtinName});
 const names=r.result.map(t=>t.name);
 if(!names.includes("hello")||!names.includes("local_time"))throw Error("Built-in MCP tools unavailable");
 console.log("Native host registered. Server "+builtinName+": "+names.join(", "));
 console.log("In Firefox: refresh Gemini, open Local MCP, enter "+builtinName+" and select List tools.");
}
async function main(args){
 if(process.platform!=="linux")throw Error("Linux Firefox is required");
 if(!pkg||!path.isAbsolute(pkg)||!store)throw Error("Run through the Geminova Nix package");
 const command=args[0]||"register",previous=readJson(loc.registration,null);
 if(command==="status"||command==="test"){await check();return;}
 if(command==="remove"){
  const manifest=readJson(loc.manifest,null);
  if(!previous||!owned(manifest,previous))throw Error("No matching Nix registration to remove");
  fs.unlinkSync(loc.manifest);fs.unlinkSync(loc.registration);removeRoots(previous.roots);
  console.log("Geminova registration removed. Server configuration retained.");return;
 }
 if(command!=="register"&&!command.startsWith("--"))throw Error("Use register, status, test, remove, or --config /absolute/path");
 const opts=command==="register"?args.slice(1):args;
 if(opts.length&&(opts.length!==2||opts[0]!=="--config"||!path.isAbsolute(opts[1])||!exists(opts[1])))throw Error("Provide an existing absolute --config path");
 const configPath=opts[1]||previous?.configPath||null;
 const manifest=readJson(loc.manifest,null);
 if(manifest&&!owned(manifest,previous))throw Error("Existing native host belongs to another installation");
 if(configPath){const c=readJson(configPath,null);if(!c?.servers||typeof c.servers!=="object"||Array.isArray(c.servers))throw Error("Invalid server configuration");}
 const native=path.join(pkg,"libexec/geminova-native");
 fs.accessSync(native,fs.constants.X_OK);
 const roots=[addRoot(pkg)];
 const configRoot=configPath&&rootTarget(configPath);
 if(configRoot&&configRoot!==pkg)roots.push(addRoot(configRoot));
 atomicJson(loc.registration,{package:pkg,configPath,roots});
 atomicJson(loc.manifest,{name,description:"Geminova local MCP bridge",path:native,type:"stdio",allowed_extensions:[extension]});
 removeRoots(previous?.roots,roots);
 await check();
}
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error("Geminova: "+e.message);process.exitCode=1;});
module.exports={main,owned,rootTarget};
