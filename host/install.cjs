"use strict";
// Linux Firefox native messaging registration. Run from a persistent checkout.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const dir = path.join(os.homedir(), ".mozilla", "native-messaging-hosts");
const state = path.join(os.homedir(), ".config", "geminova");
const manifest = path.join(dir, "io.geminova.mcp.json");
const wrapper = path.join(state, "native-host");
if (process.platform !== "linux") throw Error("This installer supports Linux Firefox only");
if (process.argv[2] === "remove") {
  if (fs.existsSync(manifest)) {
    const existing = JSON.parse(fs.readFileSync(manifest, "utf8"));
    if (existing.path !== wrapper) throw Error("Registration belongs to another installation");
    fs.unlinkSync(manifest);
  }
  if (fs.existsSync(wrapper)) fs.unlinkSync(wrapper);
  console.log("Registration removed. Server configuration retained.");
} else {
  fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(state, { recursive: true, mode: 0o700 });
  if (fs.existsSync(manifest) || fs.existsSync(wrapper)) throw Error("Registration exists; remove it first");
  const quote = s => "'" + s.replace(/'/g, "'\\''") + "'";
  fs.writeFileSync(wrapper, "#!/bin/sh\nexec " + quote(process.execPath) + " " + quote(path.join(__dirname, "native.cjs")) + "\n", { mode: 0o700, flag: "wx" });
  fs.writeFileSync(manifest, JSON.stringify({ name: "io.geminova.mcp", description: "Geminova local MCP bridge", path: wrapper, type: "stdio", allowed_extensions: ["geminova@sguzman.github.io"] }, null, 2), { flag: "wx" });
  const config = path.join(state, "servers.json");
  const settings=fs.existsSync(config)?JSON.parse(fs.readFileSync(config,"utf8")):{servers:{}};
  if(!settings.servers||typeof settings.servers!=="object"||Array.isArray(settings.servers))throw Error("Invalid server configuration");
  const builtinName=Object.hasOwn(settings.servers,"local")?"geminova_builtin":"local";
  if(!Object.hasOwn(settings.servers,builtinName)){
    settings.servers[builtinName]={command:process.execPath,args:[path.join(__dirname,"builtin-server.cjs")],allow:["hello","local_time"]};
    fs.writeFileSync(config,JSON.stringify(settings,null,2)+"\n",{mode:0o600});
  }
  console.log("Registered Geminova. Built-in server name: "+builtinName+". Configuration: "+config);
}
