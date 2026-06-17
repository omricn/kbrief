'use strict';

const Anthropic = require('@anthropic-ai/sdk');
const db = require('../db');
const { adapter } = require('../routes/botMessages');

// History sliding window: last 10 rows (5 user + 5 assistant exchanges)
const HISTORY_WINDOW = 10;

// Conversational replies are short — full briefs use 1500–7000
const CONV_MAX_TOKENS = 800;

// Single Anthropic client instance — created at module load, not per-request
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * Build the system prompt for conversational replies.
 * Injects the user's brief text so Claude can reference it in answers.
 *
 * @param {string} briefText - The Claude-generated brief delivered to the user today
 * @returns {string} System prompt string
 */
function buildConversationalSystem(briefText) {
  return `You are KBrief, an AI assistant for KramerAV employees.
The user received this daily brief earlier today. Use it as context for all answers.

--- BRIEF ---
${briefText}
--- END BRIEF ---

Guidelines:
- Respond conversationally and concisely — plain text only, no markdown formatting
- Reference the brief when directly relevant to the user's question
- Do not regenerate or restate the full brief unless explicitly asked
- If the user asks about something not covered in the brief, say so clearly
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
 * @param {BotFrameworkAdapter} _adapter - Adapter (unused; module-level adapter used instead)
 * @param {ConversationReference} ref - Conversation reference for proactive reply
 * @param {string} aadObjectId - User's AAD Object ID (from activity.from.aadObjectId)
 */
async function handleUserMessage(context, _adapter, ref, aadObjectId) {
  const userText = (context.activity.text || '').trim();
  if (!userText) return;

  try {
    // Step 2: Look up the user by their AAD Object ID
    const user = db.prepare('SELECT * FROM users WHERE entra_oid = ?').get(aadObjectId);
    if (!user) {
      console.warn(`[conv] user not found for aadObjectId=${aadObjectId}`);
      return;
    }

    // Step 3: Load the active conversation (most recent non-closed)
    const conv = db.prepare(
      'SELECT * FROM conversations WHERE user_id = ? AND closed_at IS NULL ORDER BY opened_at DESC LIMIT 1'
    ).get(user.id);
    if (!conv) {
      console.log(`[conv] no active conversation for user ${user.id}`);
      return;
    }

    // Step 4: Update conversation ref (serviceUrl may rotate) and last_active_at
    db.prepare(
      'UPDATE conversations SET teams_conversation_ref = ?, last_active_at = ? WHERE id = ?'
    ).run(JSON.stringify(ref), new Date().toISOString(), conv.id);

    // Step 5: Load history sliding window — DESC gives newest first, reverse for Claude
    const history = db.prepare(
      'SELECT role, content FROM conversation_messages WHERE conversation_id = ? ORDER BY sent_at DESC LIMIT ?'
    ).all(conv.id, HISTORY_WINDOW).reverse();

    // Step 6: Build prompt and call Claude
    const system = buildConversationalSystem(conv.brief_text);
    const messages = [
      ...history.map(h => ({ role: h.role, content: h.content })),
      { role: 'user', content: userText },
    ];

    const response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: CONV_MAX_TOKENS,
      system,
      messages,
    });

    const replyText = response.content[0]?.text || "I'm sorry, I couldn't process that.";

    // Step 7: Persist messages — only user text and Claude reply, NEVER raw M365 data
    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO conversation_messages (conversation_id, role, content, sent_at) VALUES (?, ?, ?, ?)'
    ).run(conv.id, 'user', userText, now);
    db.prepare(
      'INSERT INTO conversation_messages (conversation_id, role, content, sent_at) VALUES (?, ?, ?, ?)'
    ).run(conv.id, 'assistant', replyText, now);

    // Step 8: Log token usage for cost tracking (Phase 6 admin panel)
    const inputTokens  = response.usage?.input_tokens  || 0;
    const outputTokens = response.usage?.output_tokens || 0;
    db.prepare(
      'INSERT INTO token_usage (user_id, run_at, input_tokens, output_tokens) VALUES (?, CURRENT_TIMESTAMP, ?, ?)'
    ).run(user.id, inputTokens, outputTokens);

    // Step 9: Deliver reply via proactive message (adapter already initialized at module load)
    await adapter.continueConversation(ref, async (ctx) => {
      await ctx.sendActivity(replyText);
    });

  } catch (err) {
    console.error('[conv] handleUserMessage error:', err.message);
    // Do not rethrow — this runs inside setImmediate where unhandled rejections crash the process
  }
}

module.exports = { handleUserMessage };
