# State: KBrief

## Project Reference

See: .planning/PROJECT.md (updated 2026-06-08)

**Core value:** Every enrolled KramerAV employee starts their day with a concise AI briefing surfacing what matters from their inbox, calendar, and chat automatically.
**Current focus:** Phase 1 — Foundation & Auth

## Current Phase

**Phase 1: Foundation & Auth**
Status: In progress — Wave 2 code complete, Azure deployment blocked on container startup
Goal: A working Node.js/Express + React project with Microsoft SSO login, SQLite database, and environment-based API key configuration.
Context: `.planning/phases/01-foundation-and-auth/01-CONTEXT.md`
Plans: `.planning/phases/01-foundation-and-auth/01-0{1-4}-PLAN.md`
Wave 1 complete: 01-01 (scaffold) ✓, 01-02 (SQLite) ✓
Wave 2 complete: 01-03 (MSAL auth) ✓, 01-04 (React frontend) ✓
Deployment: build succeeds on Azure, container exits code 1 (startup crash — next session: diagnose via container stream logs)

## Milestone

**M1 — v1.0 Launch**
Phases 1–6 | 41 v1 requirements

## Phase History

| Phase | Status | Completed |
|-------|--------|-----------|
| Phase 1: Foundation & Auth | In progress (2/4) | — |
| Phase 2: Enrollment & Preferences | Not started | — |
| Phase 3: Briefing Engine | Not started | — |
| Phase 4: Delivery & Scheduler | Not started | — |
| Phase 5: Portal Polish & On-Demand | Not started | — |
| Phase 6: Admin Panel & Cost Tracking | Not started | — |

## Notes

- Project initialized 2026-06-08
- gsd-sdk not available in this environment — roadmap created inline
- Research subagents skipped (gsd-sdk not installed)
- KDesk reference: C:\Users\ocohen\kdesk (for branding/auth pattern reference)

## Deployment Debug Notes (for next session)

Azure deployment state as of 2026-06-08:
- App: https://kbrief.kramerav.com (kbrief.azurewebsites.net)
- Build: SUCCEEDS (Oryx Node 22, better-sqlite3 compiles, server/package.json included, 'build' script removed so Vite not triggered)
- Container: exits with code 1 after ~20s — crash before or during startup
- Startup command set to: `node server/index.js`
- App logging enabled (filesystem/information level)
- Next step: restart app → `az webapp log tail` → diagnose exit code 1 error
- Likely culprit: dotenv path, SQLite init, or missing env var at startup

ZIP deploy process fix:
- Root package.json must NOT have 'build' script (Oryx auto-runs it, Vite source not in ZIP)
- server/package.json and server/package-lock.json MUST be included in ZIP
- Deploy command: `az webapp deployment source config-zip --resource-group kbrief --name kbrief --src deploy.zip`

---
*Last updated: 2026-06-08 — Wave 2 code complete, deployment blocked on container startup crash*
