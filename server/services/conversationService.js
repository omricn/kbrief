'use strict';

const Anthropic = require('@anthropic-ai/sdk');
const db = require('../db');
const graph = require('./graphService');
const { getBotFrameworkToken } = require('./deliveryService');

// History sliding window: last 10 rows (5 user + 5 assistant exchanges)
const HISTORY_WINDOW = 10;

// Lookback window for ephemeral fresh M365 data fetched during conversation
const FRESH_DATA_LOOKBACK_DAYS = 1;

// Conversational replies are short — full briefs use 1500–7000
const CONV_MAX_TOKENS = 800;

// Single Anthropic client instance — created at module load, not per-request
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * Send a plain-text reply to a Teams bot conversation using the Bot Framework REST API directly.
 * Uses getBotFrameworkToken() (same as sendTeamsDM) — avoids adapter.continueConversation auth issues.
 */
async function sendBotReply(ref, text) {
  const serviceUrl = ref.serviceUrl.endsWith('/') ? ref.serviceUrl : ref.serviceUrl + '/';
  const conversationId = ref.conversation.id;
  const token = await getBotFrameworkToken();
  const res = await fetch(
    `${serviceUrl}v3/conversations/${encodeURIComponent(conversationId)}/activities`,
    {
      method:  'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'message', text }),
    }
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Bot Framework reply ${res.status}: ${body.substring(0, 200)}`);
  }
}

/**
 * Classify user intent and fetch relevant fresh M365 data if needed.
 * Data is fetched ephemerally — it is passed to Claude but NEVER stored in the DB.
 *
 * @param {string} userText - The user's message text
 * @param {string} entraOid - User's Entra Object ID for Graph API calls
 * @returns {Promise<string|null>} Formatted fresh data string, or null if not needed
 */
async function classifyAndFetch(userText, entraOid) {
  const text = userText.toLowerCase();
  const wantsEmails = /email|inbox|message|received|sent|unread/.test(text);
  const wantsCalendar = /meeting|calendar|schedule|appointment|invite/.test(text);
  const wantsChats = /teams|chat|dm/.test(text);

  if (!wantsEmails && !wantsCalendar && !wantsChats) return null;

  const fetches = [];
  if (wantsEmails)   fetches.push(['emails',   graph.getEmails(entraOid, FRESH_DATA_LOOKBACK_DAYS)]);
  if (wantsCalendar) fetches.push(['calendar', graph.getCalendarEvents(entraOid, FRESH_DATA_LOOKBACK_DAYS)]);
  if (wantsChats)    fetches.push(['chats',    graph.getTeamsChats(entraOid, FRESH_DATA_LOOKBACK_DAYS)]);

  const results = await Promise.allSettled(fetches.map(([, p]) => p));

  const parts = [];
  fetches.forEach(([label], i) => {
    const r = results[i];
    if (r.status === 'fulfilled' && r.value?.length > 0) {
      const items = r.value.slice(0, 10).map(item => {
        if (label === 'emails')   return `- "${item.subject}" from ${item.from} (${item.received || ''})`;
        if (label === 'calendar') return `- ${item.start || ''}: "${item.subject}"`;
        if (label === 'chats')    return `- [${item.sent || ''}] ${item.from}: ${item.body || ''}`;
        return JSON.stringify(item);
      });
      parts.push(`${label.toUpperCase()} (last ${FRESH_DATA_LOOKBACK_DAYS}d):\n${items.join('\n')}`);
    } else if (r.status === 'rejected') {
      console.warn(`[conv] fresh ${label} fetch failed:`, r.reason?.message);
    }
  });

  return parts.length > 0 ? parts.join('\n\n') : null;
}

/**
 * Build the system prompt for conversational replies.
 * Injects the user's brief text and any ephemerally-fetched fresh M365 data.
 *
 * @param {string} briefText - The Claude-generated brief delivered to the user today
 * @param {string|null} freshData - Ephemerally fetched M365 data (never stored in DB)
 * @returns {string} System prompt string
 */
function buildConversationalSystem(briefText, freshData) {
  return `You are KBrief, an AI assistant for KramerAV employees.
The user received this brief most recently. Use it as context for all answers.

--- BRIEF ---
${briefText}
--- END BRIEF ---
${freshData ? `\n--- FRESH M365 DATA (fetched now, more recent than the brief) ---\n${freshData}\n--- END FRESH DATA ---` : ''}

Guidelines:
- Respond conversationally and concisely — plain text only, no markdown formatting
- Reference the brief when directly relevant to the user's question
- If fresh data is provided, use it to answer questions about recent activity
- Do not regenerate or restate the full brief unless explicitly asked
- If the user asks about something not covered in the brief or fresh data, say so clearly
- Keep replies short — 2 to 5 sentences unless a longer answer is truly needed`;
}

/**
 * Handle an incoming user message activity from Teams.
 *
 * Flow:
 *   1. Extract and validate user text
 *   2. Look up user by AAD Object ID
 *   3. Load active conversation (closed_at IS NULL)
 *   4. Update conversation ref + last_active_at
 *   5. Load history sliding window (last HISTORY_WINDOW messages)
 *   6. Call Claude with brief context + history
 *   7. Persist user message and assistant reply
 *   8. Log token usage for cost tracking
 *   9. Deliver reply via adapter.continueConversation (proactive message)
 *
 * This function is called inside setImmediate in botMessages.js — NEVER rethrow
 * errors here as unhandled rejections would crash the process.
 *
 * @param {TurnContext} context - Bot Framework turn context
 * @param {BotFrameworkAdapter} botAdapter - Adapter passed from botMessages.js router
 * @param {ConversationReference} ref - Conversation reference for proactive reply
 * @param {string} aadObjectId - User's AAD Object ID (from activity.from.aadObjectId)
 */
async function handleUserMessage(context, botAdapter, ref, aadObjectId) {
  // Raw entry point log — before any condition, uses no helpers
  try {
    db.prepare('INSERT INTO bot_debug (activity_type, aad_object_id, user_text, step) VALUES (?,?,?,?)')
      .run('hum', String(aadObjectId || ''), String(context?.activity?.text || '').substring(0, 80), 'entered');
  } catch (e) { console.error('[hum-entered-fail]', e.message); }

  const userText = (context.activity.text || '').trim();
  if (!userText) {
    try { db.prepare('INSERT INTO bot_debug (activity_type, aad_object_id, user_text, step) VALUES (?,?,?,?)').run('hum', String(aadObjectId || ''), '', 'empty-text'); } catch (_) {}
    return;
  }

  const dbg = (step) => {
    try { db.prepare('INSERT INTO bot_debug (activity_type, aad_object_id, user_text, step) VALUES (?,?,?,?)').run('conv', aadObjectId, userText.substring(0, 80), step); } catch (_) {}
  };

  dbg('hum-start');

  try {
    // Step 2: Look up the user by their AAD Object ID
    const user = db.prepare('SELECT * FROM users WHERE entra_oid = ?').get(aadObjectId);
    if (!user) {
      dbg('hum-no-user');
      console.warn(`[conv] user not found for aadObjectId=${aadObjectId}`);
      return;
    }
    dbg(`hum-user-${user.id}`);

    // Step 3: Load the active conversation (most recent non-closed)
    const conv = db.prepare(
      'SELECT * FROM conversations WHERE user_id = ? AND closed_at IS NULL ORDER BY opened_at DESC LIMIT 1'
    ).get(user.id);
    if (!conv) {
      dbg('hum-no-conv');
      console.log(`[conv] no active conversation for user ${user.id} — sending fallback`);
      await sendBotReply(ref,
        "You don't have an active brief session yet. " +
        'Your reply window opens automatically after your next KBrief is delivered. ' +
        'You can also trigger one now from the KBrief portal.'
      );
      return;
    }
    dbg(`hum-conv-${conv.id}`);

    // Step 4: Update conversation ref (serviceUrl may rotate) and last_active_at
    db.prepare(
      'UPDATE conversations SET teams_conversation_ref = ?, last_active_at = ? WHERE id = ?'
    ).run(JSON.stringify(ref), new Date().toISOString(), conv.id);
    dbg('hum-step4-done');

    // Step 5: Load history sliding window — DESC gives newest first, reverse for Claude
    const history = db.prepare(
      'SELECT role, content FROM conversation_messages WHERE conversation_id = ? ORDER BY sent_at DESC LIMIT ?'
    ).all(conv.id, HISTORY_WINDOW).reverse();
    dbg('hum-step5-done');

    // Step 5b: Classify user intent and fetch fresh M365 data if relevant.
    // freshData is passed to Claude ephemerally — it is NEVER stored in conversation_messages.
    let freshData = null;
    try {
      freshData = await classifyAndFetch(context.activity.text, user.entra_oid);
    } catch (fetchErr) {
      console.warn('[conv] classifyAndFetch error (graceful degradation):', fetchErr.message);
    }
    dbg('hum-step5b-done');

    // Step 6: Build prompt and call Claude
    const system = buildConversationalSystem(conv.brief_text, freshData);
    const messages = [
      ...history.map(h => ({ role: h.role, content: h.content })),
      { role: 'user', content: userText },
    ];
    dbg('hum-step6-calling-claude');

    const response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: CONV_MAX_TOKENS,
      system,
      messages,
    });
    dbg('hum-step6-claude-done');

    const replyText = response.content[0]?.text || "I'm sorry, I couldn't process that.";

    // Step 7: Persist messages — only user text and Claude reply, NEVER raw M365 data
    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO conversation_messages (conversation_id, role, content, sent_at) VALUES (?, ?, ?, ?)'
    ).run(conv.id, 'user', userText, now);
    db.prepare(
      'INSERT INTO conversation_messages (conversation_id, role, content, sent_at) VALUES (?, ?, ?, ?)'
    ).run(conv.id, 'assistant', replyText, now);
    dbg('hum-step7-done');

    // Step 8: Log token usage for cost tracking (Phase 6 admin panel)
    const inputTokens  = response.usage?.input_tokens  || 0;
    const outputTokens = response.usage?.output_tokens || 0;
    db.prepare(
      'INSERT INTO token_usage (user_id, run_at, input_tokens, output_tokens) VALUES (?, CURRENT_TIMESTAMP, ?, ?)'
    ).run(user.id, inputTokens, outputTokens);

    // Step 9: Deliver reply via direct Bot Framework REST API (same auth as sendTeamsDM)
    dbg('hum-step9-sending-reply');
    await sendBotReply(ref, replyText);
    dbg('hum-step9-done');

  } catch (err) {
    console.error('[conv] handleUserMessage error:', err.message, err.stack?.split('\n')[1]);
    dbg(`hum-error:${err.message.substring(0, 60)}`);
    try {
      await sendBotReply(ref, `[debug] Bot error: ${err.message}`);
    } catch (replyErr) {
      console.error('[conv] error fallback also failed:', replyErr.message);
      dbg(`hum-reply-error:${replyErr.message.substring(0, 60)}`);
    }
  }
}

module.exports = { handleUserMessage };
