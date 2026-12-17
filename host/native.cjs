"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { session, MAX } = require("./mcp.cjs");
const configPath = path.join(os.homedir(), ".config", "geminova", "servers.json");
async function handle(message) {
  if (!message || !["list", "call"].includes(message.operation) || typeof message.server !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(message.server)) throw Error("Invalid request");
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  if (!config.servers || !Object.hasOwn(config.servers, message.server)) throw Error("Server not configured");
  const result = await session(config.servers[message.server], message.operation, message);
  return { ok: true, result };
}
function reply(value) {
  let data = Buffer.from(JSON.stringify(value));
  if (data.length > MAX) data = Buffer.from(JSON.stringify({ ok: false, error: "Result exceeds limit" }));
  const header = Buffer.alloc(4); header.writeUInt32LE(data.length);
  process.stdout.write(Buffer.concat([header, data]));
}
if (require.main === module) {
  let buffer = Buffer.alloc(0), received = false;
  process.stdin.on("data", chunk => {
    if (received) return;
    buffer = Buffer.concat([buffer, chunk]);
    if (buffer.length < 4) return;
    const size = buffer.readUInt32LE();
    if (size > MAX || size === 0) { received = true; reply({ ok: false, error: "Invalid message size" }); process.stdin.pause(); return; }
    if (buffer.length < size + 4) return;
    received = true; process.stdin.pause();
    Promise.resolve().then(() => handle(JSON.parse(buffer.subarray(4, size + 4).toString("utf8"))))
      .then(reply, () => reply({ ok: false, error: "Request denied or local MCP unavailable" }));
  });
}
module.exports = { handle };
