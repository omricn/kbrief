# State: KBrief

## Project Reference

See: .planning/PROJECT.md (updated 2026-06-08)

**Core value:** Every enrolled KramerAV employee starts their day with a concise AI briefing surfacing what matters from their inbox, calendar, and chat automatically.
**Current focus:** Phase 7 — Conversational Teams Bot

## Current Phase

**Phase 7: Conversational Teams Bot**
Status: In Progress (Plan 04 of N complete)
Goal: Users can reply to their briefing in Teams and get AI responses with live data lookups.
Context: `.planning/phases/07-conversational-teams-bot/`
Current plan: 07-04 (complete — next: TBD)

## Milestone

**M1 — v1.0 Launch**
Phases 1–6 | 41 v1 requirements

## Phase History

| Phase | Status | Completed |
|-------|--------|-----------|
| Phase 1: Foundation & Auth | **Complete** ✓ | 2026-06-09 |
| Phase 2: Enrollment & Preferences | Not started | — |
| Phase 3: Briefing Engine | Not started | — |
| Phase 4: Delivery & Scheduler | Not started | — |
| Phase 5: Portal Polish & On-Demand | Not started | — |
| Phase 6: Admin Panel & Cost Tracking | Not started | — |
| Phase 7: Conversational Teams Bot | **In Progress** | — |

## Notes

- Project initialized 2026-06-08
- gsd-sdk not available in this environment — roadmap created inline
- Research subagents skipped (gsd-sdk not installed)
- KDesk reference: C:\Users\ocohen\kdesk (for branding/auth pattern reference)

## Phase 1 Completion Notes

- App live at https://kbrief.kramerav.com (Azure App Service, Israel Central, Basic B1, Node 22 LTS)
- SSO login verified: ocohen@kramerav.com signs in, session persists, isAdmin=true, Admin nav link visible
- Two significant deployment pitfalls fixed and documented in project-azure-deployment memory
- Key auth workarounds: no PKCE (confidential client), QUERY response mode, manual cookie signing (Express 5 + Node 22 incompatibility with express-session on-headers)

## Phase 7 Progress

**Plan 07-01 complete (2026-06-17):**
- conversations and conversation_messages tables in init.js
- botbuilder@4.23.3 installed in server/
- jest installed with 4 failing TDD stubs in server/test/conversationService.test.js
- Commits: 1eafa64, 62ab63a, 58b0079

**Plan 07-02 complete (2026-06-17):**
- server/routes/botMessages.js rewritten with BotFrameworkAdapter for JWT validation
- setImmediate async dispatch for message activities (sub-15s Teams response guarantee)
- install-capture logic preserved for bot_conversations table
- adapter exported as { router, adapter } for conversationService proactive messaging
- server/index.js updated to destructure { router: botMessagesRouter }
- Commit: 695ca8b

**Plan 07-03 complete (2026-06-17):**
- server/services/conversationService.js created with handleUserMessage
- Full pipeline: aadObjectId lookup -> active conversation gate -> 10-turn history -> Claude call -> persist -> continueConversation reply
- Brief text injected into Claude system prompt (D-04)
- Anthropic client singleton at module level; HISTORY_WINDOW=10, CONV_MAX_TOKENS=800
- botMessages.js try/catch stub replaced with direct require
- Commits: 68ddc66, 0470135

**Plan 07-04 complete (2026-06-17):**
- sendTeamsDM extended with conversation lifecycle management
- db.transaction() atomically closes old open conversation and inserts new one on each successful Teams DM delivery
- ConversationReference reconstructed from bot_conversations row and stored as JSON in conversations.teams_conversation_ref
- Full brief text stored in conversations.brief_text (D-01 compliance)
- Lifecycle failure non-fatal: try/catch prevents delivery from being marked failed
- Commit: fd1d6c7

**Decisions:**
- TEXT (not DATETIME) for date columns in new tables — ISO string pattern
- closed_at nullable with no DEFAULT (null = active)
- CHECK(role IN ('user','assistant')) enforced at DB level
- setImmediate (not process.nextTick) to allow HTTP 200 to flush before async Claude call
- handleUserMessage stubbed via try/catch require so app boots before Plan 07-03
- Anthropic client instantiated once at module level (not per-request) — matches briefingService.js pattern
- HISTORY_WINDOW=10, CONV_MAX_TOKENS=800 for conversational turn sizing
- Non-enrolled / no-active-conversation users silently ignored (no reply, no error)
- Raw M365 data never persisted to conversation_messages (only userText + Claude reply)
- Lifecycle block placement: after confirmed delivery success only (after console.log message sent)
- ConversationReference bootstrapped from bot_conversations — overwritten by conversationService on first reply

---
*Last updated: 2026-06-17 — Phase 7 Plan 04 complete*
