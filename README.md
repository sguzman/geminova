# Geminova

Standalone Firefox extension for Gemini automation and local MCP integration.

## Features

- Lite Signals for conservative conversation state detection.
- Auto Continue with persistent arming, status markers, timed waits and duplicate prevention.
- Force Attach for explicitly attaching clipboard text as a file.
- Local MCP discovery and reviewed, allowlisted tool calls through Firefox native messaging.

## Install and development

Download [geminova-0.1.4-temporary.xpi](https://raw.githubusercontent.com/sguzman/geminova/main/builds/geminova-0.1.4-temporary.xpi). Open about:debugging → This Firefox → Load Temporary Add-on and select the downloaded XPI. The movable on-page HUD provides controls on Gemini. Temporary installation ends when Firefox restarts.

[Local MCP installation](docs/local-mcp.md) covers the optional Linux host and its permissions. [Combined browser checks](docs/browser-qa.md) cover live behavior. Gemini DOM compatibility and actual Firefox native messaging remain subject to live verification.

Run offline checks with `node --test tests/*.test.cjs` using Node.js 22 or newer. No npm dependencies are required.

[Roadmap and handoff](ROADMAP.md) · [Continuation contract](docs/continuation.md) · [Lite Signals](docs/lite-signals.md) · [Auto Continue](docs/auto-continue.md)

Geminova has no runtime dependencies on other projects. Keep credentials, private chats and local filesystem contents out of this repository. See LICENSE.
