# G01 Lite Signals

Read-only Firefox MV3 foundation. The popup shows a current classification and a reason; no auto-submit, clipboard access, local host, or external transmission is present. Content scripts run only on Gemini, with no additional API permissions requested.

## Detection and limitations

A visible stop control or busy latest response indicates generating. A visible alert/modal or sign-in gate blocks. Completion requires the latest visible turn to be an assistant response with text, visible feedback actions scoped inside it, a recognizable composer and send control, and no competing generation evidence. An absent spinner, elapsed time, or old response never proves completion. Disabled send on an empty composer is normal; sendEnabled and draft are separate evidence, not permission to dispatch. A new user turn, duplicate controls, missing controls, or unsupported route yields unknown. For now unsupported locales/layouts conservatively hold; no claim of language coverage.

Selectors are provisional and independently implemented, using public third-party descriptions as hints, not live DOM access. References reviewed 2026-12-15:
- https://github.com/YosefHayim/ai-browser-bridge/blob/main/src/features/providers/gemini/geminiPage.ts
- https://github.com/afumu/openteam/blob/main/src/content/sites/gemini.ts
- https://github.com/hicancan/gemini-web-skills/blob/main/SKILL.md
- https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json

The 18 synthetic fixture cases were exercised in the agent JavaScript runtime against the same function definitions used to construct signals.js. They are not browser tests, do not exercise a native DOM selector engine, and do not prove Firefox loadability. Run the committed Node suite with `node --test tests/*.test.cjs`; its additional manifest/path test is not included in the 18 reported fixture runs. G02 should add conversation/response identity, durable state and completion transition checks before any send. G03 integration QA will validate actual selectors and Firefox loadability in one combined session.

Temporary developer installation (not requested now): Firefox about:debugging → This Firefox → Load Temporary Add-on → extension/manifest.json. No signed release yet. Do not request human testing until the combined G01–G03 package is ready.
