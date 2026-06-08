'use strict';

const Database = require('better-sqlite3');
const path = require('path');

// Database file lives at repo root (one level above server/)
const dbPath = path.join(__dirname, '../../kbrief.db');

const db = new Database(dbPath);

// WAL mode: better concurrent read performance (multiple readers while writer is active)
db.pragma('journal_mode = WAL');

// Enforce foreign key constraints (SQLite disables them by default)
db.pragma('foreign_keys = ON');

module.exports = db;
