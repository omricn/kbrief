'use strict';

const router = require('express').Router();
const { requireAuth } = require('../middleware/requireAuth');

// Parse ADMIN_EMAILS here as well so /api/me can compute isAdmin
// (Intentionally re-parsed here rather than importing from middleware to avoid
// circular dependencies in future phases. Both read from the same env var.)
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map(e => e.trim().toLowerCase())
  .filter(Boolean);

/**
 * GET /api/me
 * Returns identity info for the currently authenticated session.
 * React frontend calls this to determine if user is logged in (D-09).
 *
 * Returns 401 { authenticated: false } if no session.
 * Returns 200 { authenticated: true, email, displayName, isAdmin } if authenticated.
 */
router.get('/me', (req, res) => {
  if (!req.session.isAuthenticated || !req.session.account) {
    return res.status(401).json({ authenticated: false });
  }

  const email = (req.session.account.username || '').toLowerCase();

  res.json({
    authenticated: true,
    email:         req.session.account.username,
    displayName:   req.session.account.name,
    isAdmin:       ADMIN_EMAILS.includes(email),
  });
});

module.exports = router;
