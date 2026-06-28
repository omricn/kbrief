'use strict';

const db = require('./index');

/**
 * Initialize the KBrief application database schema.
 * Safe to call on every server boot — all statements use CREATE TABLE IF NOT EXISTS.
 * Does NOT create the sessions table (managed by better-sqlite3-session-store).
 */
function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      email        TEXT    UNIQUE NOT NULL,
      display_name TEXT,
      entra_oid    TEXT    UNIQUE NOT NULL,
      is_enrolled  INTEGER NOT NULL DEFAULT 0,
      created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_seen    DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS preferences (
      id                  INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id             INTEGER NOT NULL REFERENCES users(id),
      delivery_time       TEXT    NOT NULL DEFAULT '07:00',
      timezone            TEXT    NOT NULL DEFAULT 'Asia/Jerusalem',
      delivery_method     TEXT    NOT NULL DEFAULT 'both',
      data_scope          TEXT    NOT NULL DEFAULT 'mailbox,calendar,teams,transcripts',
      language            TEXT    NOT NULL DEFAULT 'en',
      lookback_days       INTEGER NOT NULL DEFAULT 14,
      report_complexity   INTEGER NOT NULL DEFAULT 1,
      custom_instructions TEXT,
      updated_at          DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS delivery_logs (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id       INTEGER NOT NULL REFERENCES users(id),
      delivered_at  DATETIME NOT NULL,
      method        TEXT     NOT NULL,
      status        TEXT     NOT NULL,
      error_message TEXT,
      created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS token_usage (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id       INTEGER NOT NULL REFERENCES users(id),
      run_at        DATETIME NOT NULL,
      input_tokens  INTEGER  NOT NULL DEFAULT 0,
      output_tokens INTEGER  NOT NULL DEFAULT 0,
      created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS bot_conversations (
      aad_object_id   TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      service_url     TEXT NOT NULL,
      tenant_id       TEXT,
      updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id                     INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id                INTEGER NOT NULL REFERENCES users(id),
      teams_conversation_id  TEXT    NOT NULL,
      teams_conversation_ref TEXT    NOT NULL,
      brief_text             TEXT    NOT NULL,
      opened_at              TEXT    NOT NULL,
      last_active_at         TEXT    NOT NULL,
      closed_at              TEXT
    );

    CREATE TABLE IF NOT EXISTS conversation_messages (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id),
      role            TEXT    NOT NULL CHECK(role IN ('user','assistant')),
      content         TEXT    NOT NULL,
      sent_at         TEXT    NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bot_debug (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      activity_type TEXT,
      aad_object_id TEXT,
      user_text     TEXT,
      step          TEXT,
      created_at    TEXT DEFAULT (datetime('now'))
    );
  `);

  // Migrations for existing databases
  const migrations = [
    `ALTER TABLE preferences ADD COLUMN report_complexity INTEGER NOT NULL DEFAULT 1`,
    `ALTER TABLE preferences ADD COLUMN delivery_method TEXT NOT NULL DEFAULT 'both'`,
    // Normalise any legacy 'email' value that snuck into data_scope
    `UPDATE preferences SET data_scope = replace(data_scope, 'email', 'mailbox') WHERE data_scope LIKE '%email%' AND data_scope NOT LIKE '%mailbox%'`,
    // Remove duplicate preferences rows (keep only the latest per user) then enforce uniqueness
    `DELETE FROM preferences WHERE id NOT IN (SELECT MAX(id) FROM preferences GROUP BY user_id)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS preferences_user_id_unique ON preferences (user_id)`,
    `ALTER TABLE conversations ADD COLUMN disclaimer_shown INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE preferences ADD COLUMN work_days_only INTEGER NOT NULL DEFAULT 1`,
  ];
  for (const sql of migrations) {
    try { db.exec(sql); } catch (_) { /* column already exists */ }
  }

  console.log('Database schema initialized (CREATE TABLE IF NOT EXISTS)');
}

module.exports = { initDb };
