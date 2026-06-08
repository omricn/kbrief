// Stub — replaced by Plan 02 (SQLite database setup)
const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, '../../kbrief.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

module.exports = db;
