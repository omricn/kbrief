# KBrief — Claude Code Instructions

## Project

KBrief is an internal AI-powered daily briefing platform for KramerAV employees. It aggregates Microsoft 365 data (emails, calendar, Teams chats, meeting transcripts) and delivers personalized AI-generated summaries via Teams DM or email.

**Stack:** React + Node.js/Express + SQLite + MSAL (Entra ID SSO) + Microsoft Graph API + Anthropic API  
**Deployment:** Azure App Service, Israel Central  
**Planning docs:** `.planning/`

## GSD Workflow

This project uses the Get Shit Done (GSD) planning workflow.

**Start each session by reading:**
- `.planning/STATE.md` — current phase and status
- `.planning/ROADMAP.md` — full phase breakdown
- `.planning/PROJECT.md` — project context and constraints

**Before planning a phase:** `/gsd-discuss-phase N`  
**To plan a phase:** `/gsd-plan-phase N`  
**To execute a phase:** `/gsd-execute-phase N`  
**To check progress:** `/gsd-progress`

## Key Constraints

- **No M365 data stored** — all Graph API data is fetched fresh per run and never persisted
- **Opt-in only** — no user receives briefings without explicit enrollment
- **API key in env only** — ANTHROPIC_API_KEY must never be hardcoded or stored in SQLite
- **Application permissions** — Graph API uses client credentials flow (not delegated per-user auth)
- **Brand** — GT Eesti font, Kramer color palette, embedded logo (see `/kdesk-design` skill for reference)

## Environment Variables Required

```
ANTHROPIC_API_KEY=
AZURE_CLIENT_ID=
AZURE_CLIENT_SECRET=
AZURE_TENANT_ID=
SESSION_SECRET=
PORT=3000
NODE_ENV=production
```

## Reference

- KDesk (sister project): `C:\Users\ocohen\kdesk` — reference for MSAL auth pattern and Kramer branding
- Graph API permissions needed: Mail.Read, Calendars.Read, Chat.Read, OnlineMeetingTranscript.Read, ChannelMessage.Send, Mail.Send
