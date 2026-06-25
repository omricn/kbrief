'use strict';

const Database = require('better-sqlite3');
const path = require('path');

// Database file lives at repo root (one level above server/).
// KBRIEF_DB_PATH lets the offline demo point at a separate demo.db without
// touching production data (default is unchanged for normal runs).
const dbPath = process.env.KBRIEF_DB_PATH || path.join(__dirname, '../../kbrief.db');

const db = new Database(dbPath);

// WAL mode: better concurrent read performance (multiple readers while writer is active)
db.pragma('journal_mode = WAL');

// Enforce foreign key constraints (SQLite disables them by default)
db.pragma('foreign_keys = ON');

module.exports = db;
