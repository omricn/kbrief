'use strict';

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const msalConfig = {
  auth: {
    clientId:     process.env.AZURE_CLIENT_ID,
    authority:    `https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID}`,
    clientSecret: process.env.AZURE_CLIENT_SECRET,
  },
  system: {
    loggerOptions: {
      loggerCallback(loglevel, message, containsPii) {
        if (!containsPii) console.log('[MSAL]', message);
      },
      piiLoggingEnabled: false,
      logLevel: 3, // Info
    },
  },
};

// Redirect URI must exactly match what is registered in Azure App Registration
const REDIRECT_URI = process.env.REDIRECT_URI || 'http://localhost:3000/auth/redirect';
const POST_LOGOUT_REDIRECT_URI = process.env.POST_LOGOUT_REDIRECT_URI || 'http://localhost:3000';

module.exports = { msalConfig, REDIRECT_URI, POST_LOGOUT_REDIRECT_URI };
