# Phase 1: Foundation & Auth - Context

**Gathered:** 2026-06-08
**Status:** Ready for planning

<domain>
## Phase Boundary

Scaffold a working Node.js/Express + React project with Microsoft SSO (Entra ID), a SQLite database with initial schema, and environment-based API key configuration. This phase produces the foundation every subsequent phase builds on — no briefing logic, no delivery, no admin panel. Just: project structure, auth, database, and config.

</domain>

<decisions>
## Implementation Decisions

### Language & Tooling
- **D-01:** JavaScript throughout (not TypeScript). Internal tool, pragmatic delivery — no TS compilation complexity.
- **D-02:** Vite for the React frontend. CRA is deprecated. Vite is faster, modern, and the right choice.
- **D-03:** `concurrently` in root `package.json` to run both servers during development with a single command.

### Project Structure
- **D-04:** `client/` directory for the React SPA, `server/` directory for Express backend. Root `package.json` with dev/start scripts that run both.
- **D-05:** Express serves the built React app in production (static files from `client/dist`). In dev, Vite dev server runs on port 5173 with a proxy to Express on port 3000.

### MSAL Authentication
- **D-06:** `@azure/msal-node` on the backend (`ConfidentialClientApplication`) for the server-side auth code flow. `@azure/msal-react` + `@azure/msal-browser` on the frontend.
- **D-07:** `express-session` for session management, backed by a SQLite session store (`connect-sqlite3` or similar). This satisfies the "session persists across browser refresh" success criterion without JWTs.
- **D-08:** Auth flow: redirect-based MSAL auth code flow. Login button → redirect to Microsoft → callback route in Express → session established → redirect to app.
- **D-09:** The Express backend stores the MSAL token cache in the session. The React frontend calls a `/api/me` endpoint to know who's logged in (no tokens on the client side).

### Database
- **D-10:** `better-sqlite3` for SQLite access — synchronous, fast, no callback/promise overhead. No ORM. Plain SQL.
- **D-11:** Schema initialized via in-code `CREATE TABLE IF NOT EXISTS` statements on server startup (in `server/db/init.js`). No migration tool needed at this scale.
- **D-12:** Initial schema tables: `users`, `preferences`, `delivery_logs`, `token_usage` (as specified in ROADMAP Phase 1, Task 3).

### Admin Role Detection
- **D-13:** Admin role detected by checking the logged-in user's email against a comma-separated `ADMIN_EMAILS` environment variable. No database role column needed — config-driven, easy to update.

### Environment Config
- **D-14:** All secrets via environment variables: `ANTHROPIC_API_KEY`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `AZURE_TENANT_ID`, `SESSION_SECRET`, `PORT`, `NODE_ENV`, `ADMIN_EMAILS`. Loaded with `dotenv` in development.
- **D-15:** `.env.example` checked in to repo with all required variable names (no values). `.env` gitignored.

### Claude's Discretion
- Port choices, exact folder naming within `client/` and `server/`, specific ESLint/Prettier config, exact session TTL values — planner and executor decide what's standard.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Planning
- `.planning/ROADMAP.md` §Phase 1 — Goal, tasks, success criteria, and requirements (AUTH-01–03, APIM-03)
- `.planning/PROJECT.md` — Constraints, tech stack decisions, out-of-scope items

### Brand & UI Reference
- `C:\Users\ocohen\kdesk\` — KDesk sister project. Reference for Kramer branding (GT Eesti font, color palette, logo). KDesk is Django/PostgreSQL so code is not reusable, but visual patterns are the standard.
- `CLAUDE.md` §Key Constraints — brand and environment variable requirements

### Graph API Reference (for Phase 3, but register app now)
- KDesk Graph client at `C:\Users\ocohen\kdesk\integrations\graph_client.py` — Python implementation showing which Graph API endpoints are used. Reference only — not reusable code.

No external ADRs or specs — requirements fully captured in ROADMAP.md and decisions above.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- None — KBrief is a greenfield project. Only `CLAUDE.md` exists at the repo root.

### Established Patterns
- KDesk uses Graph API application permissions with client credentials flow (org-wide admin consent) — same pattern KBrief will use. No per-user delegated auth.
- KDesk is deployed to Azure App Service — same deployment target for KBrief.

### Integration Points
- This phase creates all the shared infrastructure (Express app, SQLite DB, MSAL config, session middleware) that Phases 2–6 import and extend.

</code_context>

<specifics>
## Specific Ideas

- User said "like we did KDesk" — spirit: pragmatic, internal tool, get it working. Don't over-engineer.
- KDesk was built with `python-msal` + Django; KBrief uses `@azure/msal-node` — same Microsoft auth library family, different language.
- The Kramer brand (GT Eesti font, color palette, logo) should be wired into the React scaffold even in Phase 1 — Phase 5 polishes it but the foundation should be on-brand from day one per the KDesk precedent.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 1-Foundation & Auth*
*Context gathered: 2026-06-08*
