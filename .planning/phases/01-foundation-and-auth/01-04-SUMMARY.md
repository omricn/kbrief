---
phase: 01-foundation-and-auth
plan: "04"
subsystem: react-frontend
tags: [react, vite, msal-react, kramer-brand, gt-eesti, spa]
dependency_graph:
  requires:
    - msal-auth-routes
    - api-me-endpoint
  provides:
    - react-spa
    - kramer-brand-scaffold
    - login-ui
    - authenticated-dashboard
  affects: []
tech_stack:
  added:
    - react@19
    - react-dom@19
    - vite@8
  removed:
    - "@azure/msal-browser (removed — caused silent SSO redirect interference)"
    - "@azure/msal-react (removed — MsalProvider not needed for backend-session auth)"
  patterns:
    - Backend-session auth (no tokens in React; /api/me polls for auth state)
    - Vite production build pre-built and included in deploy ZIP
    - GT Eesti Display font (woff2) embedded as build assets
key_files:
  created:
    - client/src/main.jsx
    - client/src/App.jsx
    - client/src/components/Navbar.jsx
    - client/src/pages/Home.jsx
    - client/src/index.css
    - client/dist/ (pre-built)
  modified: []
decisions:
  - "MSAL browser / MsalProvider removed from React — all auth is backend-session; msal-browser's handleRedirectPromise() on init was intercepting navigations and triggering silent SSO re-authentication on every page load, causing the Sign In button to appear to do nothing"
  - "Auth state from /api/me fetch (not MSAL hooks) — App.jsx useEffect polls /api/me on mount; no tokens in React"
  - "No React Router — simple conditional render (loading/unauthenticated/authenticated); all non-API routes served as index.html by Express catch-all"
metrics:
  completed_date: "2026-06-09"
  tasks_completed: 3
  files_created: 6
  files_modified: 0
---

# Phase 1 Plan 04: React Frontend + Kramer Brand Scaffold Summary

React SPA with Vite, Kramer dark theme (GT Eesti font, #8205B4 purple, dark background), login page, authenticated dashboard with Navbar (Home / Admin link / user info / Sign out). Auth state driven entirely by `/api/me` — no MSAL browser in the React bundle.

## Tasks Completed

| Task | Name | Files |
|------|------|-------|
| T1 | Vite project init + Kramer CSS variables | client/src/index.css, client/ config |
| T2 | App.jsx + auth state from /api/me | client/src/App.jsx |
| T3 | Home login page + Navbar + main.jsx | client/src/main.jsx, client/src/pages/Home.jsx, client/src/components/Navbar.jsx |

## Files Created

| File | Purpose |
|------|---------|
| `client/src/main.jsx` | React entry: renders App inside StrictMode. No MsalProvider (removed). |
| `client/src/App.jsx` | Auth state machine: fetch /api/me → loading / unauthenticated (Home) / authenticated (Navbar + dashboard) |
| `client/src/pages/Home.jsx` | Pre-auth login page: Kramer logo, KBrief title, subtitle, `<a href="/auth/login">` button navigating to Express backend |
| `client/src/components/Navbar.jsx` | Post-auth nav: logo, Home link, conditional Admin link (isAdmin), user display name, Sign out link |
| `client/src/index.css` | Kramer CSS variables: --kramer-purple (#8205B4), --kramer-mint (#00B4AA), --kramer-pink (#E91E8C), --kramer-surface (dark), --kramer-bg, --kramer-neutral, --kramer-border; GT Eesti Display font-face declarations |

## Key Technical Decisions

### No MSAL Browser in React
The original plan included `@azure/msal-browser` + `MsalProvider` in `main.jsx`. This caused the Sign In button to appear to do nothing: `PublicClientApplication` calls `handleRedirectPromise()` on every page load, which detected the user's cached Microsoft SSO session and triggered a silent re-authentication redirect. The redirect completed sub-second (no visible Microsoft login UI) but the backend session wasn't being set, so the user ended up back on the login page.

Fix: removed `@azure/msal-browser` and `@azure/msal-react` entirely. All auth is handled by the Express backend (MSAL Node, confidential client). The React app learns auth state from `GET /api/me` — if the backend session exists, it returns user data; if not, 401. No tokens touch the browser.

### No React Router
The app has two states (unauthenticated → Home, authenticated → Dashboard). Simple conditional rendering in `App.jsx` is sufficient. All URL paths are served as `index.html` by Express's `/*splat` catch-all, so deep links still work.

### Sign In Button as Plain Anchor
`<a href="/auth/login">` causes a full page navigation to the Express route, which returns a 302 to Microsoft. This is correct. A React `onClick` handler was not needed and would have been more complex.

## Kramer Brand Variables

| Variable | Value | Usage |
|----------|-------|-------|
| --kramer-purple | #8205B4 | Primary button, brand accent |
| --kramer-mint | #00B4AA | Admin nav link |
| --kramer-pink | #E91E8C | Sign out link, destructive actions |
| --kramer-surface | #1A1A1A | Card / nav backgrounds |
| --kramer-bg | #0D0D0D | Page background |
| --kramer-neutral | #F5F5F5 | Body text |
| --kramer-border | #2E2E2E | Card borders |
| --font-heading | GT Eesti Display Medium | Headings, buttons |
| --font-body | GT Eesti Display Light | Body text, labels |

## Self-Check: PASSED

Verified live at https://kbrief.kramerav.com (2026-06-09):
- Login page renders with Kramer logo, dark background, GT Eesti font ✓
- Sign In button navigates to Microsoft login ✓
- After auth: "Good morning, Omri" displayed ✓
- Navbar shows Home / Admin (mint) / Omri Cohen / Sign out (pink) ✓
- Admin link visible for ocohen@kramerav.com, hidden for non-admins ✓
- Session persists across browser refresh ✓
