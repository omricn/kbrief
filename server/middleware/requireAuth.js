'use strict';

// Parsed once at module load time — env var doesn't change at runtime
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map(e => e.trim().toLowerCase())
  .filter(Boolean);

/**
 * Express middleware: requires an authenticated session.
 * Returns 401 JSON if not authenticated.
 * Use on all /api/* routes that need auth.
 */
function requireAuth(req, res, next) {
  if (!req.session.isAuthenticated) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  next();
}

/**
 * Express middleware: requires the logged-in user to be in ADMIN_EMAILS.
 * Must be used AFTER requireAuth.
 */
function requireAdmin(req, res, next) {
  const email = req.session.account?.username?.toLowerCase() || '';
  if (!ADMIN_EMAILS.includes(email)) {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

module.exports = { requireAuth, requireAdmin, ADMIN_EMAILS };
