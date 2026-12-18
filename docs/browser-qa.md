# Focused live check

Use a disposable Gemini chat and harmless clipboard text. Load the [0.2.0 XPI](https://raw.githubusercontent.com/sguzman/geminova/main/builds/geminova-0.2.0-temporary.xpi) in about:debugging and refresh Gemini.

1. In HUD Settings, enable Dry Run and save. Arm, then ask Gemini to reply with a final standalone [[CONTINUE]] line. After the configured wait and random delay, Continue should appear in the composer without being sent. Clear the draft and disable Dry Run when finished.
2. Copy a short two-line sample, then press Alt+R on the Gemini page or click Force Attach. Look for the file chip and confirm no message was sent. If it fails, copy the redacted diagnostics from Settings and note the attachment status.
3. For the optional MCP check, follow [Local MCP](local-mcp.md). List tools and approve hello and local_time proposals. Results should remain drafts until manually sent.

Report only failures and the HUD status. Live upload ingestion and native messaging cannot be established by offline tests.
