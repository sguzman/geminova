# Geminova

Standalone Firefox extension for Gemini automation and local MCP integration.

## Firefox

Load [geminova-0.3.12-temporary.zip](https://raw.githubusercontent.com/sguzman/geminova/main/builds/geminova-0.3.12-temporary.zip) through **about:debugging → This Firefox → Load Temporary Add-on**. Refresh Gemini. The temporary installation ends when Firefox restarts.

## Local MCP

On Linux with Nix flakes enabled, run

```sh
nix run github:sguzman/geminova
```

The command registers the native bridge and verifies built-in `hello` and `local_time` discovery. No background service needs to be left running. Open **Local MCP** in the HUD and select **List tools**.

[Local MCP configuration](docs/local-mcp.md) covers existing servers, declarative Nix configuration and removal. [Paste-ready Gemini instructions](docs/gemini-custom-instructions.md) describe tool proposals and status markers.

## Controls

The movable HUD provides Auto Continue, Force Attach with Alt+R, and Local MCP review. Wait settings use milliseconds. Dry Run stages text without sending. After arming, Geminova automatically approves new requests for configured MCP tools by default, inserts results into Gemini’s text box, waits for the configured default and random delay, and submits. Turn off auto-approval in Settings to review each batch manually. Force Attach remains a separate manual feature.

Run offline checks with `node --test tests/*.test.cjs` or `nix flake check`. [Roadmap](ROADMAP.md) records verification and pending live checks.
