'use strict';
const { demoAuth } = require('./middleware/demoAuth');

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const express = require('express');
const session = require('express-session');
const SqliteStore = require('better-sqlite3-session-store')(session);
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ────────────────────────────────────────────────────────────────

// MUST be before auth router — Microsoft POSTs auth code as form data (Pitfall 7)
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// Session — SQLite-backed, HttpOnly cookie (D-07)
// db imported lazily here to avoid circular dependency; init.js runs first
let db;
try {
  db = require('./db');
  require('./db/init').initDb();
} catch (err) {
  console.error('Database initialization failed:', err);
  process.exit(1);
}

// Demo mode: auto-authenticate without Azure SSO (DEMO_MODE=true in .env)
if (process.env.DEMO_MODE === 'true') app.use(demoAuth);

app.use(session({
  store: new SqliteStore({
    client: db,
    expired: {
      clear: true,
      intervalMs: 900_000, // clear expired sessions every 15 min
    },
  }),
  secret: process.env.SESSION_SECRET || 'dev-secret-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 8 * 60 * 60 * 1000, // 8 hours
  },
}));

// ── Routes ────────────────────────────────────────────────────────────────────

const authRouter        = require('./routes/auth');
const apiRouter         = require('./routes/api');
const { router: botMessagesRouter } = require('./routes/botMessages');

app.use('/auth',         authRouter);
app.use('/api',          apiRouter);
app.use('/api/messages', botMessagesRouter);

// ── Production: serve React build ────────────────────────────────────────────

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../client/dist')));

  // React Router catch-all — serve index.html for any non-API, non-auth route
  // Express 5 requires named wildcards; bare '*' throws in path-to-regexp v8
  app.get('/*splat', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/dist', 'index.html'));
  });
}

// ── Start ─────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`KBrief server running on http://localhost:${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);

  // Start delivery scheduler after server is listening
  try {
    require('./scheduler').startScheduler();
  } catch (err) {
    console.error('Scheduler failed to start:', err.message);
  }
});
