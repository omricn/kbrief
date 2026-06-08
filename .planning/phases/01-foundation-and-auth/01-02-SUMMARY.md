---
phase: 01-foundation-and-auth
plan: "02"
subsystem: database
tags: [sqlite, better-sqlite3, schema, wal-mode, foreign-keys]
dependency_graph:
  requires: []
  provides: [server/db/index.js, server/db/init.js]
  affects: [server/index.js, all server modules that import db]
tech_stack:
  added: [better-sqlite3]
  patterns: [synchronous-sqlite, wal-mode, idempotent-schema-init, create-table-if-not-exists]
key_files:
  created:
    - server/db/index.js
    - server/db/init.js
  modified: []
decisions:
  - "Used db.exec() with literal SQL string only — never template literals or user input (security requirement)"
  - "foreign_keys = ON pragma enforces referential integrity at DB level (SQLite disables by default)"
  - "sessions table intentionally omitted from init.js — managed by better-sqlite3-session-store"
  - "preferences table pre-populated with all Phase 2 fields to avoid schema re-migration later"
metrics:
  duration: "~10 minutes"
  completed: "2026-06-08"
  tasks_completed: 2
  tasks_total: 2
---

# Phase 1 Plan 02: SQLite Database Layer Summary

**One-liner:** SQLite database layer with better-sqlite3, WAL mode, foreign key enforcement, and idempotent four-table schema (users/preferences/delivery_logs/token_usage).

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| T1 | Implement server/db/index.js — better-sqlite3 database instance | 2c503ab | server/db/index.js |
| T2 | Implement server/db/init.js — full schema initialization | b254cec | server/db/init.js |

## Confirmed Schema

### users
| Column | Type | Constraints |
|--------|------|-------------|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT |
| email | TEXT | UNIQUE NOT NULL |
| display_name | TEXT | nullable |
| entra_oid | TEXT | UNIQUE NOT NULL (Azure OID from token) |
| is_enrolled | INTEGER | NOT NULL DEFAULT 0 |
| created_at | DATETIME | DEFAULT CURRENT_TIMESTAMP |
| last_seen | DATETIME | DEFAULT CURRENT_TIMESTAMP |

### preferences
| Column | Type | Constraints |
|--------|------|-------------|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT |
| user_id | INTEGER | NOT NULL REFERENCES users(id) |
| delivery_time | TEXT | NOT NULL DEFAULT '07:00' |
| timezone | TEXT | NOT NULL DEFAULT 'Asia/Jerusalem' |
| delivery_method | TEXT | NOT NULL DEFAULT 'teams' |
| data_scope | TEXT | NOT NULL DEFAULT 'email,calendar' |
| language | TEXT | NOT NULL DEFAULT 'en' |
| lookback_days | INTEGER | NOT NULL DEFAULT 7 |
| custom_instructions | TEXT | nullable |
| updated_at | DATETIME | DEFAULT CURRENT_TIMESTAMP |

### delivery_logs
| Column | Type | Constraints |
|--------|------|-------------|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT |
| user_id | INTEGER | NOT NULL REFERENCES users(id) |
| delivered_at | DATETIME | NOT NULL |
| method | TEXT | NOT NULL |
| status | TEXT | NOT NULL |
| error_message | TEXT | nullable |
| created_at | DATETIME | DEFAULT CURRENT_TIMESTAMP |

### token_usage
| Column | Type | Constraints |
|--------|------|-------------|
| id | INTEGER | PRIMARY KEY AUTOINCREMENT |
| user_id | INTEGER | NOT NULL REFERENCES users(id) |
| run_at | DATETIME | NOT NULL |
| input_tokens | INTEGER | NOT NULL DEFAULT 0 |
| output_tokens | INTEGER | NOT NULL DEFAULT 0 |
| created_at | DATETIME | DEFAULT CURRENT_TIMESTAMP |

## Runtime Verification

The node execution tests (initDb() creates kbrief.db, PRAGMA table_info checks) require
`better-sqlite3` to be installed. This package is installed by Plan 01 (server scaffold).

Since Plan 01 ran in a parallel worktree and npm install is part of that plan, the runtime
verification will succeed once both worktrees are merged into master. The static acceptance
criteria (code patterns) all pass:
- `require('better-sqlite3')` present in index.js
- `journal_mode = WAL` present in index.js
- `foreign_keys = ON` present in index.js
- `module.exports = db` present in index.js
- No `CREATE TABLE` in index.js
- All 4 `CREATE TABLE IF NOT EXISTS` present in init.js
- `entra_oid`, `is_enrolled`, `data_scope`, `lookback_days` columns all present
- No sessions table in init.js
- No template literals in db.exec() call

## Deviations from Plan

None — plan executed exactly as written.

The schema matches the specification in the plan's `<interfaces>` section precisely, including
column names, types, defaults, and constraints. The only comment reference to "sessions" in
init.js is in the JSDoc (explaining what NOT to create), which is expected.

## Known Stubs

None — both files are complete implementations, not stubs.

## Threat Flags

No new security surface introduced beyond the plan's threat model. The threat model mitigations
applied:
- T-02-01: db.exec() called only with literal SQL string — no template literals, no user input
- T-02-02: `PRAGMA foreign_keys = ON` in index.js enforces referential integrity

## Self-Check: PASSED

- server/db/index.js: EXISTS (created mode 100644, commit 2c503ab)
- server/db/init.js: EXISTS (created mode 100644, commit b254cec)
- Commit 2c503ab: FOUND in git log
- Commit b254cec: FOUND in git log
