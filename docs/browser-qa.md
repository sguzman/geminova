# Combined browser QA — G01–G03

Do not request live QA until offline workflow passes and its artifact is available. One disposable Gemini conversation, one short consolidated report. No production conversation data required.

1. Download [geminova-0.1.4-temporary.xpi](https://raw.githubusercontent.com/sguzman/geminova/main/builds/geminova-0.1.4-temporary.xpi). In Firefox open about:debugging → This Firefox → Load Temporary Add-on and select the downloaded .xpi. Refresh Gemini. This unsigned temporary extension is removed on Firefox restart.
2. Use the floating Geminova HUD on the Gemini page. Drag its header to move it. Verify idle state for a new chat, arm, then start a disposable conversation. Send this prompt manually: "For this test, reply with step 1 and a final standalone line [[CONTINUE]]. When I send Continue, reply step 2 and a final standalone line [[WAITING: 5s]]. On the next Continue, reply step 3 and a final standalone line [[ALL_DONE]]. Do not quote or format the markers." Observe generation, two automatic Continue messages total, and final armed hold. No duplicate messages. Note the HUD decision if it stops early.
3. Disarm. Copy a small harmless multi-line text sample with a non-ASCII character, press Alt+Shift+A (or popup Force Attach), verify a clipboard-*.txt chip appears, composer text is unchanged, and no message was sent. Then manually ask Gemini to read the file; check first and last lines. Repeat with a larger harmless clipboard sample if desired, verify last line; website file limits and model truncation are not controlled by the extension.
4. Report PASS/FAIL for signal, auto-continue, wait, final armed hold, attach and content. If failure, include popup decision and Force Attach status; redacted diagnostics can be copied from Settings. Avoid exposing private chats or clipboard contents. Stop after this consolidated report; no repeated speculative user QA.

Default shortcut Alt+Shift+A can be changed in Firefox add-on keyboard shortcuts. Clipboard access occurs only on explicit action; never background reads or auto-send for attachment. Force Attach attempts one compatible file input assignment or one file-only paste if no suitable input exists, then waits for a matching filename and absence of observed upload activity. It does not prove server-side content ingestion; the manual read test does. DOM selectors and upload indicators are provisional. File size capped at 8 MiB locally by default, not a claim about Gemini limits. No retry after uncertainty; check composer before trying again.


## Final combined check

After the above checks, use [Local MCP](local-mcp.md) to register the optional host and configure the bundled example against a disposable directory. Check discovery, one approved read, one approved fixed Node version command, and manual result sending. Report any failures together with the earlier checks. No live MCP or Gemini result is assumed from offline tests.
