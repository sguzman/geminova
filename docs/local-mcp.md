# Local MCP

The optional Linux host uses Firefox native messaging and Node.js 22+. Local server processes run with your user permissions. Tool calls require an allowlist and explicit approval in the HUD. The browser never receives server commands.

## Install

Keep the checkout or extracted host archive in a permanent directory. From its root run `node host/install.cjs`. The installer registers the native host and adds a built-in server named `local` if that name is free. If it is occupied, the installer uses `geminova_builtin` when available. It prints the server name and preserves existing configurations. It refuses to overwrite an existing native registration.

For an older registration, run `node host/install.cjs remove` using the original installation, then install from the new permanent directory. Removal retains server configuration. Check that any retained absolute paths still point to the intended checkout. To unregister, run the same remove command.

## Try the tools

In the HUD, open Local MCP, enter the installed server name and select List tools. Select Copy schemas to copy the discovered server and tool schemas for pasting into Gemini. The built-in tools are `hello` with empty arguments and `local_time` with an optional `timeZone` such as `America/Mexico_City`. Without it, the host's local timezone is used.

Paste the [Gemini custom instructions](gemini-custom-instructions.md) into Instructions for Gemini. Then ask Gemini to propose hello. It should return one JSON code block followed by a standalone [[QA_REQUIRED]] line. For example

```json
{"geminova_tool":{"server":"local","name":"hello","arguments":{}}}
```

For time, ask for local_time in America/Mexico_City. The proposal should contain

```json
{"geminova_tool":{"server":"local","name":"local_time","arguments":{"timeZone":"America/Mexico_City"}}}
```

Select Review proposal, inspect the arguments and select Approve and run. A result is staged for manual sending if the same conversation has an empty composer. Otherwise copy the result from the HUD. A proposal cannot be executed twice. After an uncertain outcome, inspect the local tool before requesting another proposal.

## Add a server

Edit `~/.config/geminova/servers.json`. Add a named entry under `servers` with an absolute `command`, an `args` array and an explicit `allow` array of tool names. For example, the optional bundled file reader can be configured with

```json
{
  "servers": {
    "files": {
      "command": "/usr/bin/node",
      "args": ["/absolute/path/to/geminova/host/example-server.cjs", "/absolute/path/to/test-directory"],
      "allow": ["read_text", "node_version"]
    }
  }
}
```

Merge entries into your existing configuration. The example reads files up to 16 KiB under the specified root and runs Node with a fixed version argument. Unknown schema constraints are rejected. Each request starts the configured stdio server. Actual Firefox native messaging requires a live check.
