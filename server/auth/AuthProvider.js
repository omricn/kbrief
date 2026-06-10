'use strict';

const msal            = require('@azure/msal-node');
const cookieSignature = require('cookie-signature');
const cookiePkg       = require('cookie');
const { msalConfig, REDIRECT_URI } = require('../authConfig');

class AuthProvider {
  constructor(config) {
    this.msalConfig = config;
    this.cryptoProvider = new msal.CryptoProvider();
  }

  getMsalInstance() {
    return new msal.ConfidentialClientApplication(this.msalConfig);
  }

  /**
   * Initiates the auth code flow (QUERY response mode, no PKCE).
   * PKCE is only required for public clients (SPA/mobile); a confidential
   * client with a client secret already provides equivalent security.
   * Not using PKCE eliminates the session-save-before-redirect timing issue.
   */
  login(options = {}) {
    return async (req, res, next) => {
      try {
        const state = this.cryptoProvider.base64Encode(
          JSON.stringify({ successRedirect: options.successRedirect || '/' })
        );

        const msalInstance = this.getMsalInstance();
        const authCodeUrlResponse = await msalInstance.getAuthCodeUrl({
          state,
          scopes: options.scopes || [],
          redirectUri: options.redirectUri,
          responseMode: msal.ResponseMode.QUERY,
        });

        res.redirect(authCodeUrlResponse);
      } catch (err) {
        next(err);
      }
    };
  }

  /**
   * Handles the GET callback from Microsoft (?code=...&state=...).
   * Exchanges auth code for tokens and stores identity in session.
   * No PKCE verifier needed (confidential client flow).
   */
  handleRedirect() {
    return async (req, res, next) => {
      try {
        const code  = req.query.code;
        const state = req.query.state;

        console.log('[handleRedirect] code present:', !!code, '| session ID:', req.session?.id);

        if (!code) {
          return res.status(400).send('Missing auth code in callback');
        }

        const msalInstance = this.getMsalInstance();

        if (req.session.tokenCache) {
          msalInstance.getTokenCache().deserialize(req.session.tokenCache);
        }

        const tokenResponse = await msalInstance.acquireTokenByCode(
          {
            redirectUri: REDIRECT_URI,
            scopes: ['openid', 'profile', 'email'],
            code,
          },
          req.query
        );

        console.log('[handleRedirect] token acquired for:', tokenResponse?.account?.username);

        req.session.tokenCache      = msalInstance.getTokenCache().serialize();
        req.session.account         = tokenResponse.account;
        req.session.isAuthenticated = true;

        const stateObj = JSON.parse(this.cryptoProvider.base64Decode(state));

        req.session.save(err => {
          if (err) {
            console.error('[handleRedirect] session.save error:', err);
            return next(err);
          }
          console.log('[handleRedirect] session saved, redirecting to:', stateObj.successRedirect);

          // Manually set the session cookie.
          // express-session normally uses on-headers (patches res.writeHead) to set the
          // cookie, but that mechanism doesn't fire reliably on Express 5 + Node 22.
          // Explicitly signing and setting the header here guarantees the browser gets it.
          const secret  = process.env.SESSION_SECRET || 'dev-secret-change-in-production';
          const signed   = 's:' + cookieSignature.sign(req.session.id, secret);
          const serialized = cookiePkg.serialize('connect.sid', signed, {
            httpOnly: true,
            secure:   process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path:     '/',
            maxAge:   8 * 60 * 60,
          });
          res.setHeader('Set-Cookie', serialized);

          res.redirect(stateObj.successRedirect);
        });
      } catch (err) {
        console.error('[handleRedirect] error:', err.message, err.stack);
        next(err);
      }
    };
  }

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

module.exports = new AuthProvider(msalConfig);
