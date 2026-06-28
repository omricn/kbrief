'use strict';

const router = require('express').Router();
const { requireAuth, requireAdmin } = require('../middleware/requireAuth');
const db = require('../db/index');
const { sendEmail, sendTeamsDM } = require('../services/deliveryService');

// Parse ADMIN_EMAILS here as well so /api/me can compute isAdmin
// (Intentionally re-parsed here rather than importing from middleware to avoid
// circular dependencies in future phases. Both read from the same env var.)
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map(e => e.trim().toLowerCase())
  .filter(Boolean);

const VALID_DATA_SCOPE = ['mailbox', 'calendar', 'teams', 'transcripts'];
const VALID_LOOKBACK   = [1, 3, 7, 14];
const VALID_DELIVERY   = ['email', 'teams', 'both'];

/**
 * GET /api/me
 * Returns identity info for the currently authenticated session.
 * Also upserts the user into the users table and creates default preferences
 * if they don't exist.
 *
 * Returns 401 { authenticated: false } if no session.
 * Returns 200 { authenticated: true, email, displayName, isAdmin, isEnrolled } if authenticated.
 */
router.get('/me', (req, res) => {
  if (!req.session.isAuthenticated || !req.session.account) {
    return res.status(401).json({ authenticated: false });
  }

  const email     = (req.session.account.username || '').toLowerCase();
  const name      = req.session.account.name || '';
  const entraOid  = req.session.account.localAccountId || '';

  // Upsert user
  const upsert = db.prepare(`
    INSERT INTO users (email, display_name, entra_oid, last_seen)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(entra_oid) DO UPDATE SET
      email        = excluded.email,
      display_name = excluded.display_name,
      last_seen    = CURRENT_TIMESTAMP
  `);
  upsert.run(req.session.account.username, name, entraOid);

  // Get user row for id and is_enrolled
  const user = db.prepare('SELECT id, is_enrolled FROM users WHERE entra_oid = ?').get(entraOid);

  // Create default preferences if none exist
  if (user) {
    db.prepare('INSERT OR IGNORE INTO preferences (user_id) VALUES (?)').run(user.id);
  }

  res.json({
    authenticated: true,
    email:         req.session.account.username,
    displayName:   name,
    isAdmin:       ADMIN_EMAILS.includes(email),
    isEnrolled:    user ? Boolean(user.is_enrolled) : false,
  });
});

/**
 * GET /api/preferences
 * Returns the authenticated user's preferences.
 */
router.get('/preferences', requireAuth, (req, res) => {
  const entraOid = req.session.account.localAccountId || '';
  const user = db.prepare('SELECT id FROM users WHERE entra_oid = ?').get(entraOid);

  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  let prefs = db.prepare('SELECT * FROM preferences WHERE user_id = ?').get(user.id);

  if (!prefs) {
    // Create defaults and fetch again
    db.prepare('INSERT OR IGNORE INTO preferences (user_id) VALUES (?)').run(user.id);
    prefs = db.prepare('SELECT * FROM preferences WHERE user_id = ?').get(user.id);
  }

  const enrolled = db.prepare('SELECT is_enrolled FROM users WHERE id = ?').get(user.id);

  res.json({
    isEnrolled:         Boolean(enrolled && enrolled.is_enrolled),
    deliveryTime:       prefs.delivery_time       || '07:00',
    deliveryMethod:     prefs.delivery_method     || 'both',
    dataScope:          (prefs.data_scope || 'mailbox,calendar,teams,transcripts').split(',').filter(s => VALID_DATA_SCOPE.includes(s)),
    lookbackDays:       prefs.lookback_days        != null ? prefs.lookback_days : 14,
    reportComplexity:   prefs.report_complexity    != null ? prefs.report_complexity : 1,
    customInstructions: prefs.custom_instructions  || '',
    workDaysOnly:       prefs.work_days_only != null ? Boolean(prefs.work_days_only) : true,
  });
});

/**
 * PUT /api/preferences
 * Updates the authenticated user's preferences.
 */
router.put('/preferences', requireAuth, (req, res) => {
  const entraOid = req.session.account.localAccountId || '';
  const user = db.prepare('SELECT id FROM users WHERE entra_oid = ?').get(entraOid);

  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const {
    isEnrolled,
    deliveryTime,
    deliveryMethod,
    dataScope,
    lookbackDays,
    reportComplexity,
    customInstructions,
    workDaysOnly,
  } = req.body;

  // Validate
  if (reportComplexity !== undefined) {
    const rc = Number(reportComplexity);
    if (!Number.isInteger(rc) || rc < 0 || rc > 3) {
      return res.status(400).json({ error: 'reportComplexity must be 0-3' });
    }
  }

  if (lookbackDays !== undefined && !VALID_LOOKBACK.includes(Number(lookbackDays))) {
    return res.status(400).json({ error: `lookbackDays must be one of: ${VALID_LOOKBACK.join(', ')}` });
  }

  if (deliveryMethod !== undefined && !VALID_DELIVERY.includes(deliveryMethod)) {
    return res.status(400).json({ error: 'deliveryMethod must be email, teams, or both' });
  }

  if (dataScope !== undefined) {
    if (!Array.isArray(dataScope)) {
      return res.status(400).json({ error: 'dataScope must be an array' });
    }
    // Silently drop any unknown keys (e.g. legacy 'email' stored from old data)
    req.body.dataScope = dataScope.filter(s => VALID_DATA_SCOPE.includes(s));
  }

  // Ensure exactly one preferences row exists for this user
  const existingPref = db.prepare('SELECT id FROM preferences WHERE user_id = ?').get(user.id);
  if (!existingPref) {
    db.prepare('INSERT INTO preferences (user_id) VALUES (?)').run(user.id);
    console.log(`[preferences] created default row for user ${user.id}`);
  }

  const update = db.prepare(`
    UPDATE preferences SET
      delivery_time       = COALESCE(?, delivery_time),
      delivery_method     = COALESCE(?, delivery_method),
      data_scope          = COALESCE(?, data_scope),
      lookback_days       = COALESCE(?, lookback_days),
      report_complexity   = COALESCE(?, report_complexity),
      custom_instructions = COALESCE(?, custom_instructions),
      work_days_only      = COALESCE(?, work_days_only),
      updated_at          = CURRENT_TIMESTAMP
    WHERE user_id = ?
  `);

  const result = update.run(
    deliveryTime       !== undefined ? deliveryTime          : null,
    deliveryMethod     !== undefined ? deliveryMethod        : null,
    dataScope          !== undefined ? dataScope.join(',')   : null,
    lookbackDays       !== undefined ? Number(lookbackDays)  : null,
    reportComplexity   !== undefined ? Number(reportComplexity) : null,
    customInstructions !== undefined ? customInstructions    : null,
    workDaysOnly       !== undefined ? (workDaysOnly ? 1 : 0) : null,
    user.id,
  );

  if (result.changes === 0) {
    console.error(`[preferences] UPDATE changed 0 rows for user ${user.id} — no preferences row found`);
  } else {
    console.log(`[preferences] saved for user ${user.id} (${entraOid.slice(0, 8)}…)`);
  }

  // Update enrollment status if provided
  if (isEnrolled !== undefined) {
    db.prepare('UPDATE users SET is_enrolled = ? WHERE id = ?')
      .run(isEnrolled ? 1 : 0, user.id);
  }

  res.json({ saved: true });
});

/**
 * POST /api/enrollment
 * Enrolls the authenticated user to receive briefings.
 */
router.post('/enrollment', requireAuth, (req, res) => {
  const entraOid = req.session.account.localAccountId || '';
  const user = db.prepare('SELECT id FROM users WHERE entra_oid = ?').get(entraOid);

  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  db.prepare('UPDATE users SET is_enrolled = 1 WHERE id = ?').run(user.id);
  res.json({ enrolled: true });
});

/**
 * DELETE /api/enrollment
 * Un-enrolls the authenticated user from receiving briefings.
 */
router.delete('/enrollment', requireAuth, (req, res) => {
  const entraOid = req.session.account.localAccountId || '';
  const user = db.prepare('SELECT id FROM users WHERE entra_oid = ?').get(entraOid);

  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  db.prepare('UPDATE users SET is_enrolled = 0 WHERE id = ?').run(user.id);
  res.json({ enrolled: false });
});

/**
 * POST /api/briefing/generate
 * Generates a brief for the authenticated user using their saved preferences.
 */
router.post('/briefing/generate', requireAuth, async (req, res) => {
  const entraOid = req.session.account.localAccountId || '';
  const user = db.prepare('SELECT id FROM users WHERE entra_oid = ?').get(entraOid);
  if (!user) return res.status(404).json({ error: 'User not found' });

  let prefs = db.prepare('SELECT * FROM preferences WHERE user_id = ?').get(user.id);
  if (!prefs) {
    db.prepare('INSERT OR IGNORE INTO preferences (user_id) VALUES (?)').run(user.id);
    prefs = db.prepare('SELECT * FROM preferences WHERE user_id = ?').get(user.id);
  }

  // Allow caller to override with current form values (not yet saved to DB)
  const body = req.body || {};
  prefs.dataScope          = Array.isArray(body.dataScope)          ? body.dataScope          : (prefs.data_scope || 'mailbox,calendar,teams,transcripts').split(',').filter(Boolean);
  prefs.lookbackDays       = body.lookbackDays       != null        ? Number(body.lookbackDays)       : (prefs.lookback_days    ?? 14);
  prefs.reportComplexity   = body.reportComplexity   != null        ? Number(body.reportComplexity)   : (prefs.report_complexity ?? 1);
  prefs.customInstructions = body.customInstructions != null        ? body.customInstructions         : (prefs.custom_instructions || '');
  prefs.deliveryMethod     = body.deliveryMethod     != null        ? body.deliveryMethod             : (prefs.delivery_method  || 'email');

  const userRow = db.prepare('SELECT email, display_name FROM users WHERE id = ?').get(user.id);

  try {
    const { generateBrief } = require('../services/briefingService');
    const result = await generateBrief(user.id, entraOid, prefs);
    const emailStats = result.dataFetched ? { ...result.dataFetched, lookbackDays: prefs.lookbackDays } : undefined;

    // Deliver immediately — on-demand generate always sends regardless of daily log
    const deliveryErrors = {};
    const method = prefs.deliveryMethod;
    if (method === 'teams' || method === 'both') {
      try { await sendTeamsDM(entraOid, result.brief); }
      catch (e) { deliveryErrors.teams = e.message; console.error('[generate] Teams DM failed:', e.message); }
    }
    if (method === 'email' || method === 'both') {
      try { await sendEmail(userRow.email, userRow.display_name, result.brief, emailStats); }
      catch (e) { deliveryErrors.email = e.message; console.error('[generate] email failed:', e.message); }
    }

    res.json({ status: 'ok', ...result, deliveryErrors: Object.keys(deliveryErrors).length ? deliveryErrors : undefined });
  } catch (err) {
    console.error('[/api/briefing/generate]', err);
    res.status(500).json({ error: err.message || 'Brief generation failed' });
  }
});

/**
 * DELETE /api/delivery-logs/today
 * Clears today's delivery log entries for the current user.
 * Allows re-delivery after a failed or duplicate run.
 */
router.delete('/delivery-logs/today', requireAuth, (req, res) => {
  const entraOid = req.session.account.localAccountId || '';
  const user = db.prepare('SELECT id FROM users WHERE entra_oid = ?').get(entraOid);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const result = db.prepare(
    `DELETE FROM delivery_logs WHERE user_id = ? AND date(delivered_at) = date('now')`
  ).run(user.id);

  res.json({ cleared: result.changes });
});

// ── Admin routes ──────────────────────────────────────────────────────────────

/**
 * GET /api/admin/users
 * Returns all users with their preferences and today's delivery status.
 * Admin only.
 */
router.get('/admin/users', requireAuth, requireAdmin, (req, res) => {
  const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jerusalem' });

  const users = db.prepare(`
    SELECT
      u.id,
      u.email,
      u.display_name,
      u.is_enrolled,
      u.last_seen,
      p.delivery_time,
      p.delivery_method,
      -- Today's most recent delivery log entry
      dl.status        AS today_status,
      dl.method        AS today_method,
      dl.delivered_at  AS today_at,
      dl.error_message AS today_error
    FROM users u
    LEFT JOIN preferences p ON p.user_id = u.id
    LEFT JOIN delivery_logs dl ON dl.id = (
      SELECT id FROM delivery_logs
      WHERE user_id = u.id
        AND date(delivered_at) = ?
      ORDER BY id DESC
      LIMIT 1
    )
    ORDER BY u.display_name COLLATE NOCASE
  `).all(todayStr);

  res.json(users.map(u => ({
    id:            u.id,
    email:         u.email,
    displayName:   u.display_name,
    isEnrolled:    Boolean(u.is_enrolled),
    lastSeen:      u.last_seen,
    deliveryTime:  u.delivery_time  || '07:00',
    deliveryMethod: u.delivery_method || 'both',
    todayStatus:   u.today_status  || null,
    todayMethod:   u.today_method  || null,
    todayAt:       u.today_at      || null,
    todayError:    u.today_error   || null,
  })));
});

/**
 * DELETE /api/admin/users/:id/delivery-logs/today
 * Clears today's delivery log for a specific user, allowing re-delivery.
 * Admin only.
 */
router.delete('/admin/users/:id/delivery-logs/today', requireAuth, requireAdmin, (req, res) => {
  const userId = Number(req.params.id);
  if (!userId || !Number.isInteger(userId)) {
    return res.status(400).json({ error: 'Invalid user id' });
  }

  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const result = db.prepare(
    `DELETE FROM delivery_logs WHERE user_id = ? AND date(delivered_at) = date('now')`
  ).run(userId);

  console.log(`[admin] delivery log reset for user ${userId} — ${result.changes} rows cleared`);
  res.json({ cleared: result.changes });
});

/**
 * GET /api/admin/debug-conv
 * Temporary diagnostic: conversations + bot_conversations table state. Admin only.
 */
router.get('/admin/debug-conv', requireAuth, requireAdmin, (req, res) => {
  const conversations = db.prepare(
    'SELECT id, user_id, teams_conversation_id, opened_at, last_active_at, closed_at FROM conversations ORDER BY id DESC LIMIT 10'
  ).all();
  const messages = db.prepare(
    'SELECT id, conversation_id, role, substr(content,1,80) as content_preview, sent_at FROM conversation_messages ORDER BY id DESC LIMIT 20'
  ).all();
  const botConvs = db.prepare(
    'SELECT aad_object_id, conversation_id, service_url, updated_at FROM bot_conversations'
  ).all();
  const users = db.prepare('SELECT id, email, entra_oid FROM users').all();
  const tokens = db.prepare('SELECT user_id, run_at, input_tokens, output_tokens FROM token_usage ORDER BY id DESC LIMIT 5').all();
  const botDebug = db.prepare('SELECT * FROM bot_debug ORDER BY id DESC LIMIT 20').all();
  res.json({ conversations, messages, botConvs, users, tokens, botDebug });
});

module.exports = router;
