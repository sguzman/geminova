# Geminova

Standalone Firefox extension for Gemini automation and local MCP integration.

## Install

Download [geminova-0.2.0-temporary.xpi](https://raw.githubusercontent.com/sguzman/geminova/main/builds/geminova-0.2.0-temporary.xpi). Open Firefox **about:debugging → This Firefox → Load Temporary Add-on** and select the XPI. Refresh Gemini. The temporary installation ends when Firefox restarts.

## Controls

- The movable on-page HUD arms Auto Continue and shows its state.
- Settings use milliseconds. The default wait is 300 ms, followed by a random extra delay from 0 to 5000 ms. Set the random maximum to 0 to disable jitter.
- Dry Run stages the continuation text without submitting it. Clear the draft before continuing.
- Force Attach uses the button or **Alt+R** to attach clipboard text as a file. Clipboard access happens only on request.
- Local MCP supports reviewed calls. The optional Linux host includes hello and local_time tools.

[Paste-ready Gemini custom instructions](docs/gemini-custom-instructions.md) · [Local MCP installation](docs/local-mcp.md) · [Roadmap](ROADMAP.md)

Run offline checks with `node --test tests/*.test.cjs` using Node.js 22 or newer. No npm dependencies are required. Live Gemini uploads and Firefox native messaging still need verification.
