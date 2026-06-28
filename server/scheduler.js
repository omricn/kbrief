'use strict';

const cron = require('node-cron');
const db   = require('./db');
const { generateBrief }            = require('./services/briefingService');
const { sendTeamsDM, sendEmail }   = require('./services/deliveryService');

// ── Helpers ───────────────────────────────────────────────────────────────────

function nowJerusalem() {
  // Returns "HH:MM" in Israel time
  return new Date().toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Jerusalem',
    hour:   '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function todayJerusalem() {
  // Returns "YYYY-MM-DD" in Israel time (matches SQLite date())
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jerusalem' });
}

function isWorkDay() {
  // Returns true Sun–Thu, false Fri–Sat (Israel work week), using Israel time
  const dayStr = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', weekday: 'short' }).format(new Date());
  return !['Fri', 'Sat'].includes(dayStr);
}

function logDelivery(userId, method, status, errorMessage) {
  try {
    db.prepare(`
      INSERT INTO delivery_logs (user_id, delivered_at, method, status, error_message)
      VALUES (?, CURRENT_TIMESTAMP, ?, ?, ?)
    `).run(userId, method, status, errorMessage || null);
  } catch (err) {
    console.error('[scheduler] failed to write delivery log:', err.message);
  }
}

// ── Per-user delivery ─────────────────────────────────────────────────────────

async function deliverToUser(userRow) {
  // Log immediately — prevents restart-duplicate if the process crashes mid-delivery
  logDelivery(userRow.id, 'brief', 'started', null);

  const prefs = {
    dataScope:          (userRow.data_scope || 'mailbox,calendar,teams,transcripts').split(',').filter(Boolean),
    lookbackDays:        userRow.lookback_days       ?? 14,
    reportComplexity:    userRow.report_complexity   ?? 1,
    customInstructions:  userRow.custom_instructions || '',
    deliveryMethod:      userRow.delivery_method     || 'both',
  };

  // 1. Generate brief
  let brief, dataFetched;
  try {
    const result = await generateBrief(userRow.id, userRow.entra_oid, prefs);
    brief = result.brief;
    dataFetched = result.dataFetched;
  } catch (err) {
    console.error(`[scheduler] brief generation failed for ${userRow.email}:`, err.message);
    logDelivery(userRow.id, 'brief', 'error', err.message);
    return;
  }

  const emailStats = dataFetched ? { ...dataFetched, lookbackDays: prefs.lookbackDays } : undefined;

  // 2. Deliver via configured channel(s)
  const method = prefs.deliveryMethod;

  if (method === 'teams' || method === 'both') {
    try {
      await sendTeamsDM(userRow.entra_oid, brief);
      logDelivery(userRow.id, 'teams', 'success', null);
      console.log(`[scheduler] Teams DM delivered to ${userRow.email}`);
    } catch (err) {
      logDelivery(userRow.id, 'teams', 'error', err.message);
      console.error(`[scheduler] Teams DM failed for ${userRow.email}:`, err.message);
    }
  }

  if (method === 'email' || method === 'both') {
    try {
      await sendEmail(userRow.email, userRow.display_name, brief, emailStats);
      logDelivery(userRow.id, 'email', 'success', null);
      console.log(`[scheduler] Email delivered to ${userRow.email}`);
    } catch (err) {
      logDelivery(userRow.id, 'email', 'error', err.message);
      console.error(`[scheduler] Email failed for ${userRow.email}:`, err.message);
    }
  }
}

// In-memory lock: prevents a second tick from re-queuing a user while the first
// is still running (generateBrief can take 20-40 s, spanning multiple 1-min ticks)
const _delivering = new Set();

// ── Scheduler tick ────────────────────────────────────────────────────────────

async function tick() {
  const timeStr  = nowJerusalem();
  const todayStr = todayJerusalem();

  // Skip users who already had a successful delivery today, or a 'started'
  // entry within the last 10 minutes (in-progress restart guard).
  // Old stale 'started' entries (e.g., from a crashed run) do not block.
  const workDay = isWorkDay();

  const users = db.prepare(`
    SELECT u.id, u.email, u.display_name, u.entra_oid,
           p.delivery_time, p.delivery_method, p.data_scope,
           p.lookback_days, p.report_complexity, p.custom_instructions,
           p.work_days_only
    FROM users u
    JOIN preferences p ON p.user_id = u.id
    WHERE u.is_enrolled = 1
      AND (p.work_days_only = 0 OR ? = 1)
      AND p.delivery_time = ?
      AND u.id NOT IN (
        SELECT user_id FROM delivery_logs
        WHERE date(delivered_at) = ?
          AND (
            status = 'success'
            OR (status = 'started' AND delivered_at > datetime('now', '-10 minutes'))
          )
      )
    GROUP BY u.id
  `).all(workDay ? 1 : 0, timeStr, todayStr);

  if (users.length === 0) return;

  console.log(`[scheduler] ${timeStr} — ${users.length} user(s) due for delivery`);

  for (const user of users) {
    if (_delivering.has(user.id)) {
      console.log(`[scheduler] skipping ${user.email} — already in progress`);
      continue;
    }
    _delivering.add(user.id);
    // Fire without awaiting so multiple users run in parallel
    // (but the lock prevents the same user running twice)
    deliverToUser(user)
      .catch(err => console.error(`[scheduler] unexpected error for ${user.email}:`, err.message))
      .finally(() => _delivering.delete(user.id));
  }
}

// ── Start ─────────────────────────────────────────────────────────────────────

function startScheduler() {
  // Fire every minute; timezone affects only named-field expressions (we use *)
  cron.schedule('* * * * *', () => {
    tick().catch(err => console.error('[scheduler] tick error:', err.message));
  });

  console.log('KBrief scheduler started — checking deliveries every minute (Asia/Jerusalem)');
}

module.exports = { startScheduler, deliverToUser };
