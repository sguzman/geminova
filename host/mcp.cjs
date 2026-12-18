"use strict";
const { spawn } = require("node:child_process");
const { StringDecoder } = require("node:string_decoder");
const MAX = 512 * 1024;

// Validate a deliberately limited JSON Schema subset. Reject unknown constraints.
function validate(schema, value, depth = 0) {
  if (!schema || typeof schema !== "object" || Array.isArray(schema) || depth > 24) return false;
  const keys = new Set(["$schema", "title", "description", "type", "properties", "required", "additionalProperties", "items", "enum", "const", "minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems", "default"]);
  if (Object.keys(schema).some(k => !keys.has(k))) return false;
  if ("const" in schema && JSON.stringify(schema.const) !== JSON.stringify(value)) return false;
  if ("enum" in schema && (!Array.isArray(schema.enum) || !schema.enum.some(v => JSON.stringify(v) === JSON.stringify(value)))) return false;
  const types = { object: value !== null && typeof value === "object" && !Array.isArray(value), array: Array.isArray(value), string: typeof value === "string", number: Number.isFinite(value), integer: Number.isSafeInteger(value), boolean: typeof value === "boolean", null: value === null };
  if (schema.type && (!Object.hasOwn(types, schema.type) || !types[schema.type])) return false;
  if (typeof value === "number" && ((schema.minimum !== undefined && value < schema.minimum) || (schema.maximum !== undefined && value > schema.maximum))) return false;
  if (typeof value === "string" && ((schema.minLength !== undefined && [...value].length < schema.minLength) || (schema.maxLength !== undefined && [...value].length > schema.maxLength))) return false;
  if (Array.isArray(value)) {
    if ((schema.minItems !== undefined && value.length < schema.minItems) || (schema.maxItems !== undefined && value.length > schema.maxItems)) return false;
    if (schema.items && !value.every(v => validate(schema.items, v, depth + 1))) return false;
  } else if (types.object) {
    if (schema.required && (!Array.isArray(schema.required) || !schema.required.every(k => typeof k === "string" && Object.hasOwn(value, k)))) return false;
    const props = schema.properties || {};
    for (const [k, v] of Object.entries(value)) {
      if (Object.hasOwn(props, k)) { if (!validate(props[k], v, depth + 1)) return false; }
      else if (schema.additionalProperties === false) return false;
      else if (schema.additionalProperties && typeof schema.additionalProperties === "object" && !validate(schema.additionalProperties, v, depth + 1)) return false;
    }
  }
  return true;
}

async function protocol(send,config,operation,params,requestedVersion="2024-11-05"){
  const init = await send("initialize", { protocolVersion: requestedVersion, capabilities: {}, clientInfo: { name: "geminova", version: "0.2.1" } });
  if (!["2024-11-05", "2025-03-26", "2025-06-18"].includes(init?.protocolVersion)) throw Error("Unsupported MCP version");
  await send("notifications/initialized", {}, true, init.protocolVersion);
  const tools = []; let cursor;
  do {
    const page = await send("tools/list", cursor ? { cursor } : {});
    if (!Array.isArray(page?.tools) || tools.length + page.tools.length > 256) throw Error("Invalid tool list");
    tools.push(...page.tools); cursor = page.nextCursor;
    if (cursor && typeof cursor !== "string") throw Error("Invalid cursor");
  } while (cursor && tools.length < 256);
  if (cursor) throw Error("Tool list limit");
  const allowed = new Set(Array.isArray(config.allow) ? config.allow : []);
  const visible = tools.filter(t => typeof t?.name === "string" && allowed.has(t.name) && t.inputSchema?.type === "object");
  if (operation === "list") return visible;
  if (operation !== "call") throw Error("Unknown operation");
  const tool = visible.find(t => t.name === params.name);
  if (!tool || !validate(tool.inputSchema, params.arguments)) throw Error("Tool denied or arguments invalid");
  return await send("tools/call", { name: tool.name, arguments: params.arguments });
}
async function session(config, operation, params = {}) {
  if (config?.url) return require("./http-mcp.cjs").httpSession(config,operation,params,protocol);
  if (!config || typeof config.command !== "string" || !Array.isArray(config.args) || !config.args.every(x => typeof x === "string")) throw Error("Invalid server configuration");
  const child = spawn(config.command, config.args, { shell: false, stdio: ["pipe", "pipe", "ignore"], env: process.env });
  let seq = 0, buffer = "", bytes = 0, ended = false;
  const pending = new Map(), decoder = new StringDecoder("utf8");
  function fail() { ended = true; for (const p of pending.values()) p.reject(Error("MCP transport closed")); pending.clear(); }
  child.on("error", fail); child.on("exit", fail); child.stdin.on("error", fail);
  child.stdout.on("data", chunk => {
    bytes += chunk.length;
    if (bytes > MAX) { fail(); child.kill(); return; }
    buffer += decoder.write(chunk);
    let i;
    while ((i = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, i); buffer = buffer.slice(i + 1);
      let msg; try { msg = JSON.parse(line); } catch { fail(); child.kill(); return; }
      if (msg.method && msg.id !== undefined) {
        child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, error: { code: -32601, message: "Unsupported method" } }) + "\n");
      } else if (pending.has(msg.id)) {
        const p = pending.get(msg.id); pending.delete(msg.id);
        if (msg.error) p.reject(Error("MCP request failed")); else p.resolve(msg.result);
      }
    }
  });
  function send(method, data, notification = false) {
    if (ended) return Promise.reject(Error("MCP transport closed"));
    const msg = { jsonrpc: "2.0", method, params: data };
    if (notification) { child.stdin.write(JSON.stringify(msg) + "\n"); return Promise.resolve(); }
    const id = ++seq; msg.id = id;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      child.stdin.write(JSON.stringify(msg) + "\n");
    });
  }
  let timer;
  try {
    return await Promise.race([
      protocol(send,config,operation,params),
      new Promise((_, reject) => { timer = setTimeout(() => reject(Error("MCP timeout")), 30000); })
    ]);
  } finally { clearTimeout(timer); fail(); child.kill(); }
}
module.exports = { validate, session, protocol, MAX };
