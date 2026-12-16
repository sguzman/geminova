# v0.1.0 — bounded initial campaign

Created 2026-12-15. This is the single source of truth for work status. Update evidence and next step with every completed tranche. Do not open-endedly expand this campaign.

| ID | Deliverable | State | Acceptance evidence |
|---|---|---|---|
| G00 | Project organization and contracts | Complete | README, this roadmap, AGENTS, continuation contract |
| G01 | Extension skeleton + Lite Signals | Implemented; live verification deferred | Loadable extension; fixture-driven state detection; conservative unknown state |
| G02 | Auto Continue | Implemented; live verification deferred | Parser, state machine, persistence and duplicate-prevention tests; controls and status |
| G03 | Force Attach | Implemented; offline CI pending | UTF-8 text file generation; explicit clipboard action; attachment confirmation; no composer fallback |
| G04 | Local MCP bridge | Pending | Discovery, schema validation, authorization, result/error handling, bounded tool calls; mock server tests |
| G05 | Integrated QA and release | Pending | Automated regression suite, packaged install, live Gemini smoke checks, local MCP smoke check, release instructions |

## Execution order

G01 → G02 → G03 → G04 → G05. G01–G03 should be tested together in the first live browser session, only after offline checks are green. G04 may require its own local installation/authorization check, preferably combined with final regression. Target at most two planned human QA sessions, not a promise that unforeseen incompatibilities cannot arise. If a test fails, exhaust available automated diagnosis before requesting another session. Never label an untested Gemini integration working.

## Architecture decisions

- Firefox-only, Gemini-only, initially gemini.google.com. Use narrowly scoped permissions.
- Separate DOM adapter, pure signal classifier, continuation controller, attachment module, settings/storage, and optional native host. Shared code only where necessary within Geminova.
- Plain JavaScript with dependency-free tests where practical; no npm toolchain by default. Use reproducible packaging and CI as available.
- Lite Signals states: idle, generating, completed, blocked, unknown. Distinguish observed evidence from inferred state. Never infer completion merely from a timeout or an absent spinner.
- Minimal popup or compact status/control surface; no comprehensive HUD. Keep controls familiar, arming explicit and persistent.
- Native messaging for MCP is the initial design choice; confirm Firefox installation mechanics, transport feasibility, and tool schema handling before implementation. Local host is separate and optional.
- No unrestricted page-to-shell bridge. Treat webpage/model text as untrusted; validate structured requests; deny unauthorized tools/paths; explicit approval for sensitive side effects and command execution; prevent duplicate/replayed calls; limit output and avoid logging secrets. No network listener by default. Return tool results only to the intended conversation with authorization. Never expose credentials to the page.
- Stop on Gemini usage caps, authentication problems, errors or ambiguity; no attempts to evade service restrictions.

## Release gate

A single documented install procedure and packaged extension; all available automated tests pass; user can arm and run a multi-turn marker workflow, attach clipboard text, and invoke an approved local read and harmless command through MCP, with results received. Verify no cross-chat duplicate sends and stop/hold behavior. Record exact artifact/commit, tested environment and remaining caveats. No extra milestones after acceptance without user authorization.

## Current state / handoff

G00 complete. G01 and G02 implemented with 18 and 23 synthetic checks respectively. G03 implemented explicit clipboard-to-UTF-8-file attachment (popup and Alt+Shift+A), single transport and filename confirmation; provisional selectors, no live verification. Added offline CI and unsigned QA package workflow, plus docs/browser-qa.md. CI outcome must be verified before requesting first consolidated QA. Fixed historical attachment detection, ordinary attachment-button false positives, and internal input event counting in continuation integration by inspection; actual browser behavior remains unverified. G04–G05 pending. Next: verify CI, repair any offline failures, then request combined QA only if green. No human action requested until verified artifact exists.
