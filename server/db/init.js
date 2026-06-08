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
      delivery_method     TEXT    NOT NULL DEFAULT 'teams',
      data_scope          TEXT    NOT NULL DEFAULT 'email,calendar',
      language            TEXT    NOT NULL DEFAULT 'en',
      lookback_days       INTEGER NOT NULL DEFAULT 7,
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
  `);

  console.log('Database schema initialized (CREATE TABLE IF NOT EXISTS)');
}

module.exports = { initDb };
