import React from 'react';
import ReactDOM from 'react-dom/client';
import { PublicClientApplication } from '@azure/msal-browser';
import { MsalProvider } from '@azure/msal-react';
import App from './App';
import './index.css';

/**
 * MsalProvider wraps the app for context, but React does NOT acquire tokens.
 * All auth is backend-session-based. The browser-side instance is needed by
 * the MsalProvider API only. (D-09)
 *
 * VITE_AZURE_CLIENT_ID and VITE_AZURE_TENANT_ID are PUBLIC values — safe to
 * embed in the client bundle. The client secret stays in server .env only.
 */
const msalInstance = new PublicClientApplication({
  auth: {
    clientId:    import.meta.env.VITE_AZURE_CLIENT_ID,
    authority:   `https://login.microsoftonline.com/${import.meta.env.VITE_AZURE_TENANT_ID}`,
    redirectUri: window.location.origin,
  },
  cache: {
    cacheLocation: 'sessionStorage',
    storeAuthStateInCookie: false,
  },
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <MsalProvider instance={msalInstance}>
      <App />
    </MsalProvider>
  </React.StrictMode>
);
