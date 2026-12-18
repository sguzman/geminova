"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {spawnSync}=require("node:child_process");
test("Nix registration, built-in discovery and removal in an isolated home",{skip:process.platform!=="linux"},()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"geminova-nix-test-"));
 try{
  const pkg=path.join(root,"package"),native=path.join(pkg,"libexec/geminova-native"),store=path.join(root,"nix-store");
  fs.mkdirSync(path.dirname(native),{recursive:true});fs.writeFileSync(native,"#!/bin/sh\nexit 0\n",{mode:0o700});
  fs.writeFileSync(store,"#!"+process.execPath+"\nconst fs=require('node:fs');fs.symlinkSync(process.argv[6],process.argv[3]);\n",{mode:0o700});
  const env={...process.env,HOME:root,XDG_CONFIG_HOME:path.join(root,"config"),XDG_STATE_HOME:path.join(root,"state"),
   GEMINOVA_PACKAGE:pkg,GEMINOVA_NIX_STORE:store};
  const run=(...args)=>spawnSync(process.execPath,[path.join(__dirname,"../host/nix-cli.cjs"),...args],{env,encoding:"utf8"});
  const r=run();assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/hello, local_time/);
  assert.equal(run("status").status,0);
  assert.equal(run().status,0);
  const manifest=path.join(root,".mozilla/native-messaging-hosts/io.geminova.mcp.json");
  assert.equal(JSON.parse(fs.readFileSync(manifest)).path,native);
  assert.equal(run("remove").status,0);assert.equal(fs.existsSync(manifest),false);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
