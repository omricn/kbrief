---
phase: 01-foundation-and-auth
plan: "03"
subsystem: msal-auth
tags: [msal, express-session, auth, oauth2, confidential-client]
dependency_graph:
  requires:
    - express-app-skeleton
    - sqlite-session-store
  provides:
    - msal-auth-routes
    - require-auth-middleware
    - api-me-endpoint
  affects: []
tech_stack:
  added: []
  patterns:
    - MSAL ConfidentialClientApplication (backend-only, no PKCE)
    - QUERY response mode (GET redirect, not cross-origin FORM_POST)
    - Manual cookie signing to bypass on-headers Express 5/Node 22 incompatibility
    - Session backed by better-sqlite3-session-store
key_files:
  created:
    - server/auth/AuthProvider.js
    - server/authConfig.js
    - server/middleware/requireAuth.js
  modified:
    - server/routes/auth.js
    - server/routes/api.js
    - package.json
decisions:
  - "No PKCE — ConfidentialClientApplication with client_secret provides equivalent security; eliminates session-save-before-redirect timing issue"
  - "QUERY response mode instead of FORM_POST — FORM_POST is cross-origin; SameSite=Lax drops session cookie on cross-origin POST"
  - "Manual Set-Cookie header after session.save() — express-session's on-headers mechanism (patches res.writeHead) does not fire reliably on Express 5 + Node 22; using cookie-signature + cookie packages directly"
  - "All server deps moved from server/package.json to root package.json — required for Azure Oryx build (only compresses top-level node_modules)"
  - "REDIRECT_URI sourced from REDIRECT_URI env var (not hardcoded) defaulting to localhost"
metrics:
  completed_date: "2026-06-09"
  tasks_completed: 4
  files_created: 3
  files_modified: 3
---

# Phase 1 Plan 03: MSAL Backend Auth Summary

MSAL ConfidentialClientApplication backend auth with `/auth/login`, `/auth/redirect`, `/auth/logout` routes, `/api/me` endpoint returning identity + admin flag, and `requireAuth` middleware. Deployed and verified live at https://kbrief.kramerav.com.

## Tasks Completed

| Task | Name | Files |
|------|------|-------|
| T1 | authConfig.js + MSAL instance config | server/authConfig.js |
| T2 | AuthProvider class (login, handleRedirect, logout) | server/auth/AuthProvider.js |
| T3 | Auth routes + requireAuth middleware | server/routes/auth.js, server/middleware/requireAuth.js |
| T4 | /api/me endpoint with isAdmin flag | server/routes/api.js |

## Files Created / Modified

| File | Purpose |
|------|---------|
| `server/authConfig.js` | MSAL config (clientId, authority, clientSecret from env); exports msalConfig + REDIRECT_URI + POST_LOGOUT_REDIRECT_URI |
| `server/auth/AuthProvider.js` | AuthProvider class: login() → getAuthCodeUrl (QUERY mode, no PKCE) → res.redirect; handleRedirect() → acquireTokenByCode → session.save → manual Set-Cookie → res.redirect; logout() → session.destroy → Azure logout |
| `server/middleware/requireAuth.js` | Middleware: checks req.session.isAuthenticated; returns 401 JSON if not; calls next() if yes |
| `server/routes/auth.js` | GET /auth/login, GET /auth/redirect, GET /auth/logout wired to AuthProvider methods |
| `server/routes/api.js` | GET /api/me: returns {authenticated, email, displayName, isAdmin} or 401 {authenticated: false} |

## Key Technical Decisions

### No PKCE
PKCE (Proof Key for Code Exchange) is only required for public clients (SPA, mobile) where the client secret can't be kept secret. `ConfidentialClientApplication` with a `client_secret` already provides equivalent protection. Removing PKCE eliminates the need to store verifier/challenge in session before the redirect, removing a source of session timing bugs.

### QUERY Response Mode
Microsoft's FORM_POST mode sends the auth code via a cross-origin POST from `login.microsoftonline.com`. Browsers apply `SameSite=Lax` policy: session cookies are not sent on cross-origin POST requests. The session is lost between login initiation and callback. QUERY mode uses a GET redirect, which carries cookies and avoids this issue.

### Manual Cookie Signing (Express 5 + Node 22 workaround)
`express-session` uses the `on-headers` package to set the `Set-Cookie` header. `on-headers` works by patching `res.writeHead`. In Express 5 + Node 22, `res.writeHead` is not reliably called through the patched instance property during `res.redirect()`, so the cookie-set callback never fires. Fix: after `session.save()`, manually construct the signed cookie value using `cookie-signature` and `cookie` (both already transitive deps of express-session) and call `res.setHeader('Set-Cookie', ...)` explicitly before `res.redirect()`.

## Security Verification

- AZURE_CLIENT_SECRET: read from `process.env.AZURE_CLIENT_SECRET` only, never in code
- ANTHROPIC_API_KEY: not referenced in auth files
- Session cookie: httpOnly=true, secure=production, sameSite=lax, maxAge=8h
- requireAuth returns 401 JSON (not redirect) for API routes — prevents open redirect via header injection
- ADMIN_EMAILS: env-configured, never in code; lowercase comparison prevents case-bypass

## Self-Check: PASSED

Verified live at https://kbrief.kramerav.com (2026-06-09):
- GET /auth/login → 302 to login.microsoftonline.com ✓
- GET /auth/redirect (with valid code) → session saved, Set-Cookie set, 302 to / ✓
- GET /api/me (authenticated) → {authenticated: true, email: ocohen@kramerav.com, displayName: Omri Cohen, isAdmin: true} ✓
- GET /api/me (unauthenticated) → 401 {authenticated: false} ✓
- Admin link visible for ocohen@kramerav.com ✓
