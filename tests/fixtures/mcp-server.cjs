"use strict";
const readline = require("node:readline");
const input = readline.createInterface({ input: process.stdin });
input.on("line", line => {
  const m = JSON.parse(line);
  if (m.id === undefined) return;
  let result;
  if (m.method === "initialize") result = { protocolVersion: "2024-11-05", capabilities: { tools: {} } };
  else if (m.method === "tools/list") result = { tools: [
    { name: "echo", inputSchema: { type: "object", properties: { text: { type: "string", maxLength: 100 } }, required: ["text"], additionalProperties: false } },
    { name: "denied", inputSchema: { type: "object" } }
  ] };
  else if (m.method === "tools/call") result = { content: [{ type: "text", text: m.params.arguments.text }] };
  else throw Error("Unexpected method");
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: m.id, result }) + "\n");
});
