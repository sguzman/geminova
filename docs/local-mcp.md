# Local MCP with Nix

On Linux with Nix flakes enabled, run

```sh
nix run github:sguzman/geminova
```

This builds the bridge, registers it with Firefox for your user, creates a Nix GC root, and tests discovery of `hello` and `local_time`. No daemon needs to stay running. Firefox starts the native bridge when Geminova requests a tool. The command replaces an earlier Geminova registration when it recognizes it and preserves server configuration.

Refresh Gemini with the current Geminova build loaded. Open **Local MCP** in the HUD, enter the server name printed by the command, and select **List tools**. The default is `local`. If that name already belongs to another configured server, the built-ins use `geminova_builtin`.

## Test in Gemini

1. Load the current ZIP through Firefox **about:debugging → This Firefox → Load Temporary Add-on**. Remove the older temporary add-on first if Firefox reports the same extension ID. Refresh the Gemini tab.
2. In **Settings**, leave **Auto-approve configured MCP tools when armed** on and **Dry run** off. Select **Save**, then **Arm** if disarmed.
3. Arming never runs an existing proposal or inserts a previous result. Send the prompt below in Gemini after arming. Once the response finishes, Geminova detects the proposal, runs the configured tools, inserts their results into the text box, waits for the default plus random milliseconds, and submits automatically. No per-batch approval is needed.
4. If auto-approval is off, review the proposal and select **Approve batch and send results**. Dry run stages results without submitting.
5. If submission is unconfirmed, inspect Gemini and the composer before retrying. An uncertain send is never repeated automatically. A matching cached draft can be resumed without rerunning tools. **Save cached results** is available for inspection.

Auto-approval applies to every tool in the local bridge's configured allowlists, including tools with side effects. Turn it off in Settings if you want per-batch review.

Prompt to send in Gemini

```text
Request both local MCP tools hello and local_time in one batch. Use server "local" and timezone "America/Mexico_City". Respond with this JSON in a fenced code block:

{"geminova_tools":[{"server":"local","name":"hello","arguments":{}},{"server":"local","name":"local_time","arguments":{"timeZone":"America/Mexico_City"}}]}

Then put [[QA_REQUIRED]] on its own final line. Wait for the results message before responding further.
```

Tree and Code views are supported. **Copy schemas** copies the discovered tool schemas for Gemini. The [custom instructions](gemini-custom-instructions.md) explain the proposal format.

If a tool outcome is uncertain, Geminova stops the batch. Check the local tool before requesting another call. The HUD can save partial cached results for inspection. An uncertain send is never retried automatically. Cached files are removed after acknowledged submission, explicit clearing, or the hourly cleanup of entries older than 24 hours. The call journal retains duplicate-prevention reservations separately.

## Commands

```sh
nix run github:sguzman/geminova -- status
nix run github:sguzman/geminova -- test
nix run github:sguzman/geminova -- remove
```

Status and test check registration and built-in discovery locally. Remove unregisters Geminova and removes its GC roots. It retains your server configuration.

## Existing MCP servers

Geminova is the Firefox-to-MCP bridge. It launches configured stdio servers on demand and can connect to already-running **Streamable HTTP** MCP servers on loopback. It does not start or manage those HTTP services. A running stdio process cannot be attached to via its existing pipes. Configure its command so the bridge can start a new instance, or expose an MCP HTTP endpoint.

For declarative configuration, the flake exports `lib.mkServerConfig`. In your own Nix configuration, with Geminova as a flake input, create a package like

```nix
geminova.lib.mkServerConfig pkgs {
  research = {
    url = "http://127.0.0.1:8765/mcp";
    allow = [ "search" ];
  };
  files = {
    command = "${pkgs.nodejs_22}/bin/node";
    args = [ "/absolute/path/to/your/mcp-server.cjs" ];
    allow = [ "read_text" ];
  };
}
```

Build that file and point the bridge at its absolute store path using

```sh
nix run github:sguzman/geminova -- --config /nix/store/your-config-path
```

The config path is remembered and store-backed configs are rooted. Alternatively, edit `~/.config/geminova/servers.json` using the same JSON structure. Servers require an explicit `allow` list. Use the actual tool names exposed by each server. HTTP URLs must use loopback, and redirects are rejected. Optional `headersFromEnv` maps header names to environment variable names. Ensure the Firefox process receives those variables. Keep secrets out of Nix store files.

Only approved proposals run. Tool arguments are checked against the server's schema using the supported subset. Unknown constraints deny calls. Each proposal can run once. If the outcome is uncertain, check the server before requesting another proposal.

Firefox installations confined by a sandbox may need native-messaging integration from their packaging system. The Nix command registers the standard Linux Firefox user manifest under `~/.mozilla/native-messaging-hosts`.
