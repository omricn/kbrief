---
phase: 01-foundation-and-auth
plan: "01"
subsystem: scaffold
tags: [express, sqlite, msal, monorepo, dotenv, session]
dependency_graph:
  requires: []
  provides:
    - express-app-skeleton
    - sqlite-session-store
    - env-config-scaffold
    - server-stub-routes
  affects: []
tech_stack:
  added:
    - express@5.2.1
    - "@azure/msal-node@5.2.3"
    - better-sqlite3@12.10.0
    - better-sqlite3-session-store@0.1.0
    - express-session@1.19.0
    - dotenv@17.4.2
    - cors@2.8.6
    - concurrently@9.2.1
    - nodemon@3.1.14
  patterns:
    - SQLite-backed express-session with HttpOnly cookie
    - dotenv config loaded from repo root in server/index.js
    - urlencoded middleware registered before auth router (MSAL FORM_POST fix)
key_files:
  created:
    - package.json
    - .env.example
    - .gitignore
    - package-lock.json
    - server/package.json
    - server/package-lock.json
    - server/index.js
    - server/db/index.js
    - server/db/init.js
    - server/routes/auth.js
    - server/routes/api.js
  modified: []
decisions:
  - "Used concurrently@9.2.1 (plan specified 10.0.3 which does not exist on npm)"
  - "npm installs require NODE_OPTIONS=--use-system-ca due to corporate SSL interception"
  - "server/db/init.js is a no-op stub — Plan 02 will add full schema"
  - "server/routes/auth.js and api.js return 503 — Plan 03 will implement MSAL flow"
metrics:
  duration_seconds: 1493
  completed_date: "2026-06-08"
  tasks_completed: 2
  tasks_total: 2
  files_created: 11
  files_modified: 0
---

# Phase 1 Plan 01: Monorepo Scaffold & Server Skeleton Summary

Express server skeleton with SQLite-backed session store, dotenv config, all required env var names in .env.example, gitignore protecting secrets, and stub routes for auth and API — providing the foundation every subsequent plan builds on.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| T1 | Root package.json, .env.example, .gitignore | d7ed092 | package.json, .env.example, .gitignore |
| T2 | Server package.json, index.js, stubs, npm install | 75cca38 | server/package.json, server/index.js, server/db/*, server/routes/*, package-lock.json |

## Files Created

| File | Purpose |
|------|---------|
| `package.json` | Root monorepo scripts: dev, dev:server, dev:client, build, start; devDependencies: concurrently, nodemon |
| `.env.example` | All 12 required environment variable names with no values; committed to repo per D-15 |
| `.gitignore` | Protects .env, node_modules/, *.db, client/dist/, logs from being committed |
| `package-lock.json` | Root lockfile (concurrently@9.2.1, nodemon@3.1.14) |
| `server/package.json` | Server dependencies: express, msal-node, better-sqlite3, better-sqlite3-session-store, express-session, dotenv, cors |
| `server/package-lock.json` | Server lockfile with all resolved versions |
| `server/index.js` | Express app entry point: dotenv, urlencoded+json middleware, SQLite-backed session, /auth + /api routers, production static serving |
| `server/db/index.js` | Stub: better-sqlite3 Database instance with WAL mode enabled; Plan 02 replaces |
| `server/db/init.js` | Stub: no-op initDb() function; Plan 02 adds full schema |
| `server/routes/auth.js` | Stub: /login, /redirect, /logout return 503; Plan 03 implements MSAL flow |
| `server/routes/api.js` | Stub: /api/me returns 503; Plan 03 implements auth-aware response |

## Packages Installed (Resolved Versions)

### Server (server/node_modules)

| Package | Resolved Version | Spec in package.json |
|---------|-----------------|----------------------|
| express | 5.2.1 | ^5.2.1 |
| @azure/msal-node | 5.2.3 | ^5.2.3 |
| better-sqlite3 | 12.10.0 | ^12.10.0 |
| better-sqlite3-session-store | 0.1.0 | ^0.1.0 |
| express-session | 1.19.0 | ^1.19.0 |
| dotenv | 17.4.2 | ^17.4.2 |
| cors | 2.8.6 | ^2.8.5 |

### Root devDependencies (node_modules)

| Package | Resolved Version | Spec in package.json |
|---------|-----------------|----------------------|
| concurrently | 9.2.1 | ^9.2.1 |
| nodemon | 3.1.14 | ^3.1.14 |

## Security Verification

- ANTHROPIC_API_KEY: **not present** in any `server/*.js` file (grep confirmed 0 matches)
- .env file: gitignored via exact `^.env$` entry in .gitignore
- cookie.secure: set to `process.env.NODE_ENV === 'production'` (not hardcoded true)
- cookie.httpOnly: always true
- express.urlencoded registered at line 16, authRouter mounted at line 53 — correct order for MSAL FORM_POST

## Stub Files

| File | Status | Replaced By |
|------|--------|-------------|
| server/db/index.js | Functional stub (real better-sqlite3 instance) | Plan 02 (SQLite schema) |
| server/db/init.js | No-op stub | Plan 02 (full schema with users, preferences, delivery_logs, token_usage) |
| server/routes/auth.js | 503 stub | Plan 03 (MSAL auth code flow) |
| server/routes/api.js | 503 stub | Plan 03 (/api/me with session auth check) |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] concurrently version 10.0.3 does not exist on npm**
- **Found during:** Task 1 (root npm install)
- **Issue:** Research specified `concurrently@^10.0.3`; npm registry shows latest is `9.2.1`
- **Fix:** Updated root package.json to `"concurrently": "^9.2.1"`
- **Files modified:** package.json
- **Commit:** 75cca38 (included in T2 commit as package.json was re-staged)

**2. [Rule 3 - Blocking] npm registry SSL certificate verification failure**
- **Found during:** Task 2 (npm install)
- **Issue:** Corporate SSL interception prevents npm from verifying leaf certificates for some packages (better-sqlite3, @azure/msal-node). First install attempts failed with `UNABLE_TO_VERIFY_LEAF_SIGNATURE`
- **Fix:** Added `NODE_OPTIONS="--use-system-ca"` to npm install commands; the `node --use-system-ca` flag uses the Windows system certificate store, resolving the SSL issue
- **Impact:** Future npm installs in this project require `NODE_OPTIONS="--use-system-ca"` — documented in notes below
- **Files modified:** None (runtime install flag, not a code change)

**3. [Rule 3 - Blocking] @azure/msal-node@^5.2.3 SSL error on first install**
- **Found during:** Task 2 (first server npm install — same SSL root cause as deviation 2)
- **Issue:** First server npm install reported `ETARGET` for msal-node but this was actually an SSL failure masking the version lookup
- **Fix:** Resolved by `--use-system-ca` fix (deviation 2); @azure/msal-node@5.2.3 installed successfully

## Known Notes for Future Plans

- All `npm install` commands in this repo require `NODE_OPTIONS="--use-system-ca"` due to corporate SSL interception
- The `kbrief.db` file is created at the repo root when the server starts (gitignored by `*.db`)
- `server/db/init.js` is a stub — Plan 02 must add the full schema before Plan 03 can store user sessions properly

## Known Stubs

| Stub | File | Line | Resolved By |
|------|------|------|-------------|
| No-op initDb() | server/db/init.js | 2 | Plan 02 — full schema |
| 503 /auth/login | server/routes/auth.js | 4 | Plan 03 — MSAL login |
| 503 /auth/redirect | server/routes/auth.js | 8 | Plan 03 — MSAL callback |
| 503 /api/me | server/routes/api.js | 4 | Plan 03 — identity endpoint |

These stubs are intentional — the plan goal is met (runnable Express server on port 3000 with correct middleware wiring). Auth and API functionality is out of scope for Plan 01.

## Threat Flags

No new threat surface introduced beyond what is documented in the plan's threat model. All mitigations applied:

- T-01-01: .env gitignored, .env.example has no values — DONE
- T-01-02: ANTHROPIC_API_KEY not referenced in any server/*.js (grep: 0 matches) — DONE
- T-01-03: cookie.httpOnly: true always; cookie.secure: production-only — DONE
- T-01-04: express.urlencoded before auth router (line 16 vs line 53) — DONE
- T-01-05: SESSION_SECRET falls back to dev-default with documentation — DONE

## Self-Check: PASSED

Files verified:
- package.json: FOUND
- .env.example: FOUND
- .gitignore: FOUND
- server/index.js: FOUND
- server/package.json: FOUND
- server/db/index.js: FOUND
- server/db/init.js: FOUND
- server/routes/auth.js: FOUND
- server/routes/api.js: FOUND
- server/node_modules/express: FOUND
- node_modules/concurrently: FOUND

Commits verified:
- d7ed092 (T1): FOUND
- 75cca38 (T2): FOUND
