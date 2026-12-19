# Geminova

Standalone Firefox extension for Gemini automation and local MCP integration.

## Firefox

Load [geminova-0.3.5-temporary.zip](https://raw.githubusercontent.com/sguzman/geminova/main/builds/geminova-0.3.5-temporary.zip) through **about:debugging → This Firefox → Load Temporary Add-on**. Refresh Gemini. The temporary installation ends when Firefox restarts.

## Local MCP

On Linux with Nix flakes enabled, run

```sh
nix run github:sguzman/geminova
```

The command registers the native bridge and verifies built-in `hello` and `local_time` discovery. No background service needs to be left running. Open **Local MCP** in the HUD and select **List tools**.

[Local MCP configuration](docs/local-mcp.md) covers existing servers, declarative Nix configuration and removal. [Paste-ready Gemini instructions](docs/gemini-custom-instructions.md) describe tool proposals and status markers.

## Controls

The movable HUD provides Auto Continue, Force Attach with Alt+R, and Local MCP review. Wait settings use milliseconds. Dry Run stages continuation text or an MCP result attachment without sending. Approved MCP batches return a single attached text file after the configured wait and random delay.

Run offline checks with `node --test tests/*.test.cjs` or `nix flake check`. [Roadmap](ROADMAP.md) records verification and pending live checks.
