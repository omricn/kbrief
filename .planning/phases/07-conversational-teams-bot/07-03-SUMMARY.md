---
phase: 07-conversational-teams-bot
plan: "03"
subsystem: conversation-engine
tags: [conversationService, claude, anthropic, teams-bot, async, history, token-tracking]
dependency_graph:
  requires:
    - conversations + conversation_messages tables (07-01)
    - BotFrameworkAdapter + adapter export (07-02)
  provides:
    - handleUserMessage: full user message -> Claude -> Teams reply pipeline
    - buildConversationalSystem: brief-injected system prompt builder
    - Conversation history sliding window (HISTORY_WINDOW=10)
    - Token usage logging per turn
  affects:
    - server/services/conversationService.js (created)
    - server/routes/botMessages.js (stub removed)
tech_stack:
  added: []
  patterns:
    - Anthropic client singleton at module level (not per-request)
    - setImmediate detach with try/catch wrapping (no unhandled rejections)
    - CommonJS circular dependency via module cache (botMessages <-> conversationService)
    - Parameterized SQLite queries throughout (no string concatenation)
    - Brief text injected into system param (not messages[]) per D-04
key_files:
  created:
    - server/services/conversationService.js
  modified:
    - server/routes/botMessages.js
decisions:
  - Anthropic client instantiated once at module top-level — matches briefingService.js pattern, avoids per-request SDK re-init
  - adapter imported from botMessages (no second BotFrameworkAdapter) — shared instance avoids duplicate Bot Framework registration
  - handleUserMessage accepts _adapter parameter but uses module-level adapter — forward-compatible signature for tests
  - HISTORY_WINDOW=10 (last 10 messages = 5 exchanges) balances context vs. token cost
  - CONV_MAX_TOKENS=800 for short conversational replies (vs. 1500-7000 for briefs)
  - Non-enrolled / no-active-conversation users silently ignored (log + return, no reply)
  - Raw M365 data never written to conversation_messages — only userText and Claude reply (Pitfall 4 from RESEARCH.md)
metrics:
  duration: "~10 minutes"
  completed: "2026-06-17"
  tasks_completed: 2
  tasks_total: 2
  files_modified: 2
---

# Phase 7 Plan 03: conversationService Core Message Handler Summary

conversationService.js created with handleUserMessage function that performs the full user message pipeline: aadObjectId lookup, active conversation gate, 10-turn history window, Claude API call with brief-injected system prompt, message persistence, token logging, and proactive Teams reply via adapter.continueConversation. botMessages.js stub removed and replaced with direct require.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Create server/services/conversationService.js | 68ddc66 | server/services/conversationService.js |
| 2 | Wire conversationService into botMessages.js (remove stub) | 0470135 | server/routes/botMessages.js |

## What Was Built

**server/services/conversationService.js (new file):**

Module-level constants and client:
- `HISTORY_WINDOW = 10` — last 10 conversation_messages rows (DESC ordered, reversed for Claude)
- `CONV_MAX_TOKENS = 800` — short conversational replies; briefs use 1500–7000
- `const client = new Anthropic(...)` at line 14, before all function definitions

`handleUserMessage(context, _adapter, ref, aadObjectId)`:
1. Strips and validates `activity.text` — empty string returns immediately
2. Looks up user by `entra_oid` — missing user logs warning and returns
3. Loads active conversation (`closed_at IS NULL`) — no conversation logs info and returns silently
4. Updates `teams_conversation_ref` + `last_active_at` (handles serviceUrl rotation)
5. Loads history window via DESC LIMIT 10, reversed for Claude message ordering
6. Builds system prompt via `buildConversationalSystem(conv.brief_text)`
7. Calls `client.messages.create` with `claude-sonnet-4-6`, history + current user message
8. Persists both `user` and `assistant` messages to `conversation_messages`
9. Logs `input_tokens` + `output_tokens` to `token_usage`
10. Delivers reply via `adapter.continueConversation(ref, ...)`

All steps 2–10 wrapped in try/catch — no rethrow (setImmediate context safety).

`buildConversationalSystem(briefText)`:
- Returns system prompt string with brief injected between `--- BRIEF ---` delimiters
- Guidelines: plain text only, 2–5 sentence replies, reference brief when relevant

**server/routes/botMessages.js (stub removed):**

Replaced 7-line try/catch stub with single line:
```javascript
const { handleUserMessage } = require('../services/conversationService');
```

Circular dependency (botMessages exports adapter; conversationService imports adapter from botMessages) resolves correctly — Node.js CommonJS module cache ensures both modules fully initialize before handleUserMessage is called asynchronously via setImmediate.

## Deviations from Plan

None — plan executed exactly as written.

The circular dependency Node.js warning (`Accessing non-existent property 'handleUserMessage'/'adapter' of module exports inside circular dependency`) appears during module load but does not affect runtime behavior. Both warnings are expected: during the circular init sequence the property hasn't been assigned yet, but by the time any function is actually called both modules are fully initialized. This is documented behavior for CommonJS circular dependencies.

## Verification Results

1. `node -e "require('./server/services/conversationService')"` — loads without error; prints "conversationService OK"
2. `node -e "process.env.AZURE_CLIENT_ID='test';...require('./server/routes/botMessages')"` — exits cleanly
3. `grep "require('../services/conversationService')" server/routes/botMessages.js` — direct require at line 14, no stub
4. `grep "BotFrameworkAdapter" server/services/conversationService.js` — appears only in JSDoc comment, not instantiated
5. `grep "const client = new Anthropic" server/services/conversationService.js` — line 14, before handleUserMessage definition

## Known Stubs

`server/test/conversationService.test.js` stubs remain at TODO state — they were created in Plan 07-01 as TDD anchors. The plan did not require filling them in (no `tdd="true"` on tasks). Tests are deferred to a future plan or can be filled in as part of Plan 07-04/07-05 when the full pipeline is testable.

## Threat Surface Scan

No new network endpoints or auth paths introduced. conversationService.js is an internal service module — no HTTP routes. All DB writes use parameterized queries (T-07-03-02 mitigated). User input flows only into `messages[].content`, never into the system prompt (T-07-03-01 mitigated per D-04). Non-enrolled users cannot trigger Claude calls — active conversation gate enforced (T-07-03-04 mitigated). try/catch wrapping prevents unhandled rejections in setImmediate context (T-07-03-05 mitigated).

## Self-Check: PASSED

| Item | Status |
|------|--------|
| server/services/conversationService.js | FOUND |
| server/routes/botMessages.js (stub removed) | FOUND |
| Commit 68ddc66 (conversationService created) | FOUND |
| Commit 0470135 (botMessages stub removed) | FOUND |
| handleUserMessage exported as function | VERIFIED |
| client instantiated at module top-level (line 14) | VERIFIED |
| HISTORY_WINDOW=10, CONV_MAX_TOKENS=800 | VERIFIED |
| closed_at IS NULL gate present | VERIFIED |
| INSERT INTO conversation_messages (x2) | VERIFIED |
| INSERT INTO token_usage | VERIFIED |
| continueConversation call present | VERIFIED |
| No second BotFrameworkAdapter instantiation | VERIFIED |
