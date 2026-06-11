'use strict';

const express = require('express');
const router  = express.Router();
const db      = require('../db');

// POST /api/messages — Bot Framework webhook
// Teams calls this when the bot is installed, a member is added, etc.
// We capture the conversation reference so sendTeamsDM can use it for proactive messaging.
router.post('/', express.json(), (req, res) => {
  res.sendStatus(200); // respond immediately

  const activity = req.body;
  if (!activity) return;

  const type           = activity.type;
  const serviceUrl     = activity.serviceUrl;
  const conversationId = activity.conversation?.id;
  const tenantId       = activity.channelData?.tenant?.id;
  const aadObjectId    = activity.from?.aadObjectId;

  console.log(`[bot] activity type=${type} from=${aadObjectId} conv=${conversationId}`);

  if (!serviceUrl || !conversationId || !aadObjectId) return;

  // Capture on install or when the bot is added to a conversation
  const botId    = process.env.AZURE_CLIENT_ID;
  const isInstall = type === 'installationUpdate' ||
    (type === 'conversationUpdate' &&
      (activity.membersAdded || []).some(m => m.id && m.id.includes(botId)));

  if (!isInstall) return;

  console.log(`[bot] storing conversation ref: aad=${aadObjectId} conv=${conversationId} url=${serviceUrl}`);
  try {
    db.prepare(
      `INSERT OR REPLACE INTO bot_conversations (aad_object_id, conversation_id, service_url, tenant_id, updated_at)
       VALUES (?, ?, ?, ?, datetime('now'))`
    ).run(aadObjectId, conversationId, serviceUrl, tenantId || null);
  } catch (err) {
    console.error('[bot] failed to store conversation ref:', err.message);
  }
});

module.exports = router;
