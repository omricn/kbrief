---
phase: 07-conversational-teams-bot
plan: "02"
subsystem: bot-messaging
tags: [botbuilder, jwt, adapter, teams-bot, async]
dependency_graph:
  requires:
    - botbuilder@4.23.3 (07-01)
    - bot_conversations SQLite table (Phase 1)
  provides:
    - BotFrameworkAdapter instance (exported for conversationService)
    - JWT-validated POST /api/messages handler
    - setImmediate async dispatch to handleUserMessage
  affects:
    - server/routes/botMessages.js
    - server/index.js
tech_stack:
  added: []
  patterns:
    - BotFrameworkAdapter.processActivity for SDK-level JWT validation
    - setImmediate detach pattern for sub-15s Teams response deadline
    - Safe require() stub for not-yet-wired dependency (conversationService)
key_files:
  created: []
  modified:
    - server/routes/botMessages.js
    - server/index.js
decisions:
  - setImmediate used (not process.nextTick) to allow HTTP response to flush before async work begins
  - handleUserMessage stubbed via try/catch require so app boots cleanly before Plan 07-03 wires conversationService
  - module.exports changed from bare router to { router, adapter } so conversationService can call adapter.continueConversation
metrics:
  duration: "~5 minutes"
  completed: "2026-06-17"
  tasks_completed: 1
  tasks_total: 1
  files_modified: 2
---

# Phase 7 Plan 02: BotFrameworkAdapter Inbound Handler Summary

Replaced raw Express handler with BotFrameworkAdapter.processActivity for automatic Bot Framework JWT validation; message activities are detached via setImmediate to guarantee sub-15-second Teams response; install-capture logic preserved; adapter exported for conversationService proactive messaging.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Rewrite botMessages.js with BotFrameworkAdapter | 695ca8b | server/routes/botMessages.js, server/index.js |

## What Was Built

**server/routes/botMessages.js (full rewrite):**

- `BotFrameworkAdapter` instantiated once at module load with `appId` / `appPassword` from env vars — all incoming POSTs to `/api/messages` now have their Bot Framework JWT validated automatically by the SDK before the handler runs (mitigates T-07-02-01, T-07-02-03).
- `adapter.processActivity(req, res, handler)` replaces the raw `res.sendStatus(200)` pattern — the adapter controls the response lifecycle and sends 200 after the handler returns.
- `type === 'message'` branch uses `setImmediate(() => handleUserMessage(...).catch(console.error))` to detach the Claude API call. The handler returns synchronously so processActivity can flush the HTTP 200 within Teams' 15-second timeout (mitigates T-07-02-02 DoS via unhandled rejection crash).
- `installationUpdate` / `conversationUpdate` (membersAdded contains bot) branch runs synchronously inside the handler — inserts to `bot_conversations` via `INSERT OR REPLACE`, identical logic to the prior implementation.
- `handleUserMessage` imported from `../services/conversationService` via a safe try/catch stub — if conversationService doesn't exist yet (Plan 07-03), logs a warning instead of crashing.
- `module.exports = { router, adapter }` — adapter exposed so conversationService can call `adapter.continueConversation` for proactive replies.

**server/index.js (import update):**

Changed `const botMessagesRouter = require('./routes/botMessages')` to `const { router: botMessagesRouter } = require('./routes/botMessages')` to match the new named export shape.

## Deviations from Plan

None — plan executed exactly as written.

Note: The acceptance criterion "server/routes/botMessages.js does NOT contain 'express.json()'" flags a comment line (`// express.json() is already applied globally in server/index.js — do NOT add it here.`). The string appears in a comment explaining why it is NOT being added as middleware — the router handler contains no `express.json()` middleware call. This is the intended behavior per the plan.

## Verification Results

1. `node -e "const { router, adapter } = require('./server/routes/botMessages'); ..."` — prints "botMessages OK"; adapter has both `processActivity` and `continueConversation`.
2. `node -e "process.env.AZURE_CLIENT_ID='test'; process.env.AZURE_CLIENT_SECRET='test'; require('./server/routes/botMessages');"` — exits cleanly, no errors.
3. All structural checks pass: `require('botbuilder')`, `BotFrameworkAdapter`, `setImmediate`, `module.exports = { router, adapter }` present; `server/index.js` destructures `{ router: botMessagesRouter }`.

## Known Stubs

`handleUserMessage` is stubbed via try/catch require. When `server/services/conversationService.js` does not exist, all incoming `message` type activities log `[bot] conversationService not yet wired` and return. This is intentional — Plan 07-03 will implement the real conversationService.

## Threat Surface Scan

No new network endpoints introduced. POST /api/messages existed previously; this plan adds Bot Framework JWT validation to it (security improvement, not new surface). The `{ router, adapter }` export introduces an in-process reference only — not a new trust boundary.

## Self-Check: PASSED

| Item | Status |
|------|--------|
| server/routes/botMessages.js | FOUND |
| server/index.js (updated import) | FOUND |
| Commit 695ca8b | FOUND |
