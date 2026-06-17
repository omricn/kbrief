---
phase: 07-conversational-teams-bot
plan: "04"
subsystem: delivery + conversation lifecycle
tags: [teams, delivery, conversations, sqlite, lifecycle]
dependency_graph:
  requires:
    - "07-01 (conversations table schema)"
    - "07-02 (botMessages adapter)"
    - "07-03 (conversationService.handleUserMessage)"
  provides:
    - conversations table populated on every Teams DM brief delivery
    - ConversationReference stored per delivery for proactive reply
    - brief_text stored per delivery for conversationService system prompt injection
  affects:
    - server/services/deliveryService.js
tech_stack:
  added: []
  patterns:
    - db.transaction() for atomic close+insert of conversation rows
    - try/catch for non-fatal lifecycle errors after confirmed delivery
    - ConversationReference reconstructed from bot_conversations row
key_files:
  created: []
  modified:
    - server/services/deliveryService.js
decisions:
  - Lifecycle block placed after console.log('[teams] message sent successfully') — only runs on confirmed delivery
  - try/catch wraps entire lifecycle block — DB failure cannot propagate to mark delivery as failed (T-07-04-03)
  - db.transaction() used for close+insert pair — prevents duplicate open rows from concurrent deliveries (T-07-04-01)
  - serviceUrl trailing slash stripped for ConversationReference (bot_conversations stores with slash; ref should not have one)
  - ConversationReference is a bootstrapped reconstruction — conversationService.handleUserMessage overwrites it with SDK-captured ref on first incoming reply (RESEARCH.md Pitfall 2 mitigation)
metrics:
  duration: "~5 minutes"
  completed: "2026-06-17"
  tasks_completed: 1
  tasks_total: 1
  files_modified: 1
---

# Phase 7 Plan 04: Delivery Conversation Lifecycle Summary

sendTeamsDM extended to atomically close any prior open conversation and open a new one with stored ConversationReference and brief text on each successful Teams DM delivery.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Extend sendTeamsDM to open/close conversation rows | fd1d6c7 | server/services/deliveryService.js |

## What Was Built

**server/services/deliveryService.js** — `sendTeamsDM` function extended with a conversation lifecycle block added immediately after `console.log('[teams] message sent successfully')`:

1. Looks up `users.id` from `entra_oid` (JOIN not needed — users table has `entra_oid` column)
2. Builds a `ConversationReference` JSON object from:
   - `conversationId` and `serviceUrl` already in scope at that point in the function
   - `process.env.AZURE_TENANT_ID` and `process.env.AZURE_CLIENT_ID` for tenant/bot identity
   - `entraOid` for user identity
3. Runs a `db.transaction()` that:
   - `UPDATE conversations SET closed_at = ? WHERE user_id = ? AND closed_at IS NULL` — closes any prior open conversation
   - `INSERT INTO conversations (user_id, teams_conversation_id, teams_conversation_ref, brief_text, opened_at, last_active_at) VALUES (?, ?, ?, ?, ?, ?)` — opens a new conversation row with the current brief
4. Logs `[teams] conversation opened for user {id}` on success
5. Entire block wrapped in try/catch — errors are logged via `console.error` but NOT rethrown

**Why this plan is the critical link:**
Without this change, `conversationService.handleUserMessage` always finds no active conversation (because the `conversations` table is empty) and silently ignores all user replies. This plan is the bridge between brief delivery (Phase 4-style send) and conversational replies (Plan 07-03).

## Deviations from Plan

None — plan executed exactly as written.

## Threat Model Compliance

| Threat ID | Mitigation | Status |
|-----------|------------|--------|
| T-07-04-01 (Duplicate open rows) | db.transaction() wraps close+insert atomically | Implemented |
| T-07-04-02 (brief_text disclosure) | Only Claude-generated output stored; not exposed to frontend | Accepted per plan |
| T-07-04-03 (Lifecycle crash affecting delivery) | try/catch — lifecycle errors logged but not rethrown | Implemented |

## Known Stubs

None. The ConversationReference stored here is a bootstrapped reconstruction (not the full SDK-captured ref). This is intentional and documented: `conversationService.handleUserMessage` (Plan 07-03, Task 1) overwrites `teams_conversation_ref` with `TurnContext.getConversationReference(activity)` on the first incoming reply, making the reconstructed ref a one-time fallback only.

## Threat Surface Scan

No new network endpoints, auth paths, or file access patterns introduced. The only new database writes are to the `conversations` table — server-internal, not exposed to frontend or external callers. brief_text is Claude-generated output (not raw M365 data), per D-01 and T-07-04-02 acceptance disposition.

## Self-Check: PASSED

| Item | Status |
|------|--------|
| server/services/deliveryService.js modified | FOUND |
| Commit fd1d6c7 (lifecycle management) | FOUND |
| db.transaction in source | CONFIRMED |
| UPDATE conversations SET closed_at in source | CONFIRMED |
| INSERT INTO conversations in source | CONFIRMED |
| teams_conversation_ref JSON.stringify in source | CONFIRMED |
| Module loads without syntax errors | CONFIRMED |
| deliveryService lifecycle OK (verification script) | PASSED |
