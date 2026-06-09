'use strict';

const msal = require('@azure/msal-node');
const { msalConfig } = require('../authConfig');

/**
 * AuthProvider wraps ConfidentialClientApplication to handle the PKCE-enhanced
 * auth code flow for Express. All token handling stays server-side — no tokens
 * are sent to the React client (D-09).
 *
 * Pattern source: https://learn.microsoft.com/en-us/azure/active-directory/develop/tutorial-v2-nodejs-webapp-msal
 */
class AuthProvider {
  constructor(config) {
    this.msalConfig = config;
    this.cryptoProvider = new msal.CryptoProvider();
  }

  getMsalInstance() {
    return new msal.ConfidentialClientApplication(this.msalConfig);
  }

  /**
   * Returns Express middleware that initiates the auth code flow.
   * Generates PKCE codes, stores them in session, redirects to Microsoft.
   */
  login(options = {}) {
    return async (req, res, next) => {
      try {
        // Encode the post-login redirect destination in the state parameter
        const state = this.cryptoProvider.base64Encode(
          JSON.stringify({ successRedirect: options.successRedirect || '/' })
        );

        const { verifier, challenge } = await this.cryptoProvider.generatePkceCodes();

        // Store PKCE codes in session — needed in the callback (leg 2)
        req.session.pkceCodes = {
          challengeMethod: 'S256',
          verifier,
          challenge,
        };
        req.session.authCodeUrlRequest = {
          state,
          scopes: options.scopes || [],
          redirectUri: options.redirectUri,
          // QUERY mode: Microsoft redirects back via GET, so SameSite=Lax session
          // cookie is included. FORM_POST is a cross-origin POST — session cookie dropped.
          responseMode: msal.ResponseMode.QUERY,
          codeChallenge: challenge,
          codeChallengeMethod: 'S256',
        };
        req.session.authCodeRequest = {
          state,
          scopes: options.scopes || [],
          redirectUri: options.redirectUri,
          code: '', // filled in by handleRedirect
        };

        const msalInstance = this.getMsalInstance();
        const authCodeUrlResponse = await msalInstance.getAuthCodeUrl(
          req.session.authCodeUrlRequest
        );

        // Save session to SQLite before redirect — ensures pkceCodes is
        // persisted before the browser navigates to Microsoft and back.
        req.session.save(() => res.redirect(authCodeUrlResponse));
      } catch (err) {
        next(err);
      }
    };
  }

  /**
   * Returns Express middleware that handles the POST callback from Microsoft.
   * Exchanges auth code for tokens, stores cache + account in session.
   * Microsoft sends the auth code as form data (FORM_POST mode).
   */
  handleRedirect() {
    return async (req, res, next) => {
      try {
        // QUERY mode: code arrives as query param (GET); FORM_POST would be req.body
        const code  = req.query.code  || req.body?.code;
        const state = req.query.state || req.body?.state;

        if (!code) {
          return res.status(400).send('Missing auth code in callback');
        }

        const msalInstance = this.getMsalInstance();

        // Pitfall 3: MUST deserialize token cache from session before calling acquireTokenByCode
        if (req.session.tokenCache) {
          msalInstance.getTokenCache().deserialize(req.session.tokenCache);
        }

        const tokenResponse = await msalInstance.acquireTokenByCode(
          {
            ...req.session.authCodeRequest,
            code,
            codeVerifier: req.session.pkceCodes?.verifier,
          },
          req.query
        );

        // Store token cache + account in session — no tokens sent to React (D-09)
        req.session.tokenCache        = msalInstance.getTokenCache().serialize();
        req.session.idToken           = tokenResponse.idToken;
        req.session.account           = tokenResponse.account;
        req.session.isAuthenticated   = true;

        const stateObj = JSON.parse(
          this.cryptoProvider.base64Decode(state)
        );
        res.redirect(stateObj.successRedirect);
      } catch (err) {
        next(err);
      }
    };
  }

  /**
   * Returns Express middleware that logs out: destroys session, redirects
   * to Azure logout endpoint which then redirects to POST_LOGOUT_REDIRECT_URI.
   */
  logout(options = {}) {
    return (req, res) => {
      const logoutUri = [
        `${this.msalConfig.auth.authority}/oauth2/v2.0/logout`,
        `?post_logout_redirect_uri=${encodeURIComponent(options.postLogoutRedirectUri)}`,
      ].join('');

      req.session.destroy(() => res.redirect(logoutUri));
    };
  }
}

// Export a single shared instance (auth config is static)
module.exports = new AuthProvider(msalConfig);
