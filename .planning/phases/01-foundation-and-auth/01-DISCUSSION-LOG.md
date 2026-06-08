# Phase 1: Foundation & Auth — Discussion Log

**Date:** 2026-06-08
**Mode:** Default (interactive)
**Outcome:** Context captured, ready for planning

---

## Gray Areas Presented

| Area | Status |
|------|--------|
| TypeScript vs JavaScript | Auto-decided (Claude discretion) |
| MSAL session handling | Auto-decided (Claude discretion) |
| SQLite access pattern | Auto-decided (Claude discretion) |
| Dev server setup | Auto-decided (Claude discretion) |

---

## Discussion

**User signal:** "this is too much coding lingo, I just want to create the app (like we did kdesk)"

User preference: move fast, pragmatic, same spirit as KDesk. All technical decisions delegated to Claude.

### Decisions Made (Claude Discretion)

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Language | JavaScript | Simpler, no TS compilation complexity, internal tool |
| Frontend build | Vite | CRA deprecated; Vite is the modern standard |
| Session handling | express-session + SQLite store | Server-side sessions, satisfies "persists on refresh" |
| MSAL approach | @azure/msal-node + @azure/msal-react | Official Microsoft libraries for Node.js + React |
| SQLite library | better-sqlite3 | Synchronous, fast, no ORM overhead |
| DB migrations | In-code CREATE TABLE IF NOT EXISTS | Simple enough at this scale, no migration tool needed |
| Admin detection | ADMIN_EMAILS env var | Config-driven, no DB complexity |
| Dev setup | Vite proxy + concurrently | Standard pattern for React + Express monorepo |
| Project structure | client/ + server/ with root package.json | Clean separation, single repo |

---

## Deferred Ideas

None.

---

*Log written: 2026-06-08*
