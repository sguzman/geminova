# Auto Continue behavior contract

Goal: match the user's established ChatGPT continuation experience on Gemini, not reproduce any existing extension's code. The following requirements describe desired behavior, not verified existing Gemini capabilities.

## Protocol

Recognize only a standalone, final status marker in the latest completed assistant answer, outside quoted/code/example content. Do not scan user messages, older replies, streaming partials, tool output, or hidden content. Ambiguous/missing markers mean hold. Reasoning and milestone lines preceding the final marker are metadata, not send triggers.

| Marker | Behavior |
|---|---|
| [[CONTINUE]] | Submit exactly one Continue turn when armed and the conversation is safely ready |
| [[WAITING]] | Schedule next Continue at configured default retry interval |
| [[WAITING: 30s]], [[WAITING: 5m]], [[WAITING: 2h]] | Schedule next Continue after explicit interval |
| [[ALL_DONE]] | Hold; no automatic submission |
| [[QA_REQUIRED]] | Hold for human inspection |
| [[INPUT_REQUIRED]] | Hold for human input |
| [[BLOCKED]] | Hold; report blocked |
| [[CONTEXT_LIMIT]] | Hold for handoff to new conversation |

Intervals must be positive integers with s, m, h, 1 second through 24 hours. Invalid values hold rather than silently retry. The default wait is configurable in milliseconds (300 ms initially). Continue and bare WAITING use this base. Explicit WAITING intervals use their specified duration. A single random delay from 0 to the configured maximum (5000 ms initially) is added after the base and retained with the deadline. Dry Run stages text without submitting. Use absolute deadline timestamps across reloads, not a chain of untracked timers. On a resumed overdue timer, revalidate the originating conversation/turn and current readiness; do not send a burst of missed retries.

Recognize [[REASONING: MEDIUM]], [[REASONING: HIGH]], [[REASONING: KEEP]] and optional [[MILESTONE]]. Initially show reasoning recommendation as metadata; only automate a Gemini reasoning/model control if a reliable, safe, user-approved mapping exists. Do not assert feature parity for unsupported controls.

## Arming and safety

- Off on first install, explicit arm/disarm. Persist user's arming preference across reloads and navigation; terminal markers and transient faults hold the controller, not silently flip the arming preference.
- Never auto-send based on an old completed turn when first arming or switching conversations. Require a fresh eligible turn, or explicit manual resume of the selected turn. Bind all pending work to conversation and stable response identity; cancel on conversation change, disarm, or superseding manual activity.
- Wait for positive evidence of completed response and usable composer/send control. Stop on errors, usage limits, login problems, uncertain state, nonempty user draft, or ongoing generation. No automatic bypass, blind retry, or forced model switch.
- Record one send intent per response identity durably before submission. Verify acknowledgment via observed user turn; uncertain dispatch holds rather than resends. Coordinate tabs so one conversation cannot dispatch twice. Clear pending intent only through verified outcome or explicit manual reset.
- Send literal Continue by default, with optional configurable continuation text. Avoid modifying user drafts. Manual interaction takes precedence.
- Compact controls: arm/disarm, current state, last decision, next retry countdown, explicit resume/cancel, and diagnostic export with redaction. No elaborate HUD.

## Automated cases

Test all markers, invalid durations, trailing whitespace, quoted markers, code fences, missing marker, duplicate/streaming events, stale replies, reload and navigation, multi-tab races, pending manual drafts, usage cap/error, disarm, terminal hold without preference loss, timeout ambiguity, and lost send acknowledgment. Simulate delayed timers with fake clocks. DOM fixture tests must distinguish synthetic fixtures from actual captured Gemini evidence.

## Live acceptance

With a disposable Gemini conversation, validate a short multi-turn continuation sequence, one timed wait, terminal hold with arming preserved, manual draft protection, and no duplicate send. User should only have to perform a short consolidated test after automated checks and packaging are ready.
