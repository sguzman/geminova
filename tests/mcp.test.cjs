"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { validate, session } = require("../host/mcp.cjs");
const { toolRequest } = require("../extension/bridge.js");
const config = { command: process.execPath, args: [path.join(__dirname, "fixtures/mcp-server.cjs")], allow: ["echo"] };
test("schema checks required, additional properties, constraints and unknown keywords", () => {
  const schema = { type: "object", properties: { text: { type: "string", maxLength: 3 } }, required: ["text"], additionalProperties: false };
  assert.equal(validate(schema, { text: "abc" }), true);
  for (const value of [{}, { text: "abcd" }, { text: "abc", extra: true }, { text: 3 }]) assert.equal(validate(schema, value), false);
  assert.equal(validate({ type: "string", pattern: "x" }, "x"), false);
});
test("only structured tool requests are accepted", () => {
  assert.deepEqual(toolRequest({ geminova_tool: { server: "local", name: "echo", arguments: {} } }), { server: "local", name: "echo", arguments: {} });
  for (const value of [null, {}, { geminova_tool: { server: "../x", name: "echo", arguments: {} } }, { geminova_tool: { server: "local", name: "echo", arguments: [] } }]) assert.equal(toolRequest(value), null);
});
test("real stdio MCP handshake, allowlist and call", async () => {
  const tools = await session(config, "list");
  assert.deepEqual(tools.map(t => t.name), ["echo"]);
  const result = await session(config, "call", { name: "echo", arguments: { text: "hello" } });
  assert.equal(result.content[0].text, "hello");
  await assert.rejects(session(config, "call", { name: "denied", arguments: {} }), /denied/);
  await assert.rejects(session(config, "call", { name: "echo", arguments: { text: 1 } }), /invalid/);
});
test("bundled server reads within its root and runs a fixed harmless command", async () => {
  const fs = require("node:fs/promises"), os = require("node:os");
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "geminova-test-"));
  try {
    await fs.writeFile(path.join(root, "sample.txt"), "sample");
    const cfg = { command: process.execPath, args: [path.join(__dirname, "../host/example-server.cjs"), root], allow: ["read_text", "node_version"] };
    const read = await session(cfg, "call", { name: "read_text", arguments: { path: "sample.txt" } });
    assert.equal(read.content[0].text, "sample");
    const version = await session(cfg, "call", { name: "node_version", arguments: {} });
    assert.match(version.content[0].text, /^v\d+/);
    await assert.rejects(session(cfg, "call", { name: "read_text", arguments: { path: "../" } }));
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
test("native frame and Linux registration use isolated home", { skip: process.platform !== "linux" }, () => {
  const fs = require("node:fs"), os = require("node:os");
  const { spawnSync } = require("node:child_process");
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "geminova-home-"));
  const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: path.join(home,".config"), XDG_STATE_HOME: path.join(home,".local/state") };
  try {
    const install = path.join(__dirname, "../host/install.cjs");
    const run = (...args) => spawnSync(process.execPath, [install, ...args], { env, encoding: "utf8" });
    assert.equal(run().status, 0);
    const manifest = path.join(home, ".mozilla/native-messaging-hosts/io.geminova.mcp.json");
    assert.deepEqual(JSON.parse(fs.readFileSync(manifest)).allowed_extensions, ["geminova@sguzman.github.io"]);
    fs.writeFileSync(path.join(home, ".config/geminova/servers.json"), JSON.stringify({ servers: { local: config } }));
    const body = Buffer.from(JSON.stringify({ operation: "list", server: "local" }));
    const header = Buffer.alloc(4); header.writeUInt32LE(body.length);
    const result = spawnSync(process.execPath, [path.join(__dirname, "../host/native.cjs")], { env, input: Buffer.concat([header, body]), timeout: 5000 });
    assert.equal(result.status, 0);
    assert.equal(result.stdout.readUInt32LE(0), result.stdout.length - 4);
    assert.equal(JSON.parse(result.stdout.subarray(4)).result[0].name, "echo");
    assert.equal(run("remove").status, 0);
    assert.equal(fs.existsSync(manifest), false);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});
test("default tools work over MCP and respect timezone validation",async()=>{
 const cfg={command:process.execPath,args:[path.join(__dirname,"../host/builtin-server.cjs")],allow:["hello","local_time"]};
 const tools=await session(cfg,"list");
 assert.deepEqual(tools.map(t=>t.name),["hello","local_time"]);
 assert.equal((await session(cfg,"call",{name:"hello",arguments:{}})).content[0].text,"hello");
 const time=JSON.parse((await session(cfg,"call",{name:"local_time",arguments:{timeZone:"America/Mexico_City"}})).content[0].text);
 assert.equal(time.timeZone,"America/Mexico_City");assert.ok(Number.isFinite(Date.parse(time.utc)));
 const local=JSON.parse((await session(cfg,"call",{name:"local_time",arguments:{}})).content[0].text);
 assert.ok(local.timeZone&&local.local);
 await assert.rejects(session(cfg,"call",{name:"local_time",arguments:{timeZone:"Not/A_Zone"}}));
 await assert.rejects(session(cfg,"call",{name:"hello",arguments:{extra:true}}));
});
