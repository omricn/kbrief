'use strict';

/**
 * Demo auth middleware for KBrief.
 * When DEMO_MODE=true, injects a fake authenticated session so every
 * request is treated as coming from a logged-in user.
 * Placed before requireAuth in the middleware stack.
 */
function demoAuth(req, res, next) {
  if (process.env.DEMO_MODE !== 'true') return next();

  req.session.isAuthenticated = true;
  req.session.account = {
    username: 'demo@demo.com',
    name: 'Demo User',
  };
  next();
}

module.exports = { demoAuth };
