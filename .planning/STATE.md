# State: KBrief

## Project Reference

See: .planning/PROJECT.md (updated 2026-06-08)

**Core value:** Every enrolled KramerAV employee starts their day with a concise AI briefing surfacing what matters from their inbox, calendar, and chat automatically.
**Current focus:** Phase 7 — Conversational Teams Bot

## Current Phase

**Phase 7: Conversational Teams Bot**
Status: In Progress (Plan 01 of N complete)
Goal: Users can reply to their briefing in Teams and get AI responses with live data lookups.
Context: `.planning/phases/07-conversational-teams-bot/`
Current plan: 07-02 (next)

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

**Decisions:**
- TEXT (not DATETIME) for date columns in new tables — ISO string pattern
- closed_at nullable with no DEFAULT (null = active)
- CHECK(role IN ('user','assistant')) enforced at DB level

---
*Last updated: 2026-06-17 — Phase 7 Plan 01 complete*
