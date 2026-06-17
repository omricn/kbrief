---
phase: 07-conversational-teams-bot
plan: "01"
subsystem: database + dependencies
tags: [schema, sqlite, botbuilder, jest, tdd]
dependency_graph:
  requires: []
  provides:
    - conversations SQLite table
    - conversation_messages SQLite table
    - botbuilder@4.23.3 SDK installed in server/
    - jest test runner with conversationService stubs
  affects:
    - server/db/init.js
    - server/package.json
tech_stack:
  added:
    - botbuilder@4.23.3
    - jest@30.4.2 (devDependency)
  patterns:
    - CREATE TABLE IF NOT EXISTS for safe schema additions
    - CHECK constraint at DB level for role validation
    - TDD stubs that fail with Error('TODO') until implemented
key_files:
  created:
    - server/test/conversationService.test.js
  modified:
    - server/db/init.js
    - server/package.json
    - server/package-lock.json
decisions:
  - Used TEXT (not DATETIME) for date columns in conversations/conversation_messages to align with ISO string pattern used in conversationService
  - closed_at nullable with no DEFAULT (null = active conversation)
  - CHECK(role IN ('user','assistant')) enforced at DB level per threat model T-07-01-01
metrics:
  duration: "~8 minutes"
  completed: "2026-06-17"
  tasks_completed: 3
  tasks_total: 3
  files_modified: 4
---

# Phase 7 Plan 01: Schema Setup and SDK Prerequisites Summary

Two new SQLite conversation tables added to init.js, botbuilder@4.23.3 installed and verified importable, and jest installed with four failing TDD anchor stubs for conversationService.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Add conversations and conversation_messages tables | 1eafa64 | server/db/init.js |
| 2 | Install botbuilder@4.23.3 | 62ab63a | server/package.json, server/package-lock.json |
| 3 | Install jest and create test stubs | 58b0079 | server/package.json, server/test/conversationService.test.js |

## What Was Built

**Schema additions (server/db/init.js):**

Two tables appended inside the existing `db.exec()` template literal in `initDb()`:

- `conversations` — stores per-user conversation sessions: user_id FK, teams_conversation_id, teams_conversation_ref (serialized Activity for proactive messaging), brief_text (Claude-generated output only, per CLAUDE.md D-01), opened_at/last_active_at/closed_at as TEXT ISO strings. `closed_at` is nullable — null means active.
- `conversation_messages` — stores turn history: conversation_id FK, role TEXT with `CHECK(role IN ('user','assistant'))`, content TEXT, sent_at TEXT ISO string.

Both tables use `CREATE TABLE IF NOT EXISTS` — safe to call on existing production DBs.

**Dependencies:**
- `botbuilder@4.23.3` — added to server/dependencies; `BotFrameworkAdapter` and `TurnContext` confirmed importable
- `jest@30.4.2` — added to server/devDependencies; `"test": "jest"` script added

**TDD stubs (server/test/conversationService.test.js):**
Four describe blocks covering: `buildConversationalSystem`, `conversation lifecycle`, `classifyAndFetch`, `brief context`. All throw `new Error('TODO')` — will fail until Plan 07-03 implements real behavior.

## Deviations from Plan

None — plan executed exactly as written.

Note: `npm install` required using `node --use-system-ca` to work around corporate TLS certificate verification (common KramerAV network environment issue). This is a workaround for the system environment, not a code deviation.

## Verification Results

All four plan verification checks passed:

1. `node -e "require('./server/db/init').initDb();"` — prints "Database schema initialized" with no errors
2. Both `conversations` and `conversation_messages` appear in sqlite_master alongside all existing tables
3. `require('./server/node_modules/botbuilder')` — exports `BotFrameworkAdapter` and `TurnContext` (prints "botbuilder OK")
4. `cd server && npm test` — jest runs, reports 4 failing tests (TODO stubs), no module resolution errors

## Known Stubs

`server/test/conversationService.test.js` contains four intentional stubs that throw `Error('TODO')`. These are tracked anchors for Plan 07-03 and are expected to fail until then.

## Threat Surface Scan

No new network endpoints or auth paths introduced. Schema additions are server-boot-only DDL. `brief_text` column stores Claude-generated output (not raw M365 data) per CLAUDE.md constraint — covered by T-07-01-02 (accepted). `role` CHECK constraint implements T-07-01-01 mitigation.

## Self-Check: PASSED

| Item | Status |
|------|--------|
| server/db/init.js | FOUND |
| server/test/conversationService.test.js | FOUND |
| Commit 1eafa64 (schema) | FOUND |
| Commit 62ab63a (botbuilder) | FOUND |
| Commit 58b0079 (jest + stubs) | FOUND |
