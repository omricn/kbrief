# KBrief

## What This Is

KBrief is an internal AI-powered daily briefing platform for KramerAV employees. It aggregates each enrolled user's Microsoft 365 data — emails, calendar events, Teams chats, and meeting transcripts — and delivers a personalized executive-style summary each morning via Teams DM or email. Users manage their own preferences through a self-service portal; IT has full visibility and control via an admin panel.

## Core Value

Every enrolled KramerAV employee starts their day with a concise AI briefing they didn't have to think about — surfacing what matters from their inbox, calendar, and chat automatically.

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] Microsoft SSO authentication via Entra ID
- [ ] Opt-in enrollment with self-service portal
- [ ] User-configurable delivery preferences (time, method, scope, language, lookback)
- [ ] Custom focus instructions per user
- [ ] Microsoft Graph API data aggregation (email, calendar, Teams, transcripts)
- [ ] Claude-powered briefing generation (action items, threads, meetings, attention items)
- [ ] Teams DM and/or email delivery
- [ ] node-cron daily scheduler per user's configured time
- [ ] On-demand briefing trigger from portal
- [ ] Admin panel with user management and delivery logs
- [ ] Anthropic API cost tracking per user
- [ ] Delivery log with retry capability

### Out of Scope

- Storing M365 message/email/chat content — all data fetched fresh per run, never persisted
- Non-M365 data sources (Jira, Salesforce, Confluence, etc.) — v2+
- Per-user delegated Graph API auth — using application permissions with admin consent
- Mobile app — web portal only
- Public-facing access — internal KramerAV employees only
- Report archiving / history — delivery logs only, no report content stored
- Slack delivery — v2+
- Manager/team view — v2+

## Context

- KramerAV internal tool, same spirit as KDesk (custom IT ticketing system at C:\Users\ocohen\kdesk)
- KDesk uses Django+PostgreSQL+Graph API, Docker-deployed on Windows Server — KBrief takes Node.js path instead to align with kramer-powerbi-mcp Azure pattern
- Target audience: KramerAV employees who want a morning briefing without manual triage
- Microsoft Graph application permissions with org-wide admin consent (Mail.Read, Calendars.Read, Chat.Read, OnlineMeetingTranscript.Read, ChannelMessage.Send, Mail.Send)
- Anthropic API key managed centrally by IT, billed org-wide — estimated ~$50–80/month for 20 users
- Deployment: Azure App Service, Israel Central region (same as kramer-powerbi-mcp)
- Brand: GT Eesti font, Kramer color palette, embedded logo (consistent with KDesk)
- Cost estimate (claude-sonnet-4-20250514): ~$0.08/user/day at avg usage → ~$50–80/month for 20 users

## Constraints

- **Tech Stack**: React + Node.js/Express + SQLite — specified; no external DB needed at this scale
- **Auth**: Microsoft SSO via MSAL (Entra ID) — no separate credentials, aligns with KramerAV M365 tenant
- **Graph API**: Application permissions with admin consent — simpler than delegated auth per user
- **AI Model**: Claude claude-sonnet-4-20250514 — org-managed API key, cost billed centrally
- **Scheduler**: node-cron — sufficient for ~20–50 users; revisit if scale grows significantly
- **Deployment**: Azure App Service, Israel Central — matches existing KramerAV Azure footprint
- **Privacy**: No M365 data persisted beyond delivery logs — hard constraint by design
- **Opt-in**: No user receives briefings without explicit enrollment — hard constraint

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| SQLite for user prefs and logs | Lightweight, zero external DB dependency for ~20 user scale | — Pending |
| Application-level Graph permissions | Org-wide admin consent; no per-user auth flow complexity | — Pending |
| Node.js + Express backend | Consistent with kramer-powerbi-mcp; Azure App Service pattern proven | — Pending |
| Claude claude-sonnet-4-20250514 | Best quality/cost for summarization; ~$50-80/month for 20 users | — Pending |
| No report content storage | Privacy by design; users get the report via delivery, not via app | — Pending |
| Hebrew + English report language | KramerAV has HQ in Israel; bilingual workforce | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-06-08 after initialization*
