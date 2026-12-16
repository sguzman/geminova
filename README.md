# Geminova

Standalone Firefox extension for Gemini automation and local MCP integration.

**Status:** G01–G03 foundation, auto-continue and force attach implemented; offline CI and live verification pending. Target: v0.1.0, a usable Gemini-only extension.

## Scope

1. Lite Signals — minimal, conservative recognition of Gemini conversation state.
2. Auto Continue — familiar status-marker-driven continuation with persistent arming.
3. Force Attach — explicitly initiated clipboard-text-to-file attachment.
4. Local MCP — permission-controlled local tool discovery, execution and result return.

Geminova is independent. No changes to or runtime dependencies on Chat Signals, Chatarium, Script Monkey, Vulpra or other existing projects. No ChatGPT support, cross-provider framework, extensive HUD, or unrelated features.

## Development

- [Roadmap and current state](ROADMAP.md)
- [Continuation behavior contract](docs/continuation.md)
- [Agent and QA policy](AGENTS.md)
- [Lite Signals and provisional selectors](docs/lite-signals.md)
- [Auto Continue implementation and limitations](docs/auto-continue.md)
- [Combined browser QA and installation](docs/browser-qa.md)

Offline checks: `node --test tests/*.test.cjs` (no npm dependencies).

Plain modular JavaScript for the Firefox extension, no npm build pipeline by default; a small Rust native messaging host for local MCP is the planned approach, subject to feasibility. Actual Gemini DOM compatibility must be validated; no live functionality is claimed yet.

See LICENSE for licensing. No credentials, private conversation captures, or local filesystem contents in this public repository.
