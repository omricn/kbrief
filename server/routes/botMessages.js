'use strict';

const express = require('express');
const { BotFrameworkAdapter, TurnContext } = require('botbuilder');
const router = express.Router();
const db = require('../db');

// Single adapter instance — appId/appPassword validate Bot Framework JWT on every request
const adapter = new BotFrameworkAdapter({
  appId:       process.env.AZURE_CLIENT_ID,
  appPassword: process.env.AZURE_CLIENT_SECRET,
});

const { handleUserMessage } = require('../services/conversationService');

// Log auth/turn errors so they appear in Azure App Service log stream
adapter.onTurnError = async (context, error) => {
  console.error('[bot] onTurnError:', error.message, error.stack?.split('\n')[1]);
  try { await context.sendActivity('Sorry, the bot encountered an error. Please try again.'); } catch (_) {}
};

// POST /api/messages — Bot Framework messaging endpoint
// Teams POSTs an Activity JSON payload here for every user message and lifecycle event.
// express.json() is already applied globally in server/index.js — do NOT add it here.
router.post('/', (req, res) => {
  adapter.processActivity(req, res, async (context) => {
    const { type, from, conversation } = context.activity;
    const aadObjectId = from?.aadObjectId;
    const ref = TurnContext.getConversationReference(context.activity);

    // Debug: log every incoming activity to bot_debug table
    try {
      db.prepare(
        'INSERT INTO bot_debug (activity_type, aad_object_id, user_text, step) VALUES (?, ?, ?, ?)'
      ).run(type || 'unknown', aadObjectId || 'MISSING', (context.activity.text || '').substring(0, 100), 'received');
    } catch (_) {}

    if (type === 'message' && aadObjectId) {
      // Extract text NOW — botbuilder revokes the TurnContext Proxy after the turn ends,
      // so setImmediate callbacks cannot safely access context.activity.*
      const userText = (context.activity.text || '').trim();
      setImmediate(() => handleUserMessage(userText, adapter, ref, aadObjectId).catch(console.error));
      return;
    }

    // installationUpdate / conversationUpdate — capture conversation reference
    const botId = process.env.AZURE_CLIENT_ID;
    const isInstall = type === 'installationUpdate' ||
      (type === 'conversationUpdate' &&
        (context.activity.membersAdded || []).some(m => m.id?.includes(botId)));

    if (isInstall && aadObjectId && conversation?.id) {
      console.log(`[bot] storing conversation ref: aad=${aadObjectId} conv=${conversation.id} url=${ref.serviceUrl}`);
      try {
        db.prepare(
          `INSERT OR REPLACE INTO bot_conversations (aad_object_id, conversation_id, service_url, tenant_id, updated_at)
           VALUES (?, ?, ?, ?, datetime('now'))`
        ).run(aadObjectId, conversation.id, ref.serviceUrl, context.activity.channelData?.tenant?.id || null);
      } catch (err) {
        console.error('[bot] failed to store conversation ref:', err.message);
      }
    }
  });
});

module.exports = { router, adapter };
