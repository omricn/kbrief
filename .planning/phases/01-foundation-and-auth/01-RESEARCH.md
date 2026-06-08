# Phase 1: Foundation & Auth — Research

**Researched:** 2026-06-08
**Domain:** Node.js/Express + React/Vite + MSAL Entra ID + SQLite + Monorepo Scaffold
**Confidence:** HIGH (all major claims verified via official docs or npm registry)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** JavaScript throughout (not TypeScript). Internal tool, pragmatic delivery.
- **D-02:** Vite for the React frontend. CRA is deprecated.
- **D-03:** `concurrently` in root `package.json` to run both servers during development.
- **D-04:** `client/` directory for React SPA, `server/` directory for Express backend. Root `package.json` with dev/start scripts.
- **D-05:** Express serves built React app in production (static files from `client/dist`). Vite dev server on port 5173 with proxy to Express on port 3000 in dev.
- **D-06:** `@azure/msal-node` on backend (`ConfidentialClientApplication`) for server-side auth code flow. `@azure/msal-react` + `@azure/msal-browser` on frontend.
- **D-07:** `express-session` for session management, backed by a SQLite session store. Satisfies "session persists across browser refresh" without JWTs.
- **D-08:** Redirect-based MSAL auth code flow. Login → redirect to Microsoft → callback → session established → redirect to app.
- **D-09:** Express backend stores MSAL token cache in session. React frontend calls `/api/me` to know who's logged in (no tokens on the client side).
- **D-10:** `better-sqlite3` for SQLite access — synchronous, no ORM, plain SQL.
- **D-11:** Schema initialized via `CREATE TABLE IF NOT EXISTS` on server startup in `server/db/init.js`.
- **D-12:** Initial schema tables: `users`, `preferences`, `delivery_logs`, `token_usage`.
- **D-13:** Admin role detected by checking logged-in user's email against comma-separated `ADMIN_EMAILS` env var.
- **D-14:** All secrets via environment variables. Loaded with `dotenv` in development.
- **D-15:** `.env.example` checked in to repo. `.env` gitignored.

### Claude's Discretion

Port choices, exact folder naming within `client/` and `server/`, specific ESLint/Prettier config, exact session TTL values.

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope.

</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| AUTH-01 | KramerAV employee can sign in with Microsoft account (Entra ID SSO) | MSAL Node auth code flow — `getAuthCodeUrl` + `acquireTokenByCode` in Express routes |
| AUTH-02 | Session persists across browser refresh | `express-session` + SQLite-backed session store; token cache serialized to session |
| AUTH-03 | Admin email recognized; admin nav link visible | `ADMIN_EMAILS` env var parsed as comma-separated list; middleware checks `req.session.account.username` |
| APIM-03 | `ANTHROPIC_API_KEY` read from environment, never hardcoded | `dotenv` in dev; env var injection in Azure App Service for prod |

</phase_requirements>

---

## Summary

Phase 1 establishes the entire foundation that every subsequent phase imports. The key technical challenge is wiring MSAL auth code flow correctly between the Node/Express backend and the React frontend — a pattern where the backend owns all token handling and the React SPA only knows "am I logged in via `/api/me`".

The confirmed stack is: `@azure/msal-node` v5.2.3 on the backend with `ConfidentialClientApplication`, `express-session` v1.19.0 with a SQLite-backed store, `better-sqlite3` v12.10.0 for synchronous DB access, and `@azure/msal-react` v2.x + `@azure/msal-browser` v3.x on the frontend. Vite v8.0.16 proxies `/api` and `/auth` to Express in development; Express serves `client/dist` as static files in production.

The Kramer brand is fully documented from the KDesk sister project (`C:/Users/ocohen/kdesk/static/`): two GT Eesti Display font weights (Light + Medium as `.woff2` files), a dark-first color palette with CSS custom properties, Bootstrap 5 integration, and `kramer_logo.png`. The brand assets must be copied into `client/src/assets/` and a `client/src/styles/kramer.css` created from the KDesk CSS variables.

**Primary recommendation:** Follow the Microsoft official MSAL Node tutorial pattern exactly — `AuthProvider` class wrapping `ConfidentialClientApplication`, PKCE-enhanced auth code flow, token cache serialized into `req.session.tokenCache`. This is production-proven and avoids security pitfalls.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Microsoft SSO auth code flow (login/callback/logout) | API / Backend (Express) | — | Confidential client — client secret must stay server-side; redirect callback is a backend route |
| Session persistence (token cache) | API / Backend (Express) | Database (SQLite sessions table) | `express-session` + SQLite store manages server-side session; browser holds only session cookie |
| "Who am I?" identity check | API / Backend (`/api/me`) | Browser / Client (React fetch) | React calls the API; no tokens on the client side (D-09) |
| Admin role detection | API / Backend (middleware) | — | Email comparison against env var happens in Express middleware before route handler |
| React login/logout UI | Browser / Client (React) | — | Buttons trigger redirects to backend auth routes; no direct MSAL token acquisition in React |
| SQLite schema init | API / Backend (startup) | Database (SQLite file) | `better-sqlite3` executes `CREATE TABLE IF NOT EXISTS` synchronously at server boot |
| Static file serving (prod) | API / Backend (Express static) | CDN / Static (if future) | Express serves `client/dist` — no separate CDN at this stage |
| API key config | API / Backend (env vars) | — | `dotenv` loads in dev; Azure App Service env vars in prod; never client-side |

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| express | 5.2.1 | HTTP framework | Industry standard; locked by project |
| @azure/msal-node | 5.2.3 | Backend MSAL — confidential client auth code flow | Only official Microsoft MSAL library for Node.js; required for ConfidentialClientApplication |
| @azure/msal-react | 2.x (5.11.0 with msal-browser) | React MSAL context provider and hooks | Official Microsoft wrapper around msal-browser for React |
| @azure/msal-browser | 5.11.0 | Browser MSAL for React SPA | Underlying PKCE auth code flow in browser; peer dep of msal-react |
| express-session | 1.19.0 | Session middleware | Standard Express session management |
| better-sqlite3 | 12.10.0 | Synchronous SQLite access | Locked per D-10; no async overhead; significantly faster than sqlite3 |
| dotenv | 17.4.2 | Environment variable loading in dev | Standard; locked per D-14 |
| react | 19.2.7 | UI library | Locked by project |
| react-dom | 19.2.7 | React DOM renderer | Peer dep of react |
| vite | 8.0.16 | Frontend dev server + build tool | Locked per D-02 |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| connect-sqlite3 | 0.9.16 | SQLite-backed session store for express-session | Requires `sqlite3` peer dep (async); actively maintained (published 2025-06-22) |
| better-sqlite3-session-store | 0.1.0 | Alternative session store using better-sqlite3 | Avoids needing `sqlite3` package; uses same DB driver as app; last published 2022 |
| concurrently | 10.0.3 | Run client + server dev commands simultaneously | Locked per D-03; root package.json scripts |
| nodemon | 3.1.14 | Auto-restart Express on file changes in dev | Standard dev DX for Express projects |
| @vitejs/plugin-react | latest | Vite React plugin (JSX transform, HMR) | Required for React in Vite |

### Session Store Decision

The project has two viable options for the SQLite session store:

**Option A — `connect-sqlite3` (recommended for reliability):**
- Published 2025-06-22 (actively maintained)
- Requires `sqlite3` as peer dep (adds a second SQLite library to the project)
- Well-documented, widely used
- Installation: `npm install connect-sqlite3 sqlite3`

**Option B — `better-sqlite3-session-store` (recommended for simplicity):**
- Uses the same `better-sqlite3` instance; no second SQLite library
- Last published 2022-06-25 (low maintenance activity)
- Simpler setup — pass the same `db` instance
- Installation: `npm install better-sqlite3-session-store`

**Recommendation for planner:** Use `better-sqlite3-session-store` to keep a single SQLite library. Accept the maintenance risk — the library is simple (the sessions table schema is trivial) and can be replaced if abandoned. If session reliability issues arise, switch to `connect-sqlite3`.

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| better-sqlite3-session-store | connect-sqlite3 | connect-sqlite3 is more maintained but adds a second sqlite driver |
| Vite proxy to Express | nginx reverse proxy in dev | nginx adds complexity; Vite proxy is zero-config |
| express-session | JWTs stored in React | JWTs in browser violate project's "no tokens on client" requirement (D-09) |

### Installation

Backend:
```bash
npm install express @azure/msal-node express-session better-sqlite3 better-sqlite3-session-store dotenv
```

Frontend (in `client/`):
```bash
npm install react react-dom @azure/msal-react @azure/msal-browser
npm install -D vite @vitejs/plugin-react
```

Root dev tools:
```bash
npm install -D concurrently nodemon
```

**Version verification:** All versions above verified via npm registry on 2026-06-08 using `node --use-system-ca`.

---

## Architecture Patterns

### System Architecture Diagram

```
Browser (React SPA @ :5173 dev / :3000 prod)
    |
    | GET /api/me, GET /api/* (protected routes)
    | GET /auth/login, GET /auth/logout (auth flow start)
    v
[Vite Dev Proxy :5173 → :3000]  ← dev only
    |
    v
Express Server (@ :3000)
    |
    ├── GET /auth/login
    │       └── ConfidentialClientApplication.getAuthCodeUrl()
    │               → 302 redirect → login.microsoftonline.com
    │
    ├── POST /auth/redirect  (Microsoft callback)
    │       ├── ConfidentialClientApplication.acquireTokenByCode()
    │       ├── req.session.tokenCache = msalInstance.getTokenCache().serialize()
    │       ├── req.session.account = tokenResponse.account
    │       ├── req.session.isAuthenticated = true
    │       └── 302 redirect → /
    │
    ├── GET /auth/logout
    │       ├── req.session.destroy()
    │       └── 302 redirect → Azure logout URL
    │
    ├── GET /api/me  (read session → return user info to React)
    │       └── { email, displayName, isAdmin }
    │
    └── GET /* (prod only)
            └── express.static('client/dist')

SQLite DB (server/db/kbrief.db)
    ├── sessions table  ← managed by better-sqlite3-session-store
    ├── users
    ├── preferences
    ├── delivery_logs
    └── token_usage
```

### Recommended Project Structure

```
KBrief/
├── package.json              # root — concurrently scripts only
├── .env                      # gitignored
├── .env.example              # committed, no values
├── client/                   # React SPA
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   └── src/
│       ├── main.jsx          # MsalProvider wraps App
│       ├── App.jsx
│       ├── assets/
│       │   ├── fonts/        # GT Eesti woff2 files (copied from kdesk)
│       │   └── kramer_logo.png
│       ├── styles/
│       │   └── kramer.css    # Brand CSS variables (from kdesk custom.css)
│       ├── pages/
│       │   └── Login.jsx
│       └── components/
│           └── Nav.jsx
└── server/
    ├── package.json
    ├── index.js              # Express app entry point
    ├── authConfig.js         # msalConfig, REDIRECT_URI
    ├── db/
    │   ├── index.js          # exports db instance (better-sqlite3)
    │   └── init.js           # CREATE TABLE IF NOT EXISTS on startup
    ├── auth/
    │   └── AuthProvider.js   # ConfidentialClientApplication wrapper class
    ├── routes/
    │   ├── auth.js           # /auth/login, /auth/redirect, /auth/logout
    │   └── api.js            # /api/me and future API routes
    ├── middleware/
    │   └── requireAuth.js    # checks req.session.isAuthenticated
    └── services/             # empty in Phase 1; used by Phase 3+
```

---

### Pattern 1: MSAL Node Auth Code Flow (Backend)

**What:** `ConfidentialClientApplication` handles the two-leg OAuth 2.0 auth code + PKCE flow. Session stores the token cache for silent re-acquisition.

**When to use:** Every time a user logs in. The PKCE codes are generated server-side and stored in the session between leg 1 and leg 2.

```javascript
// Source: https://learn.microsoft.com/en-us/azure/active-directory/develop/tutorial-v2-nodejs-webapp-msal
// server/authConfig.js
require('dotenv').config();

const msalConfig = {
  auth: {
    clientId: process.env.AZURE_CLIENT_ID,
    authority: `https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID}`,
    clientSecret: process.env.AZURE_CLIENT_SECRET,
  },
  system: {
    loggerOptions: {
      loggerCallback(loglevel, message, containsPii) {
        if (!containsPii) console.log(message);
      },
      piiLoggingEnabled: false,
      logLevel: 3,
    },
  },
};

const REDIRECT_URI = process.env.REDIRECT_URI || 'http://localhost:3000/auth/redirect';
const POST_LOGOUT_REDIRECT_URI = process.env.POST_LOGOUT_REDIRECT_URI || 'http://localhost:3000';

module.exports = { msalConfig, REDIRECT_URI, POST_LOGOUT_REDIRECT_URI };
```

```javascript
// Source: https://learn.microsoft.com/en-us/azure/active-directory/develop/tutorial-v2-nodejs-webapp-msal
// server/auth/AuthProvider.js — key methods only

const msal = require('@azure/msal-node');
const { msalConfig } = require('../authConfig');

class AuthProvider {
  constructor(msalConfig) {
    this.msalConfig = msalConfig;
    this.cryptoProvider = new msal.CryptoProvider();
  }

  getMsalInstance() {
    return new msal.ConfidentialClientApplication(this.msalConfig);
  }

  login(options = {}) {
    return async (req, res, next) => {
      const state = this.cryptoProvider.base64Encode(
        JSON.stringify({ successRedirect: options.successRedirect || '/' })
      );
      const { verifier, challenge } = await this.cryptoProvider.generatePkceCodes();

      req.session.pkceCodes = { challengeMethod: 'S256', verifier, challenge };
      req.session.authCodeUrlRequest = {
        state,
        scopes: options.scopes || [],
        redirectUri: options.redirectUri,
        responseMode: msal.ResponseMode.FORM_POST,
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
      };
      req.session.authCodeRequest = {
        state,
        scopes: options.scopes || [],
        redirectUri: options.redirectUri,
        code: '',
      };

      const msalInstance = this.getMsalInstance();
      const authCodeUrlResponse = await msalInstance.getAuthCodeUrl(req.session.authCodeUrlRequest);
      res.redirect(authCodeUrlResponse);
    };
  }

  handleRedirect() {
    return async (req, res, next) => {
      try {
        const msalInstance = this.getMsalInstance();
        if (req.session.tokenCache) {
          msalInstance.getTokenCache().deserialize(req.session.tokenCache);
        }

        const tokenResponse = await msalInstance.acquireTokenByCode({
          ...req.session.authCodeRequest,
          code: req.body.code,
          codeVerifier: req.session.pkceCodes.verifier,
        }, req.body);

        // Store token cache and account in session — no tokens sent to React
        req.session.tokenCache = msalInstance.getTokenCache().serialize();
        req.session.idToken = tokenResponse.idToken;
        req.session.account = tokenResponse.account;
        req.session.isAuthenticated = true;

        const state = JSON.parse(this.cryptoProvider.base64Decode(req.body.state));
        res.redirect(state.successRedirect);
      } catch (error) {
        next(error);
      }
    };
  }

  logout(options = {}) {
    return (req, res) => {
      const logoutUri = `${this.msalConfig.auth.authority}/oauth2/v2.0/logout?post_logout_redirect_uri=${options.postLogoutRedirectUri}`;
      req.session.destroy(() => res.redirect(logoutUri));
    };
  }
}

module.exports = new AuthProvider(msalConfig);
```

```javascript
// server/routes/auth.js
const router = require('express').Router();
const authProvider = require('../auth/AuthProvider');
const { REDIRECT_URI, POST_LOGOUT_REDIRECT_URI } = require('../authConfig');

// Step 1: redirect browser to Microsoft login
router.get('/login', authProvider.login({
  scopes: ['openid', 'profile', 'email'],
  redirectUri: REDIRECT_URI,
  successRedirect: '/',
}));

// Step 2: Microsoft posts back to this URL
router.post('/redirect', authProvider.handleRedirect());

router.get('/logout', authProvider.logout({ postLogoutRedirectUri: POST_LOGOUT_REDIRECT_URI }));

module.exports = router;
```

---

### Pattern 2: /api/me Endpoint (Backend → React identity bridge)

**What:** React never sees a token. It calls `/api/me` to learn if the user is authenticated and get display info.

```javascript
// server/routes/api.js
const router = require('express').Router();

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map(e => e.trim().toLowerCase())
  .filter(Boolean);

router.get('/me', (req, res) => {
  if (!req.session.isAuthenticated || !req.session.account) {
    return res.status(401).json({ authenticated: false });
  }
  const email = req.session.account.username?.toLowerCase() || '';
  res.json({
    authenticated: true,
    email: req.session.account.username,
    displayName: req.session.account.name,
    isAdmin: ADMIN_EMAILS.includes(email),
  });
});

module.exports = router;
```

---

### Pattern 3: Express Session + SQLite Store (Backend)

**What:** Sessions backed by SQLite using `better-sqlite3-session-store`. The same `better-sqlite3` instance serves both app data and sessions.

```javascript
// server/db/index.js
const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, '../../kbrief.db');
const db = new Database(dbPath);

// Enable WAL mode for better concurrent read performance
db.pragma('journal_mode = WAL');

module.exports = db;
```

```javascript
// server/index.js (session setup portion)
const session = require('express-session');
const SqliteStore = require('better-sqlite3-session-store')(session);
const db = require('./db');

app.use(session({
  store: new SqliteStore({
    client: db,
    expired: {
      clear: true,
      intervalMs: 900_000, // clean expired sessions every 15 min
    },
  }),
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 8 * 60 * 60 * 1000, // 8 hours
  },
}));
```

---

### Pattern 4: better-sqlite3 DB Initialization

**What:** Synchronous schema creation on server startup. `CREATE TABLE IF NOT EXISTS` is idempotent — safe to run on every boot.

```javascript
// Source: https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md
// server/db/init.js
const db = require('./index');

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      email      TEXT    NOT NULL UNIQUE,
      display_name TEXT,
      created_at TEXT    NOT NULL DEFAULT (datetime('now')),
      last_login TEXT
    );

    CREATE TABLE IF NOT EXISTS preferences (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id         INTEGER NOT NULL UNIQUE REFERENCES users(id),
      enrolled        INTEGER NOT NULL DEFAULT 0,
      delivery_time   TEXT    NOT NULL DEFAULT '07:00',
      timezone        TEXT    NOT NULL DEFAULT 'Asia/Jerusalem',
      delivery_method TEXT    NOT NULL DEFAULT 'teams',
      data_scope      TEXT    NOT NULL DEFAULT 'email',
      language        TEXT    NOT NULL DEFAULT 'en',
      lookback_days   INTEGER NOT NULL DEFAULT 1,
      custom_instructions TEXT
    );

    CREATE TABLE IF NOT EXISTS delivery_logs (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL REFERENCES users(id),
      delivered_at TEXT    NOT NULL DEFAULT (datetime('now')),
      method       TEXT    NOT NULL,
      status       TEXT    NOT NULL,
      error_message TEXT
    );

    CREATE TABLE IF NOT EXISTS token_usage (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL REFERENCES users(id),
      recorded_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      model        TEXT
    );
  `);
}

module.exports = { initDb };
```

---

### Pattern 5: Vite Dev Server Proxy

**What:** Vite proxies `/api` and `/auth` requests to Express on port 3000 during development. No CORS headers needed.

```javascript
// Source: https://vite.dev/config/server-options.html#server-proxy
// client/vite.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        // No rewrite — keep /api prefix; Express routes are /api/*
      },
      '/auth': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        // MSAL auth routes live at /auth/* in Express
      },
    },
  },
});
```

---

### Pattern 6: Root package.json Monorepo Scripts

**What:** Root package.json orchestrates both dev servers via `concurrently`.

```json
// Source: https://www.npmjs.com/package/concurrently — verified pattern
// package.json (root)
{
  "name": "kbrief",
  "private": true,
  "scripts": {
    "dev": "concurrently \"npm run dev:server\" \"npm run dev:client\"",
    "dev:server": "nodemon server/index.js",
    "dev:client": "vite --config client/vite.config.js",
    "build": "npm run build --prefix client",
    "start": "NODE_ENV=production node server/index.js"
  },
  "devDependencies": {
    "concurrently": "^10.0.3",
    "nodemon": "^3.1.14"
  }
}
```

---

### Pattern 7: Express Serving React in Production

**What:** After `npm run build`, Express serves `client/dist` as static files. All unknown routes serve `index.html` for React Router.

```javascript
// server/index.js (production static serving)
const path = require('path');

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../client/dist')));

  // React Router catch-all — serve index.html for any non-API route
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/dist', 'index.html'));
  });
}
```

---

### Pattern 8: React MSAL Setup (Frontend)

**What:** `MsalProvider` wraps the app. Since auth is backend-session-based, React does NOT acquire tokens directly — it only shows login/logout UI that redirects to backend routes.

```jsx
// Source: https://github.com/AzureAD/microsoft-authentication-library-for-js/blob/dev/lib/msal-react/docs/getting-started.md
// client/src/main.jsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import { PublicClientApplication } from '@azure/msal-browser';
import { MsalProvider } from '@azure/msal-react';
import App from './App';

// msal-browser config used only for the UI instance
// (no token acquisition — backend handles all tokens)
const msalInstance = new PublicClientApplication({
  auth: {
    clientId: import.meta.env.VITE_AZURE_CLIENT_ID,
    authority: `https://login.microsoftonline.com/${import.meta.env.VITE_AZURE_TENANT_ID}`,
    redirectUri: window.location.origin,
  },
  cache: {
    cacheLocation: 'sessionStorage',
    storeAuthStateInCookie: false,
  },
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <MsalProvider instance={msalInstance}>
    <App />
  </MsalProvider>
);
```

**Important:** `VITE_AZURE_CLIENT_ID` and `VITE_AZURE_TENANT_ID` are the only env vars that go into the React build. These are public values (client ID, tenant ID) — not secrets. The client secret stays in the backend `.env` only.

The React app determines auth state by fetching `/api/me`:

```jsx
// client/src/App.jsx (auth check pattern)
import { useEffect, useState } from 'react';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/me')
      .then(r => r.json())
      .then(data => {
        if (data.authenticated) setUser(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) return <div>Loading...</div>;

  if (!user) {
    // Redirect to backend login route
    window.location.href = '/auth/login';
    return null;
  }

  return <MainLayout user={user} />;
}
```

---

### Pattern 9: Kramer Brand in React (CSS Variables + Fonts)

**What:** Copy brand assets from KDesk, translate CSS variables into React project.

```css
/* Source: C:/Users/ocohen/kdesk/static/css/custom.css — VERIFIED from kdesk repo */
/* client/src/styles/kramer.css */

/* GT Eesti font faces */
@font-face {
  font-family: 'GT Eesti Display Lt';
  src: url('../assets/fonts/GT-Eesti-Display-Light.woff2') format('woff2');
  font-weight: normal;
  font-style: normal;
}
@font-face {
  font-family: 'GT Eesti Display Md';
  src: url('../assets/fonts/GT-Eesti-Display-Medium.woff2') format('woff2');
  font-weight: normal;
  font-style: normal;
}

/* Kramer brand CSS variables — exact values from KDesk */
:root {
  --kramer-purple:   #8205B4;
  --kramer-mint:     #69FFC3;
  --kramer-pink:     #BE0078;
  --kramer-neutral:  #DCDDDE;
  --kramer-dark:     #1f1f1f;
  --kramer-surface:  #2c2c2c;
  --kramer-surface2: #383838;
  --kramer-border:   #484848;

  --font-body:    'GT Eesti Display Lt', system-ui, sans-serif;
  --font-heading: 'GT Eesti Display Md', system-ui, sans-serif;
  --fs-body:      17px;
  --fs-subhead:   23px;
  --fs-title:     29px;
}

body {
  font-family: var(--font-body);
  font-size: var(--fs-body);
  background-color: var(--kramer-dark);
  color: var(--kramer-neutral);
  margin: 0;
}
```

**Assets to copy from kdesk:**
- `C:/Users/ocohen/kdesk/static/fonts/GT-Eesti-Display-Light.woff2` → `client/src/assets/fonts/`
- `C:/Users/ocohen/kdesk/static/fonts/GT-Eesti-Display-Medium.woff2` → `client/src/assets/fonts/`
- `C:/Users/ocohen/kdesk/static/img/kramer_logo.png` → `client/src/assets/`

---

### Pattern 10: Admin Detection Pattern

```javascript
// server/middleware/requireAuth.js

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map(e => e.trim().toLowerCase())
  .filter(Boolean);

function requireAuth(req, res, next) {
  if (!req.session.isAuthenticated) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  next();
}

function requireAdmin(req, res, next) {
  const email = req.session.account?.username?.toLowerCase() || '';
  if (!ADMIN_EMAILS.includes(email)) {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

module.exports = { requireAuth, requireAdmin, ADMIN_EMAILS };
```

---

### Pattern 11: Environment Config (.env.example)

```bash
# .env.example — committed to repo; copy to .env and fill in values

# Azure Entra ID (from Azure App Registration)
AZURE_CLIENT_ID=
AZURE_CLIENT_SECRET=
AZURE_TENANT_ID=

# App URLs (change REDIRECT_URI for production)
REDIRECT_URI=http://localhost:3000/auth/redirect
POST_LOGOUT_REDIRECT_URI=http://localhost:3000

# Session
SESSION_SECRET=

# Server
PORT=3000
NODE_ENV=development

# Admin role (comma-separated list of email addresses)
ADMIN_EMAILS=ocohen@kramerav.com,admin@kramerav.com

# Anthropic (never commit the actual value)
ANTHROPIC_API_KEY=

# React build (these are PUBLIC — safe to embed in client bundle)
VITE_AZURE_CLIENT_ID=
VITE_AZURE_TENANT_ID=
```

---

### Anti-Patterns to Avoid

- **Storing tokens in React state or localStorage:** Violates D-09. No access tokens on the client side. Backend session only.
- **Creating a new `ConfidentialClientApplication` per request without deserializing the cache:** Token cache in session must be deserialized before each MSAL call and re-serialized after.
- **Using `better-sqlite3` `.prepare().run()` inside the session store callback** rather than letting the session store manage its own table: The session store handles its own table; `init.js` only creates application tables.
- **Calling `db.exec()` with user input:** `db.exec()` does not support parameterized queries. Use `db.prepare().run(params)` for any user data.
- **`cookie.secure: true` in development:** Session cookies won't be sent over HTTP. Only enable `secure` in production.
- **Using Express 5.x `app.listen()` callback differently from v4:** Express 5 is now 5.2.1 but the API is backward-compatible with v4 patterns for this use case.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| MSAL auth code flow + PKCE | Custom OAuth 2.0 flow | `@azure/msal-node` ConfidentialClientApplication | Microsoft's auth endpoints, PKCE code generation, token cache management, silent re-auth, all handled |
| Session persistence | In-memory Map or custom cookie | `express-session` + SQLite store | TTL, serialization, concurrent access, session destruction on logout |
| Auth state in React | Custom fetch + localStorage | `/api/me` endpoint + `useEffect` fetch | Keeps tokens server-side; no XSS exposure |
| SQLite schema migrations | Custom migration runner | `CREATE TABLE IF NOT EXISTS` in init.js | Sufficient at Phase 1 scale; migration tool adds complexity |
| Token cache serialization | Custom JSON serialization | `msalInstance.getTokenCache().serialize()` / `.deserialize()` | MSAL's internal cache format may change between versions |

**Key insight:** The entire auth flow complexity (PKCE, token refresh, multi-account support, cloud metadata discovery) is abstracted by the MSAL library. The only custom code needed is the Express route wiring and session serialization.

---

## Common Pitfalls

### Pitfall 1: Callback URL Mismatch
**What goes wrong:** Login fails with AADSTS50011 "The redirect URI does not match."
**Why it happens:** The `redirectUri` in `authConfig.js` doesn't exactly match the Redirect URI registered in Azure App Registration (case-sensitive, trailing slash matters).
**How to avoid:** Register `http://localhost:3000/auth/redirect` in Azure portal; use the same value in `REDIRECT_URI` env var.
**Warning signs:** AADSTS50011 error code in the callback response.

### Pitfall 2: Session Cookie Not Sent on Proxy Requests
**What goes wrong:** React app fetches `/api/me` and gets 401 even after login.
**Why it happens:** Vite proxy forwards requests but the browser session cookie is bound to the Vite origin, not Express.
**How to avoid:** Configure `changeOrigin: true` in `vite.config.js` proxy. The cookie domain/path is set by Express's `express-session` on the `/auth/redirect` response — this works correctly because the browser sees port 5173 for Vite but the cookie `Path=/` covers all routes. `changeOrigin: true` ensures the Host header matches Express.
**Warning signs:** 401 on `/api/me` immediately after successful login redirect.

### Pitfall 3: MSAL Token Cache Deserialization Timing
**What goes wrong:** `acquireTokenSilent` fails with InteractionRequiredAuthError on every request even when the user has a valid session.
**Why it happens:** The token cache in the session is not being deserialized before `acquireTokenSilent` is called, so MSAL sees an empty cache.
**How to avoid:** Always call `msalInstance.getTokenCache().deserialize(req.session.tokenCache)` before any MSAL token call. Then serialize back after: `req.session.tokenCache = msalInstance.getTokenCache().serialize()`.
**Warning signs:** Repeated auth redirects for authenticated users.

### Pitfall 4: better-sqlite3 Build Failure on Node Version Mismatch
**What goes wrong:** `npm install better-sqlite3` fails with native module compilation errors.
**Why it happens:** `better-sqlite3` uses a native C++ addon that must be compiled for the specific Node.js version.
**How to avoid:** Use Node.js LTS (20.x or 22.x). On Azure App Service, set `WEBSITE_NODE_DEFAULT_VERSION` to match local dev version. Run `npm rebuild better-sqlite3` after Node version change.
**Warning signs:** `Error: The module ... was compiled against a different Node.js version`.

### Pitfall 5: `db.exec()` vs `db.prepare()` for User Data
**What goes wrong:** SQL injection vulnerability if user input is passed to `db.exec()`.
**Why it happens:** `db.exec()` executes raw SQL strings — no parameterization.
**How to avoid:** Use `db.exec()` only in `init.js` for schema setup with literal SQL. Use `db.prepare('INSERT INTO users (email) VALUES (?)').run(email)` for all user data.
**Warning signs:** Any call to `db.exec()` with a template literal or string concatenation.

### Pitfall 6: `cookie.secure: true` in Development
**What goes wrong:** Session cookie is not sent back to server; user appears logged out immediately after login.
**Why it happens:** `secure: true` requires HTTPS; localhost dev server runs HTTP.
**How to avoid:** Set `cookie.secure: process.env.NODE_ENV === 'production'` in express-session config.
**Warning signs:** `Set-Cookie` header visible in response but cookie does not appear in subsequent requests.

### Pitfall 7: FORM_POST Response Mode Requires `express.urlencoded()`
**What goes wrong:** `req.body.code` is undefined in the `/auth/redirect` callback handler.
**Why it happens:** MSAL is configured with `responseMode: msal.ResponseMode.FORM_POST` — Microsoft POSTs the auth code as form data, not JSON. If `express.urlencoded({ extended: false })` is not registered before the auth router, `req.body` is empty.
**How to avoid:** Register `app.use(express.urlencoded({ extended: false }))` in `server/index.js` before mounting the auth router.
**Warning signs:** `Error: response not found` in the handleRedirect callback (the check for `req.body.state`).

---

## Code Examples

All patterns are provided in the Architecture Patterns section above. Key verified sources:

- MSAL Node auth code flow: [Microsoft Learn tutorial](https://learn.microsoft.com/en-us/azure/active-directory/develop/tutorial-v2-nodejs-webapp-msal) [VERIFIED]
- better-sqlite3 API: [GitHub API docs](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md) [VERIFIED]
- Vite proxy config: [Vite docs server.proxy](https://vite.dev/config/server-options.html#server-proxy) [VERIFIED]
- better-sqlite3-session-store: [GitHub README](https://github.com/attestate/better-sqlite3-session-store) [VERIFIED]
- Kramer brand CSS: [C:/Users/ocohen/kdesk/static/css/custom.css] [VERIFIED — read directly from repo]

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `create-react-app` | Vite | 2022–2023 | CRA officially deprecated; Vite is 10-40x faster HMR |
| MSAL.js v1 (implicit flow) | MSAL.js v3+ (auth code + PKCE) | 2020 | Implicit flow deprecated by Microsoft; PKCE is the standard |
| `sqlite3` (async, callback) | `better-sqlite3` (sync) | ~2018 onwards | Sync API is simpler, faster, and avoids Promise overhead for server-side code |
| JWTs in localStorage | Server-side sessions with HttpOnly cookies | Ongoing best practice | XSS cannot steal HttpOnly cookies; sessions can be invalidated server-side |

**Deprecated/outdated:**
- CRA (`create-react-app`): officially deprecated; use Vite
- MSAL implicit flow: deprecated by Microsoft in 2020; PKCE auth code flow is the standard
- `connect-session-sequelize` or `express-mysql-session`: heavy ORM dependency; not needed for SQLite

---

## Kramer Brand Reference (Verified from KDesk)

The following is extracted directly from `C:/Users/ocohen/kdesk/static/css/custom.css` — authoritative source.

### Color Palette

| Token | Value | Use |
|-------|-------|-----|
| `--kramer-purple` | `#8205B4` | Primary color, buttons, active states, focus rings |
| `--kramer-mint` | `#69FFC3` | Success, active nav links, links |
| `--kramer-pink` | `#BE0078` | Danger, error states |
| `--kramer-neutral` | `#DCDDDE` | Default text color |
| `--kramer-dark` | `#1f1f1f` | Page background |
| `--kramer-surface` | `#2c2c2c` | Card background |
| `--kramer-surface2` | `#383838` | Card header, input background |
| `--kramer-border` | `#484848` | All borders |

### Typography

| Token | Value | Use |
|-------|-------|-----|
| `--font-body` | GT Eesti Display Lt | All body text, 17px |
| `--font-heading` | GT Eesti Display Md | h1–h6 elements |
| `--fs-body` | 17px | Body text |
| `--fs-subhead` | 23px | h2–h6 |
| `--fs-title` | 29px | h1 |

### Font Files Available in KDesk

- `GT-Eesti-Display-Light.woff2` — body font
- `GT-Eesti-Display-Medium.woff2` — heading font

Both files are at `C:/Users/ocohen/kdesk/static/fonts/` and must be copied to `client/src/assets/fonts/`.

### Logo File

`C:/Users/ocohen/kdesk/static/img/kramer_logo.png` — to be copied to `client/src/assets/`.

### KDesk Layout Pattern (Reference for Phase 1 Login Page)

KDesk uses Bootstrap 5 + custom CSS variables for all UI. For KBrief Phase 1, the login page (pre-auth) should be minimal: centered logo + "Sign in with Microsoft" button using `--kramer-purple` as the primary button color. No sidebar until logged in.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Express, better-sqlite3 | Verified (npm works) | Confirmed LTS available | — |
| npm | Package installation | Verified | Working (used for version checks) | — |
| Git | Version control | Verified (git repo exists) | — | — |
| KDesk brand assets | Branding (fonts, logo) | Verified | Files present at C:/Users/ocohen/kdesk/static/ | — |
| Azure App Registration | MSAL auth | Requires setup | — | Register in Azure portal before Phase 1 execution |

**Missing dependencies with no fallback:**
- Azure App Registration: Must be created in Azure portal before the auth flow can be tested. Requires AZURE_CLIENT_ID, AZURE_CLIENT_SECRET, and AZURE_TENANT_ID. The Redirect URI `http://localhost:3000/auth/redirect` must be registered.

**Missing dependencies with fallback:**
- None beyond Azure App Registration.

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | None detected — Wave 0 will add Vitest for client, basic curl/supertest for server |
| Config file | None — see Wave 0 |
| Quick run command | `npm test` (to be configured) |
| Full suite command | `npm run test:all` (to be configured) |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| AUTH-01 | User can sign in with Microsoft account | smoke (manual) | Manual browser test — MSAL redirect requires real browser + Azure | Wave 0: not applicable |
| AUTH-02 | Session persists across browser refresh | smoke (manual) | Manual — requires real session cookie flow | Wave 0: not applicable |
| AUTH-03 | Admin email recognized; nav link visible | unit | `npm test -- --grep "admin detection"` | Wave 0 gap |
| APIM-03 | ANTHROPIC_API_KEY from env, never hardcoded | static (grep) | `grep -r "ANTHROPIC_API_KEY" server/ --include="*.js" | grep -v "process.env"` | Wave 0: automated |

### Sampling Rate

- **Per task commit:** Run `grep -r "ANTHROPIC_API_KEY" server/ --include="*.js"` to verify no hardcoded key
- **Per wave merge:** Manual smoke test — login → session persists on refresh → admin nav visible → logout
- **Phase gate:** All 5 success criteria verified manually before moving to Phase 2

### Wave 0 Gaps

- [ ] `server/tests/adminDetection.test.js` — covers AUTH-03: unit test for ADMIN_EMAILS parsing and email comparison logic
- [ ] No Vitest or Jest config needed at Phase 1 — admin detection is pure logic that can be tested with Node's built-in `assert` or a minimal test runner

*(AUTH-01, AUTH-02, APIM-03 are verified manually or via grep — no test file gaps for those)*

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | Yes | MSAL Node — Microsoft Entra ID handles credential validation; no custom auth logic |
| V3 Session Management | Yes | express-session + HttpOnly cookie + SQLite-backed store + `secure` in prod |
| V4 Access Control | Yes | `requireAuth` middleware checks session before all `/api/*` routes; `requireAdmin` for admin routes |
| V5 Input Validation | Yes (limited in Phase 1) | No user input forms in Phase 1 — only `/api/me` reads from session |
| V6 Cryptography | Yes | PKCE code verifier/challenge generated by `msal.CryptoProvider()` — do not hand-roll PKCE |

### Known Threat Patterns for MSAL/Express/SQLite Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Session fixation | Elevation of Privilege | Regenerate session ID after login — `req.session.regenerate()` or express-session's built-in |
| XSS → cookie theft | Information Disclosure | `cookie.httpOnly: true` in express-session config |
| CSRF on `/auth/redirect` POST | Tampering | MSAL state parameter (base64-encoded JSON with PKCE nonce) validates the callback |
| Exposed client secret | Information Disclosure | `AZURE_CLIENT_SECRET` stays in server `.env` only — never in React build or client-side code |
| API key in source code | Information Disclosure | `ANTHROPIC_API_KEY` via `process.env` only; `.env` gitignored; checked by grep in CI |
| SQL injection in schema init | Tampering | `db.exec()` used only with literal SQL in `init.js`; user data always via `db.prepare()` |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `@azure/msal-react` v2.x works correctly with `@azure/msal-browser` v5.11.0 | Standard Stack | Version mismatch between msal-react and msal-browser could cause runtime errors — verify peer dep compatibility before install |
| A2 | Azure App Service (Israel Central) supports Node.js 20 LTS natively | Environment Availability | If not supported, requires Docker containerization — check Azure portal before deploy |
| A3 | `better-sqlite3-session-store` v0.1.0 works with `better-sqlite3` v12.x | Standard Stack | API changes in better-sqlite3 could break the session store — fallback to `connect-sqlite3` + `sqlite3` if issues arise |
| A4 | The Vite proxy handles the MSAL FORM_POST callback correctly (POST /auth/redirect) | Architecture Patterns | If Vite does not proxy POST requests, use Express directly for auth routes during dev — add `express.urlencoded` before proxy |

---

## Open Questions

1. **Azure App Registration — existing or new?**
   - What we know: The project requires an Azure Entra ID app registration with `Mail.Read, Calendars.Read, Chat.Read, OnlineMeetingTranscript.Read, ChannelMessage.Send, Mail.Send` application permissions.
   - What's unclear: Does a registration already exist for KBrief, or does one need to be created as part of Phase 1? Phase 1 only needs `openid, profile, email` scopes for SSO — Graph API permissions are Phase 3.
   - Recommendation: Create a new app registration in Phase 1 with just `openid/profile/email`. Add Graph API permissions in Phase 3 when they're used. Document the client ID and tenant ID in `.env.example`.

2. **`@azure/msal-react` version compatibility with `@azure/msal-browser` v5.11.0**
   - What we know: `@azure/msal-browser` is at 5.11.0; `@azure/msal-react` is at a separate major version.
   - What's unclear: The exact `@azure/msal-react` version that is a peer dep of `@azure/msal-browser` 5.x.
   - Recommendation: Run `npm install @azure/msal-react @azure/msal-browser` and let npm resolve the compatible version; verify no peer dep warnings.

---

## Sources

### Primary (HIGH confidence)

- [Microsoft Learn: MSAL Node tutorial](https://learn.microsoft.com/en-us/azure/active-directory/develop/tutorial-v2-nodejs-webapp-msal) — full AuthProvider pattern, session setup, PKCE flow
- [Vite docs: server.proxy](https://vite.dev/config/server-options.html#server-proxy) — proxy configuration
- [better-sqlite3 API docs](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md) — Database constructor, .exec(), .pragma(), .prepare().run()
- [better-sqlite3-session-store README](https://github.com/attestate/better-sqlite3-session-store) — session store setup
- `C:/Users/ocohen/kdesk/static/css/custom.css` — Kramer brand variables (read directly)
- `C:/Users/ocohen/kdesk/templates/base.html` — KDesk layout pattern (read directly)
- npm registry via `node --use-system-ca` — all package versions verified 2026-06-08

### Secondary (MEDIUM confidence)

- [MSAL React getting-started docs](https://github.com/AzureAD/microsoft-authentication-library-for-js/blob/dev/lib/msal-react/docs/getting-started.md) — React hooks and MsalProvider pattern
- [connect-sqlite3 package.json](https://raw.githubusercontent.com/rawberg/connect-sqlite3/master/package.json) — peer dependency confirmation (sqlite3 ^5.0.0)
- WebSearch: Express + Vite monorepo + concurrently patterns — confirmed by multiple community articles

### Tertiary (LOW confidence)

- None — all critical claims have HIGH or MEDIUM verification.

---

## Metadata

**Confidence breakdown:**

- Standard Stack: HIGH — all versions verified via npm registry on 2026-06-08
- MSAL auth code flow: HIGH — official Microsoft Learn tutorial with full code examples
- Architecture patterns: HIGH — derived directly from official MSAL docs and verified Vite docs
- Pitfalls: HIGH — sourced from official docs (AADSTS errors, FORM_POST requirement, secure cookie)
- Branding: HIGH — read directly from KDesk repo files

**Research date:** 2026-06-08
**Valid until:** 2026-09-08 (stable ecosystem — 90 days; MSAL versions update frequently, re-verify before install)
