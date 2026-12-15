# Geminova maintainer instructions

The user delegates project execution, not GitHub account ownership. Keep this repository self-contained. Read ROADMAP.md and docs/continuation.md at the beginning of each continuation; execute the next unfinished tranche within the approved v0.1.0 scope.

## Operating rules

- Do not revive, modify, or make runtime dependencies on existing projects. Do not add other AI providers or speculative features.
- Prefer useful implementation over process overhead. Keep one roadmap and small modules; no redundant administrative artifacts.
- Persist changes promptly on the designated repository branch. Verify commits and files via readback. Track completed, pending, blocked and unverified separately; never invent tests, builds, deployments, or progress.
- Automated tests and static checks first. Test pure state machines with deterministic fixtures and mock MCP transport. Use real Gemini evidence only when available; never pass synthetic DOM fixtures off as live verification.
- Human QA is scarce: target one combined browser test for G01–G03 and one MCP/final test for G04–G05. Batch failures and reproduce offline wherever possible. No repeated speculative selector patches followed by one-off user testing. Request a single diagnostic bundle when evidence is genuinely necessary. If stuck, report the specific missing evidence and do not loop.
- Provide a ready-to-install artifact or concise reproducible installation route, short consolidated test instructions, and safe rollback where relevant. Keep diagnostics local and redact private data before sharing.
- Keep arming behavior and status markers familiar. Respect usage caps; no workaround to service restrictions. Treat model/site input as untrusted and keep local tool permissions explicit.
- Stop once the release acceptance criteria are met. Additional work needs a new user-approved scope.

## Reporting

Concise: changes, commit/build links, evidence, remaining work, whether user action is needed. For ongoing project turns, emit exactly one reasoning marker (MEDIUM, HIGH or KEEP) before optional MILESTONE, then exactly one status marker (CONTINUE, ALL_DONE, QA_REQUIRED, INPUT_REQUIRED, BLOCKED, CONTEXT_LIMIT or WAITING with optional valid duration). Use terminal status only when appropriate; CONTINUE while actionable work remains. Do not imply background execution. Preserve enough handoff context in ROADMAP.md for another session.
