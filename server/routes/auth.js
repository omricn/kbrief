'use strict';

const router = require('express').Router();
const authProvider = require('../auth/AuthProvider');
const { REDIRECT_URI, POST_LOGOUT_REDIRECT_URI } = require('../authConfig');

/**
 * GET /auth/login
 * Initiates the MSAL PKCE auth code flow.
 * Redirects browser to login.microsoftonline.com.
 *
 * IMPORTANT: REDIRECT_URI must exactly match what is registered in Azure App Registration.
 * Default: http://localhost:3000/auth/redirect
 */
router.get('/login', authProvider.login({
  scopes: ['openid', 'profile', 'email'],
  redirectUri: REDIRECT_URI,
  successRedirect: '/',
}));

/**
 * POST /auth/redirect
 * Microsoft posts the auth code here as form data (FORM_POST mode).
 * express.urlencoded() in server/index.js MUST be registered before this router.
 * Exchanges code for tokens, stores in session, redirects to app.
 */
router.post('/redirect', authProvider.handleRedirect());

/**
 * GET /auth/logout
 * Destroys Express session, redirects to Azure logout endpoint.
 */
router.get('/logout', authProvider.logout({
  postLogoutRedirectUri: POST_LOGOUT_REDIRECT_URI,
}));

module.exports = router;
