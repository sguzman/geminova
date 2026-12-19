# Current work — 0.3.6

- [x] Correct send-control detection for expanded composer drafts.
- [x] Retry control discovery briefly and attempt focused Enter once when no button is identifiable.
- [x] Report staged text and file delivery accurately.
- [x] Add regression tests for scoped send detection and Enter fallback.
- [ ] Verify live Firefox/Gemini submission and automatic file attachment.

The user saw text staged in the composer with send control unconfirmed. Automatic file attachment remains unverified.

# Current work — 0.3.5

- [x] Try Gemini's upload menu when no file input can be selected.
- [x] Intercept the synthetic file-input click during that operation and assign the approved file.
- [x] Offer an explicit text-box fallback for complete cached results, with delay and dry-run support.
- [x] Test the upload-menu interception and text delivery with simulated DOM events.
- [ ] Verify automatic attachment and submission in live Firefox/Gemini.

The user confirmed manual file upload and submission worked. Automatic upload remains unverified. The text fallback is limited to 32 KiB to avoid freezing Firefox on large results.

# Current work — 0.3.4

- [x] Replace synthetic clipboard paste with file drop when no unique upload input is available.
- [x] Discover file inputs in component shadow roots and improve Gemini input selection.
- [x] Add a cached-file manual attachment path with explicit sending and no repeated tool calls.
- [x] Document the exact controls and recovery steps.
- [ ] Confirm upload and submission in live Firefox/Gemini.

The user observed paste-file-unavailable in 0.3.3. Automatic Gemini upload remains unverified.

# Current work — 0.3.3

- [x] Replace direct page-realm file construction with clean DOM constructors and a Firefox cloneInto fallback.
- [x] Report the exact upload step when attachment creation or dispatch fails.
- [x] Document the complete arm, prompt, approval and submission workflow.
- [ ] Verify file attachment and submission in live Firefox/Gemini.

The user reported an attachment-upload exception in 0.3.2. The precise live exception remains unconfirmed.

# Current work — 0.3.2

- [x] Address reported approval clicks with window capture and immediate inline feedback.
- [x] Show the failing phase and error category on interrupted batches.
- [x] Bound proposal and native call waits; retain uncertain reservations.
- [x] Exercise two approved calls through the actual native host with duplicate prevention.
- [ ] Confirm approval and attachment delivery in live Firefox/Gemini.

The precise cause of the user's live failure is unconfirmed. Version 0.3.2 isolates the approval control from page click handlers and exposes the next failing phase if delivery is held.

# Current work — 0.3.1

- [x] Detect a bounded batch of up to eight distinct MCP calls.
- [x] Show all calls and require approval before execution.
- [x] Cache results locally and attach one text file to the same conversation.
- [x] Apply the default and random millisecond waits before submission, honoring Dry Run.
- [x] Hold uncertain calls and sends, prevent repeated execution, and expire abandoned caches.
- [x] Update Gemini instructions and add offline batch, delay and failure tests.
- [ ] Verify attachment upload and acknowledgment in the user's live Gemini session.

The native bridge and Nix registration are unchanged. Live attachment-only submission remains unverified.

# Current work — 0.3.0

- [x] Implement automatic MCP proposal discovery for JSON code and tree views.
- [x] Traverse Firefox shadow roots and support matching embedded viewer frames.
- [x] Open the HUD preview automatically while retaining explicit tool approval.
- [x] Add offline tests for tree rows, collapsed empty arguments, code and closed shadow roots.
- [ ] Confirm automatic detection in the user's live Gemini view.

The user reported that automatic review still failed and copying Gemini's JSON crashed Firefox. The manual fallback has been removed. The new implementation does not use the clipboard for tool proposals. Existing Nix registration remains valid. Browser DOM compatibility is unverified until tested on the actual Gemini page.

# Current work — 0.2.3

- [x] Add manual JSON proposal review when Gemini's viewer cannot be read.
- [x] Bind pasted proposals to the current response and retain explicit approval and duplicate prevention.
- [x] Test pasted proposal validation and response changes offline.
- [ ] Confirm one approved call in the user's Firefox session.

User reports the 0.2.2 JSON viewer path still fails. Copy the JSON from Gemini's card, open Local MCP → Paste a proposal manually, paste, select Review pasted JSON, then Approve and run. The Nix bridge is unchanged.

# Current work — 0.2.2

- [x] User confirmed Nix build, native registration and discovery of hello and local_time in Firefox.
- [x] Address reported stalled proposal review with Gemini's JSON Tree view.
- [x] Review can switch the scoped JSON viewer to Code and read code editor text.
- [x] Offline tests cover view switching and nested code blocks.
- [ ] Confirm live proposal review and one approved tool call.

The screenshot shows the JSON Tree view. Its exact DOM is unverified. Review now attempts the Code tab when no request is found. If needed, select Code manually. Existing Nix registration can remain in place for this extension-only change.

# Current work — Nix MCP bridge

- [x] Add Nix package and default `nix run` registration with persistent GC roots.
- [x] Automatically expose hello and local_time without a separate host installation.
- [x] Support configured stdio and loopback Streamable HTTP MCP servers.
- [x] Add declarative server configuration helper and document registration and removal.
- [x] Test registration in an isolated home, MCP discovery, HTTP protocol and allowlists with Node fixtures.
- [ ] Verify the actual Nix build and registration on a Nix system.
- [ ] Confirm Firefox List tools and approved calls in the user's Gemini session.

The development environment has no Nix executable. The registration test uses a simulated nix-store, and HTTP tests use a mock transport. The user reported List tools failed with the previous manually installed host. Run `nix run github:sguzman/geminova` for the new registration, then refresh Gemini and list tools. See docs/local-mcp.md.

# Current work — 0.2.1

- [x] Add explicit built-in tool schemas and invocation examples to Gemini instructions.
- [x] Add Copy schemas to the HUD after tool discovery.
- [x] Use the same latest-response selection for MCP proposal review and signals.
- [ ] Confirm Firefox native messaging and proposal approval in a live Gemini chat.

# Current work — 0.2.0

- [x] Millisecond default wait and configurable maximum random delay, sampled once per turn.
- [x] Dry Run stages the continuation without submitting.
- [x] Alt+R Force Attach shortcut and Firefox transfer handling improvements.
- [x] Built-in hello and timezone-aware local_time MCP tools, with extensible server configuration.
- [x] Paste-ready Gemini custom instructions in docs/gemini-custom-instructions.md.
- [x] Offline regression tests for settings, scheduling, dry-run reservations and MCP tools.
- [ ] Live confirmation of Force Attach and Firefox native messaging. Gemini behavior remains unverified.

The previous build's default wait value is migrated as milliseconds. Explicit WAITING durations retain their protocol units. See docs/browser-qa.md for one focused live check.

# v0.1.0 — bounded initial campaign

Created 2026-12-15. This is the single source of truth for work status. Update evidence and next step with every completed tranche. Do not open-endedly expand this campaign.

| ID | Deliverable | State | Acceptance evidence |
|---|---|---|---|
| G00 | Project organization and contracts | Complete | README, this roadmap, AGENTS, continuation contract |
| G01 | Extension skeleton + Lite Signals | Implemented; live verification deferred | Loadable extension; fixture-driven state detection; conservative unknown state |
| G02 | Auto Continue | Implemented; live verification deferred | Parser, state machine, persistence and duplicate-prevention tests; controls and status |
| G03 | Force Attach | Implemented; offline CI passed; live QA required | UTF-8 text file generation; explicit clipboard action; attachment confirmation; no composer fallback |
| G04 | Local MCP bridge | Implemented; live Firefox check pending | Native host, explicit allowlist and approval, bounded calls, schema checks, stdio and native-frame tests |
| G05 | Integrated QA and release | Release candidate prepared; live checks pending | CI packages extension and local host; combined browser and MCP instructions in docs/browser-qa.md |

## Execution order

G01 → G02 → G03 → G04 → G05. G01–G03 should be tested together in the first live browser session, only after offline checks are green. G04 may require its own local installation/authorization check, preferably combined with final regression. Target at most two planned human QA sessions, not a promise that unforeseen incompatibilities cannot arise. If a test fails, exhaust available automated diagnosis before requesting another session. Never label an untested Gemini integration working.

## Architecture decisions

- Firefox-only, Gemini-only, initially gemini.google.com. Use narrowly scoped permissions.
- Separate DOM adapter, pure signal classifier, continuation controller, attachment module, settings/storage, and optional native host. Shared code only where necessary within Geminova.
- Plain JavaScript with dependency-free tests where practical; no npm toolchain by default. Use reproducible packaging and CI as available.
- Lite Signals states: idle, generating, completed, blocked, unknown. Distinguish observed evidence from inferred state. Never infer completion merely from a timeout or an absent spinner.
- Movable, collapsible on-page HUD for status and controls. The toolbar popup remains available as a fallback. Keep controls familiar, arming explicit and persistent.
- Native messaging for MCP is the initial design choice; confirm Firefox installation mechanics, transport feasibility, and tool schema handling before implementation. Local host is separate and optional.
- No unrestricted page-to-shell bridge. Treat webpage/model text as untrusted; validate structured requests; deny unauthorized tools/paths; explicit approval for sensitive side effects and command execution; prevent duplicate/replayed calls; limit output and avoid logging secrets. No network listener by default. Return tool results only to the intended conversation with authorization. Never expose credentials to the page.
- Stop on Gemini usage caps, authentication problems, errors or ambiguity; no attempts to evade service restrictions.

## Release gate

A single documented install procedure and packaged extension; all available automated tests pass; user can arm and run a multi-turn marker workflow, attach clipboard text, and invoke an approved local read and harmless command through MCP, with results received. Verify no cross-chat duplicate sends and stop/hold behavior. Record exact artifact/commit, tested environment and remaining caveats. No extra milestones after acceptance without user authorization.

## Current state / handoff

G00–G04 implemented. G01–G03 previously passed offline CI in run 49695333323. G04 adds a Linux Firefox native host, Node.js stdio MCP transport, allowlisted tools, explicit per-proposal approval, durable duplicate prevention and a bundled example server. The host uses a limited JSON Schema subset and denies unknown constraints. Offline regression passed 36 tests, including an isolated native registration/frame check and MCP read and fixed command checks. G05 packages and documents the combined release checks. Candidate commit 18eb9aaecef2ce67fbae5ff5ddaec6304bb12e3e passed CI run 49967023722. Artifact 17075529407 (geminova-qa) contains the extension, local MCP package and checksums.

Live Gemini DOM behavior, upload ingestion and Firefox native messaging remain unverified. Next: collect one combined report using docs/browser-qa.md and docs/local-mcp.md. Resolve evidenced failures offline where possible. Do not request repeated speculative QA. Release only after the gate is met.

### On-page HUD correction

User reported that the previous build required opening the toolbar popup and continuation only reached step 1. Added a draggable, collapsible HUD with persistent position, controls, settings and MCP review. Added handling for rendered soft breaks and the first turn of a newly armed chat. Offline tests pass. Live Gemini behavior remains unverified. Install builds/geminova-0.1.1-temporary.xpi and refresh Gemini.

### Composer correction

User reported continuation stopping with composer-not-empty and Force Attach returning composer-unavailable. Version 0.1.2 resolves the rich editor or an unambiguous textbox, permits completed responses without an empty-state send button, and waits briefly for the send button after insertion. HUD Settings includes redacted diagnostics. Offline tests pass. Actual Gemini DOM and upload behavior remain unverified.

### Version 0.1.3
User diagnostics reported three file inputs and ambiguous-file-input. The HUD title now shows the installed version. Upload selection uses a clear nearby input or a file-only paste when ambiguous. Response detection supports explicit message content and standalone final markers. Fast new replies are preserved across manual activity. Offline tests pass. Live Gemini behavior remains unverified.

### Version 0.1.4
The supplied diagnostics showed zero recognized turns despite a visible Gemini response. Added a fallback using standalone markers and nearby response-rating actions, explicit new-chat submission tracking across navigation, and expanded upload confirmation. File input metadata and transport are included in redacted diagnostics. Live behavior remains unverified.

### Version 0.1.5
The user reported that Continue was inserted but remained unsent. Added composer-scoped send control detection, including newly enabled or changed arrow buttons, with ambiguity and disarm safeguards. The HUD reports a held draft. Offline tests pass. Live sending remains unverified.

### Version 0.1.6
The user reported a held draft after insertion. Dispatch now tolerates editor replacement, narrowly ignores extension-owned input events, checks the composer under main, and can try the focused Enter handler once. Pre-dispatch failures release only their exact reservation while retaining the journal entry. Attempted submissions remain held until acknowledged. Live behavior remains unverified.

### Version 0.1.7
User confirmed 0.1.6 sent Continue and Gemini produced Step 2. The HUD remained in uncertain acknowledgment. A distinct stable completed response can now acknowledge the send when the rendered user turn is unavailable. Offline regression passes. Live acknowledgment in this build remains unverified.

### Version 0.3.7 — Automatic text delivery

- [x] Make approval run tools and insert their results directly into Gemini’s text box.
- [x] Remove attachment delivery and extra delivery buttons from the MCP workflow.
- [x] Wait for the configured default and random delays before submitting, with Dry Run holding the draft.
- [x] Recognize a stable changed assistant response when the visible turn count is unchanged.
- [x] Cover text delivery, cached results, uncertain sends and the native host in offline tests.
- [ ] Verify the packaged build in a live Firefox/Gemini session.

An unconfirmed send remains reserved to prevent duplicate submission. The existing 32 KiB text limit remains in place. The separate Force Attach feature is unchanged.

### Version 0.3.8 — Automatic MCP approval and text staging

- [x] Persist auto-approval for configured tools while armed, enabled by default.
- [x] Detect proposals and run approved batches without a per-batch click.
- [x] Insert single-line JSON and verify parsed results across editor text representations.
- [x] Resume matching cached drafts without rerunning tools or duplicating text.
- [x] Cover automatic approval, draft recovery and duplicate prevention offline.
- [ ] Verify the packaged build in a live Firefox/Gemini session.

Auto-approval covers configured allowlists, including any side-effecting tools the user configured. Dry Run still executes approved tools and holds the resulting draft without sending. The 32 KiB text limit remains in place.

### Version 0.3.9 — Repeated MCP requests

- [x] Track new observed turns so identical proposals can run again.
- [x] Preserve the current turn token across page reloads in the same tab.
- [x] Hold old proposals while a submitted turn is pending.
- [x] Recognize a new stable response-rating control when Gemini omits a plain reply from the turn adapter.
- [x] Test repeated requests, pending turns, reloads and rating acknowledgment offline.
- [ ] Verify two consecutive MCP batches in Firefox/Gemini.

The 0.3.8 live test confirmed one successful tool batch and reported a stalled repeat. The precise Gemini DOM remains unverified.

### Version 0.3.10 — Stable MCP reservations

- [x] Keep a response token stable across JSON viewer and turn-count changes.
- [x] Check reservations from older releases before executing an existing proposal.
- [x] Distinguish a rejected preflight from an uncertain native outcome.
- [x] Resume only unstarted calls after a rejected preflight, retaining earlier results.
- [x] Display the actual failure reason in the HUD.
- [x] Test reservation rejection, legacy protection and partial-batch resumption offline.
- [ ] Verify consecutive live batches in Firefox/Gemini.

The 0.3.9 report showed a local tool outcome warning. The exact native error was not visible in the screenshot. Unknown native outcomes remain blocked from automatic retry.

### Version 0.3.11 — Stable send guard

- [x] Compare the stable MCP turn token during waits instead of rendered text and count.
- [x] Recognize extension-owned draft input across editor formatting changes.
- [x] Recheck the actual proposal before submitting the staged results.
- [x] Test changing rendered views and genuine turn changes offline.
- [ ] Verify intermittent arming behavior in live Firefox/Gemini.

The user confirmed automatic payload submission with 0.3.10. The intermittent hold was consistent with a rendered-text/count change during the send guard.

### Version 0.3.12 — Arming boundary

- [x] Arming establishes a baseline and never automatically runs an existing proposal.
- [x] Require a new post-arm submission or generation and a fresh response before automatic MCP execution.
- [x] Ignore responses already generating when Arm is selected.
- [x] Clear stale HUD review and status on arming and disarming.
- [x] Test rearming, old drafts, new chats and subsequent tool turns offline.
- [x] Verify arming in live Firefox/Gemini.

The user confirmed 0.3.12 arms without staging an old result. The supplied screenshots also show a new hello/local_time batch submitted automatically and Gemini reporting both calls succeeded. Existing drafts are left untouched.
