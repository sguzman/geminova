# Local MCP with Nix

On Linux with Nix flakes enabled, run

```sh
nix run github:sguzman/geminova
```

This builds the bridge, registers it with Firefox for your user, creates a Nix GC root, and tests discovery of `hello` and `local_time`. No daemon needs to stay running. Firefox starts the native bridge when Geminova requests a tool. The command replaces an earlier Geminova registration when it recognizes it and preserves server configuration.

Refresh Gemini with the current Geminova build loaded. Open **Local MCP** in the HUD, enter the server name printed by the command, and select **List tools**. The default is `local`. If that name already belongs to another configured server, the built-ins use `geminova_builtin`.

Ask Gemini to propose `hello` and `local_time` together. Geminova detects the proposal automatically and opens the HUD preview. Arm Geminova, review every call and select **Approve batch and send results**. Tree and Code views are supported. Calls run sequentially. The combined results are cached locally and attached as one `geminova-mcp-*.txt` file. Once the upload is confirmed, Geminova waits the configured default milliseconds plus a random delay up to the configured maximum, then submits the attachment. Dry Run attaches the file and never submits.

**Copy schemas** copies the discovered tool schemas for Gemini. The [custom instructions](gemini-custom-instructions.md) explain the proposal format.

If a tool outcome is uncertain, Geminova stops the batch. Check the local tool before requesting another call. The HUD can save partial cached results for inspection. If uploading or sending is unconfirmed, inspect the composer before taking action. Complete cached results can be attached again after clearing any existing draft or attachment. An uncertain send is never retried automatically. Cached files are removed after acknowledged submission, explicit clearing, or the hourly cleanup of entries older than 24 hours. The call journal retains duplicate-prevention reservations separately.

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
