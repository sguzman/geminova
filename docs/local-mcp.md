# Local MCP

Geminova uses Firefox native messaging and a dependency-free Node.js 22+ host. Linux Firefox registration is supported. The browser never receives server commands or credentials. Server processes run locally with the permissions of the current user. Configure only trusted servers.

## Install

Keep the checkout or extracted `geminova-local-mcp.zip` in a permanent directory. From that directory run

```sh
node host/install.cjs
```

The installer creates the Firefox native host registration and an empty `~/.config/geminova/servers.json` if absent. It refuses to overwrite an existing registration. Edit the configuration to name trusted servers and explicitly allow tool names. Use absolute paths. The following example runs the bundled server. Replace the paths with your own, including the directory that may be read.

```json
{
  "servers": {
    "local": {
      "command": "/usr/bin/node",
      "args": ["/absolute/path/to/geminova/host/example-server.cjs", "/absolute/path/to/test-directory"],
      "allow": ["read_text", "node_version"]
    }
  }
}
```

The example server reads files up to 16 KiB under the configured root and runs Node with the fixed `--version` argument. It does not accept arbitrary commands. Other trusted stdio MCP servers can be configured with the same format. Server startup and tool execution occur for each request. Only a limited JSON Schema subset is supported. Unknown constraints cause calls to be denied.

## Use

Open the Gemini tab and the Geminova popup. In Local MCP, enter the configured server name and select List allowed tools. Copy the displayed schemas into the conversation if needed. Ask Gemini to propose one tool call in a JSON code block with this shape

```json
{"geminova_tool":{"server":"local","name":"read_text","arguments":{"path":"sample.txt"}}}
```

Select Review latest proposal. Check the server, tool and arguments, then select Approve and run. Keep the popup open until it reports the result. A successful result is staged in the same conversation's empty composer when safe. Review it and send manually. If staging fails, the result is available in the popup to copy. Tool output is untrusted. Requests are never executed automatically. A proposal is reserved before execution and cannot be retried from the same response. After an uncertain outcome, check the local tool before asking for a new proposal.

To unregister, run `node host/install.cjs remove`. Configuration is retained. Remove the temporary extension in Firefox's about:debugging to roll it back.

## Smoke check

Use a disposable directory with a harmless `sample.txt`. List tools, approve a read of that file, and confirm the staged result. Repeat with `node_version` and empty arguments. Confirm no result is automatically sent and an unapproved tool is denied. Combine this with the browser checks in browser-qa.md. Actual Firefox native messaging and Gemini ingestion require a live browser check.
