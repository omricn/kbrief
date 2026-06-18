# Phase 7: Conversational Teams Bot — Research

**Researched:** 2026-06-17
**Domain:** Bot Framework SDK (botbuilder), Claude multi-turn chat, SQLite conversation storage
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01** Store full generated brief text per conversation in SQLite (brief is Claude output, not raw M365 data — permitted by CLAUDE.md constraint).
- **D-02** Conversation lifecycle: opened when brief is sent, closed when next brief is sent. One active conversation per user.
- **D-03** Bot CAN fetch fresh M365 data mid-conversation via existing `graphService` functions using the user's `entra_oid` with client credentials flow.
- **D-04** Conversational Claude prompt is DISTINCT from `buildPrompt`. Chat-style: establishes KBrief identity, injects brief as static context, injects conversation history, injects fresh M365 data when relevant. Does NOT generate a formatted markdown brief.
- **D-05** Map incoming Teams messages to KBrief users via `activity.from.aadObjectId` → `users.entra_oid`. No "user not found" error path needed — the DM only exists because KBrief created it.
- **D-06** Add `POST /api/messages` Express route. Register this URL in Azure Bot Service as the messaging endpoint.
- **D-07** Two new SQLite tables: `conversations` and `conversation_messages` (schema specified in CONTEXT.md).

### Claude's Discretion

- Message history window size (how many prior turns to include in each API call)
- Whether to classify user intent before deciding to fetch fresh M365 data
- Error handling for failed Graph API calls mid-conversation (graceful degradation)
- Token budget for conversational replies (separate from brief generation maxTokens)

### Deferred Ideas (OUT OF SCOPE)

- Rich Teams Adaptive Cards for bot replies
- Proactive follow-up messages from bot (bot-initiated)
- Multi-user group chat support
- Feedback buttons on conversational replies
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CONV-01 | User sends a message to the KBrief bot in Teams and receives a coherent, context-aware reply | `adapter.processActivity` + `context.sendActivity` pattern; 15-second timeout handling via async pattern |
| CONV-02 | Bot references content from the user's most recent brief in its replies | `conversations.brief_text` stored on brief send; injected into conversational Claude prompt |
| CONV-03 | Bot can answer questions requiring fresh M365 data | Intent classification → selective `graphService` calls; graceful degradation on failure |
| CONV-04 | Sending a new brief automatically closes the old conversation and opens a new one | `sendTeamsDM` extended to upsert `conversations` row (set `closed_at`, create new row) |
| CONV-05 | Multi-turn conversation: bot remembers what was said earlier in the same session | `conversation_messages` table; sliding window of last N turns injected into each Claude call |
</phase_requirements>

---

## Summary

KBrief's existing Teams delivery already uses the Bot Framework's raw REST API (not the `botbuilder` SDK) to send outbound messages, and the current `POST /api/messages` route handles only install-time activity callbacks. Phase 7 adds full inbound message handling: upgrading the `POST /api/messages` handler to process user reply activities, storing conversation state in two new SQLite tables, and calling Claude with the user's brief plus conversation history as context.

The critical architectural insight is that `botbuilder` SDK is **not currently installed** — the project uses raw HTTP calls to the Bot Framework REST API. For Phase 7, the planner has two options: (1) install `botbuilder` and use `BotFrameworkAdapter.processActivity()` which handles JWT authentication and TurnContext management, or (2) continue the raw HTTP pattern by manually validating the Bot Framework JWT and replying via the REST API. Option 1 is strongly recommended because `processActivity` validates the Bot Framework JWT automatically, and the adapter's `continueConversation` method handles proactive replies (needed for the 15-second timeout pattern).

The 15-second Teams bot response deadline is the most significant technical constraint for this phase. Claude API calls can take 5–20 seconds. The required pattern is: respond to the HTTP POST immediately with 200, then call Claude asynchronously and send the reply via `adapter.continueConversation(reference, ...)` using the stored `ConversationReference`.

**Primary recommendation:** Install `botbuilder@4.23.3`. Replace the raw HTTP logic in `botMessages.js` with `adapter.processActivity()` for incoming message handling. Use `adapter.continueConversation()` for async reply delivery. `AZURE_CLIENT_ID` / `AZURE_CLIENT_SECRET` serve as `appId` / `appPassword` — no new Azure credentials needed.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Incoming message receipt & JWT validation | API/Backend (`POST /api/messages`) | — | Bot Framework POSTs directly to this endpoint; no frontend involved |
| User identity lookup (aadObjectId → user row) | API/Backend (SQLite) | — | `activity.from.aadObjectId` maps to `users.entra_oid` |
| Conversation state storage | Database/Storage (SQLite) | — | `conversations` + `conversation_messages` tables |
| Brief text retrieval as context anchor | Database/Storage (SQLite) | — | `conversations.brief_text` stored at send time |
| Conversational Claude call | API/Backend (briefingService pattern) | — | Same Anthropic SDK, new prompt builder function |
| Fresh M365 data fetch | API/Backend (graphService) | — | Same client-credentials pattern as briefing engine |
| Reply delivery (async, after 200 response) | API/Backend (Bot Framework REST) | — | `adapter.continueConversation` or raw REST POST |
| Conversation lifecycle management | API/Backend (deliveryService extension) | — | `sendTeamsDM` extended to open/close conversations |

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `botbuilder` | 4.23.3 | BotFrameworkAdapter for incoming message processing and JWT validation | Official MS SDK; handles all Bot Framework auth automatically; provides `processActivity` and `continueConversation` |
| `@anthropic-ai/sdk` | 0.39.0 (already installed) | Claude conversational API calls | Already in use for brief generation |
| `better-sqlite3` | 12.10.0 (already installed) | Conversation and message storage | Already in use for all other persistence |

[VERIFIED: jsDocs.io/package/botbuilder] botbuilder 4.23.3 is the current stable release.
[VERIFIED: package.json in codebase] `@anthropic-ai/sdk` 0.39.0 and `better-sqlite3` 12.10.0 are already installed.

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| None new required | — | — | All other dependencies already present |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `botbuilder` adapter | Raw HTTP JWT validation | Raw approach requires manual JWT validation against Bot Framework OpenID endpoint — complex, error-prone. The SDK handles this correctly in one line. |
| Sliding window history | Full history per turn | Full history grows unbounded and wastes tokens. Sliding window (last 10 turns) is sufficient for conversational context. |

**Installation:**
```bash
cd server && npm install botbuilder
```

**Version verification:** [VERIFIED: jsDocs.io/package/botbuilder] botbuilder 4.23.3, published 9 months ago. [ASSUMED: exact date; the version number is verified].

---

## Architecture Patterns

### System Architecture Diagram

```
Teams User Reply
       |
       v
POST /api/messages   (Bot Framework sends Activity JSON + JWT header)
       |
  BotFrameworkAdapter.processActivity(req, res, handler)
       |
  [JWT validated by SDK]
       |
  res.sendStatus(200)  <-- IMMEDIATE (within ~50ms)
       |
  [async, detached]
       |
  +-----------+
  | 1. Look up user by activity.from.aadObjectId -> users.entra_oid
  | 2. Load active conversation row + brief_text
  | 3. Load last N conversation_messages
  | 4. (Optional) Classify intent -> fetch fresh M365 data via graphService
  | 5. Build conversational prompt (brief + history + fresh data)
  | 6. Call Anthropic SDK -> get reply text
  | 7. Persist user message + assistant reply to conversation_messages
  | 8. Update conversations.last_active_at
  +-----------+
       |
  adapter.continueConversation(storedRef, async ctx => {
    await ctx.sendActivity(replyText);
  })
       |
  Bot Framework REST API
       |
       v
  Teams DM thread (reply appears in same thread as brief)
```

**When a brief is sent (`sendTeamsDM` in deliveryService.js):**
```
sendTeamsDM(entraOid, briefText)
  |
  +-- (existing) POST to Bot Framework REST API
  |
  +-- (new) Upsert conversations table:
        - close any existing open conversation (set closed_at)
        - insert new row with brief_text + teams_conversation_ref (JSON)
```

### Recommended Project Structure

```
server/
├── routes/
│   └── botMessages.js          # REPLACE: add processActivity + async handler
├── services/
│   ├── deliveryService.js      # EXTEND: sendTeamsDM opens/closes conversations
│   ├── conversationService.js  # NEW: conversation handler, Claude chat, M365 intent
│   └── graphService.js         # UNCHANGED: reuse existing fetch functions
├── db/
│   └── init.js                 # EXTEND: add conversations + conversation_messages tables
└── index.js                    # EXTEND: mount botMessages router (already done)
```

### Pattern 1: BotFrameworkAdapter Setup and processActivity

**What:** Create a single adapter instance with `appId`/`appPassword`, then use it in the Express route.
**When to use:** In `botMessages.js` for all incoming Bot Framework activity processing.

```javascript
// Source: https://www.jsdocs.io/package/botbuilder (verified 2026-06-17)
const { BotFrameworkAdapter } = require('botbuilder');

const adapter = new BotFrameworkAdapter({
  appId: process.env.AZURE_CLIENT_ID,       // same as existing env var
  appPassword: process.env.AZURE_CLIENT_SECRET, // same as existing env var
});

// In Express route:
router.post('/', (req, res) => {
  adapter.processActivity(req, res, async (context) => {
    if (context.activity.type === 'message') {
      // Respond immediately — res.sendStatus(200) is called by the adapter
      // Do NOT await long operations here; they must be detached
      setImmediate(() => handleIncomingMessage(context, adapter).catch(console.error));
    }
    // installationUpdate / conversationUpdate still captured here as before
  });
});
```

**Key insight:** `adapter.processActivity()` calls `res.sendStatus(200)` internally after the handler returns. For the 15-second deadline, the handler must return quickly. Long operations (Claude API calls) must be started with `setImmediate()` or `Promise.resolve().then(...)` so they run after the handler returns but before the process exits.

[CITED: learn.microsoft.com/en-us/azure/bot-service/bot-builder-howto-long-operations-guidance] — recommended pattern for long operations is to respond within 15 seconds then send final answer via proactive message.

### Pattern 2: ConversationReference Capture and Storage

**What:** Extract the full ConversationReference from the incoming activity and store it as JSON. Used later for both proactive brief sending and async conversational replies.

```javascript
// Source: https://learn.microsoft.com/en-us/javascript/api/botbuilder-core/turncontext
const { TurnContext } = require('botbuilder');

// On first install or on incoming message:
const ref = TurnContext.getConversationReference(context.activity);
// ref structure (verified from official schema docs):
// {
//   activityId: string | undefined,
//   bot: { id, name },           // ChannelAccount
//   channelId: "msteams",
//   conversation: { id, isGroup, conversationType, tenantId, ... }, // ConversationAccount
//   locale: string | undefined,
//   serviceUrl: string,           // IMPORTANT: use this, not hardcoded
//   user: { id, name, aadObjectId } // ChannelAccount for the human user
// }

// Store in conversations table:
db.prepare(`UPDATE conversations SET teams_conversation_ref = ? WHERE id = ?`)
  .run(JSON.stringify(ref), conversationId);
```

[CITED: learn.microsoft.com/en-us/javascript/api/botframework-schema/conversationreference]

### Pattern 3: Async Reply via continueConversation

**What:** After completing the Claude call asynchronously, send the reply using the stored ConversationReference.
**When to use:** In `handleIncomingMessage` after the Claude API call completes.

```javascript
// Source: https://www.jsdocs.io/package/botbuilder (verified 2026-06-17)
async function sendAsyncReply(adapter, storedRefJson, replyText) {
  const ref = JSON.parse(storedRefJson);
  await adapter.continueConversation(ref, async (context) => {
    await context.sendActivity(replyText);
  });
}
```

**Note on appId requirement:** `continueConversation` requires the adapter to have been initialized with `appId`. Without it, the call will fail silently or throw. `AZURE_CLIENT_ID` is already available. [VERIFIED: jsDocs.io/package/botbuilder]

### Pattern 4: User Identity Lookup

**What:** Map `activity.from.aadObjectId` to a KBrief user row.

```javascript
// Source: CONTEXT.md D-05 + verified reliable per MS docs
const aadObjectId = context.activity.from.aadObjectId;
const user = db.prepare('SELECT * FROM users WHERE entra_oid = ?').get(aadObjectId);
// D-05 guarantees user exists: the Teams DM only exists because KBrief created it
```

`activity.from.aadObjectId` is the Microsoft Entra Object ID for Teams-authenticated users. It is reliably populated for all message activities from real Teams users. [CITED: learn.microsoft.com/en-us/microsoftteams/platform/resources/team-chat-member-api-changes — Microsoft confirms aadObjectId is guaranteed for authenticated Teams users]

### Pattern 5: Conversational Claude Prompt Structure

**What:** Multi-turn prompt format that uses brief as static context, history as conversation turns.
**When to use:** In `conversationService.js` for every incoming user message.

```javascript
// Source: Anthropic SDK pattern (already used in briefingService.js); chat format per SDK docs
const Anthropic = require('@anthropic-ai/sdk');
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

function buildConversationalMessages(briefText, history, userMessage, freshData) {
  // System prompt establishes identity + brief context
  const system = `You are KBrief, an AI assistant for KramerAV employees.
The user has received the following daily brief. Use it as context for all answers.

--- BRIEF ---
${briefText}
--- END BRIEF ---
${freshData ? `\n--- FRESH M365 DATA ---\n${freshData}\n--- END FRESH DATA ---` : ''}

Respond conversationally and concisely. Do not regenerate the full brief.
If asked about something not in the brief, say so and answer from the fresh data if available.`;

  // Conversation history (sliding window)
  const messages = history.map(row => ({
    role: row.role,      // 'user' or 'assistant'
    content: row.content,
  }));
  // Current user message
  messages.push({ role: 'user', content: userMessage });

  return { system, messages };
}

// Call pattern:
const response = await client.messages.create({
  model: 'claude-sonnet-4-6',
  max_tokens: 800,  // conversational replies need far fewer tokens than briefs
  system: builtSystem,
  messages: builtMessages,
});
const replyText = response.content[0]?.text || '';
```

[VERIFIED: existing briefingService.js uses `@anthropic-ai/sdk` in identical call pattern — `client.messages.create` with `model`, `max_tokens`, `messages`]

### Pattern 6: ConversationReference in deliveryService.js

**What:** When `sendTeamsDM` runs, it must (a) close any existing open conversation, (b) open a new one, and (c) capture the ConversationReference from the Bot Framework POST response or from a subsequent incoming activity.

**The wrinkle:** The proactive brief send via Bot Framework REST API (`/v3/conversations/{id}/activities`) returns an `activityId` in the response body, but NOT a full ConversationReference. The ConversationReference is most reliably captured from the next incoming activity (e.g., when the user replies). The existing `bot_conversations` table already stores `conversation_id` + `service_url` — from these, a `ConversationReference` can be reconstructed programmatically:

```javascript
// Reconstruct ConversationReference from stored bot_conversations row
function buildConversationRef(botConvRow, botId) {
  return {
    channelId: 'msteams',
    serviceUrl: botConvRow.service_url,
    conversation: {
      id: botConvRow.conversation_id,
      tenantId: botConvRow.tenant_id,
    },
    bot: { id: botId },
    user: { aadObjectId: botConvRow.aad_object_id },
  };
}
```

Alternatively, capture the full reference from the FIRST incoming reply after the brief is sent, and update the `conversations` row at that point.

[ASSUMED: The reconstructed ConversationReference approach is valid for `continueConversation`. The existing `bot_conversations` table has all required fields. Needs confirmation that `adapter.continueConversation` accepts a partially-specified reference.]

### Anti-Patterns to Avoid

- **Awaiting Claude inside processActivity handler:** Handler has 15-second deadline before HTTP 504. Always detach async Claude calls.
- **Storing raw M365 data in conversations table:** Violates CLAUDE.md "no M365 data stored" constraint. Only store generated Claude output (brief text, assistant replies).
- **Re-using `buildPrompt` from briefingService.js for conversational replies:** Wrong format; `buildPrompt` generates structured markdown briefs. Use a separate chat-mode prompt builder.
- **Hardcoding serviceUrl:** Always use the `serviceUrl` from the stored `ConversationReference`, not a hardcoded `smba.trafficmanager.net` URL.
- **Creating multiple adapter instances:** One adapter instance at module load time; never create per-request.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| JWT validation of Bot Framework requests | Custom JWT parsing | `BotFrameworkAdapter.processActivity()` | Bot Framework uses rotating OpenID keys; the SDK fetches and caches these automatically |
| ConversationReference extraction | Manual JSON field copying | `TurnContext.getConversationReference(activity)` | SDK method guarantees correct field mapping across Bot Framework versions |
| Proactive message auth | Manual Bot Framework token fetch (as in existing deliveryService.js) | `adapter.continueConversation(ref, ...)` | Handles token refresh automatically |

**Key insight:** The existing `deliveryService.js` code manually fetches a `getBotFrameworkToken()` for proactive sends. This works for outbound-only delivery, but for the conversational bot (which needs inbound validation), the `BotFrameworkAdapter` should handle both directions via a single instance.

---

## Critical Finding: botbuilder Not Currently Installed

[VERIFIED: searched server/node_modules and root node_modules — botbuilder package absent]
[VERIFIED: package.json — botbuilder not listed in dependencies]

The current `POST /api/messages` handler in `botMessages.js` is a raw Express route with no SDK involvement. It does NOT validate the Bot Framework JWT. For Phase 7 this must change because:

1. Incoming message activities from real users require JWT validation
2. The `adapter.continueConversation` pattern for async replies requires a properly initialized adapter

**Action required in Wave 0:** `cd server && npm install botbuilder`

The existing `botMessages.js` logic (capturing `installationUpdate` activities) must be preserved and merged into the new adapter-based handler.

---

## Common Pitfalls

### Pitfall 1: 15-Second HTTP Timeout

**What goes wrong:** Claude API call takes 8–15 seconds; Teams shows the bot as unresponsive and the activity gets retried.
**Why it happens:** Bot Framework requires a 200 response within 15 seconds. `processActivity` calls the handler synchronously before sending the 200.
**How to avoid:** Call `setImmediate(() => handleMessage(...).catch(console.error))` inside the handler to detach the async work. The handler returns immediately; the adapter sends 200; Claude call runs in background.
**Warning signs:** Teams shows "Bot is not responding" or user sees repeated delivery of the same bot reply.

[CITED: learn.microsoft.com/en-us/azure/bot-service/bot-builder-howto-long-operations-guidance]

### Pitfall 2: ConversationReference Missing Required Fields

**What goes wrong:** `adapter.continueConversation` throws or silently fails because the stored ConversationReference is missing `bot.id` or `serviceUrl`.
**Why it happens:** Manual construction of ConversationReference omits required fields.
**How to avoid:** Always capture via `TurnContext.getConversationReference(context.activity)` on the FIRST incoming user reply. Update the `conversations` row at that point. Fall back to reconstructed reference from `bot_conversations` table only if needed.
**Warning signs:** "continueConversation: invalid reference" errors in logs; user never receives async reply.

### Pitfall 3: Duplicate Brief Storage on Retry

**What goes wrong:** If `sendTeamsDM` is called twice for the same user (e.g., retry after failure), two open `conversations` rows exist; the handler finds the wrong one.
**Why it happens:** `INSERT` without closing the previous row.
**How to avoid:** Always close (set `closed_at`) any existing open conversation in a SQLite transaction before opening the new one.
**Warning signs:** User replies answered with wrong brief context (from an older brief).

### Pitfall 4: M365 Data in conversation_messages

**What goes wrong:** Storing raw email/calendar content in `conversation_messages.content` for an "assistant" turn violates the "no M365 data stored" constraint.
**Why it happens:** Including fetched M365 data verbatim in the assistant message before persisting.
**How to avoid:** Only persist the Claude-generated reply in `conversation_messages`. Fresh M365 data is fetched per turn and passed to Claude but never stored.

### Pitfall 5: Express 5 Compatibility with botbuilder

**What goes wrong:** `botbuilder`'s `processActivity` was designed for Express 4 / restify. Express 5 has breaking changes in error handling and route patterns.
**Why it happens:** KBrief already uses Express 5 (`"express": "^5.2.1"`). The SDK passes `req` and `res` to internal methods.
**How to avoid:** The SDK uses standard `req.body`, `req.headers`, and `res.status(200).end()` — these APIs are identical in Express 4 and 5. No compatibility issues expected. [ASSUMED: based on API surface review; not explicitly tested against Express 5 in this research. Flag for verification in Wave 0.]

### Pitfall 6: Missing appId in adapter

**What goes wrong:** `adapter.continueConversation` silently fails or throws "No appId provided".
**Why it happens:** Adapter initialized without `appId`.
**How to avoid:** Always pass both `appId: process.env.AZURE_CLIENT_ID` and `appPassword: process.env.AZURE_CLIENT_SECRET` to the `BotFrameworkAdapter` constructor.

---

## Code Examples

### Full botMessages.js Replacement Pattern

```javascript
// Source: Official BotFrameworkAdapter pattern (jsDocs.io/package/botbuilder + MS Learn)
'use strict';

const express = require('express');
const { BotFrameworkAdapter, TurnContext } = require('botbuilder');
const router = express.Router();
const db = require('../db');

// Single adapter instance — appId/appPassword validate incoming JWT
const adapter = new BotFrameworkAdapter({
  appId:     process.env.AZURE_CLIENT_ID,
  appPassword: process.env.AZURE_CLIENT_SECRET,
});

router.post('/', (req, res) => {
  adapter.processActivity(req, res, async (context) => {
    const { type, from, conversation } = context.activity;
    const aadObjectId = from?.aadObjectId;

    // Capture ConversationReference for all activity types
    const ref = TurnContext.getConversationReference(context.activity);

    if (type === 'message' && aadObjectId) {
      // Detach async work — MUST return before Claude call completes
      setImmediate(() => handleUserMessage(context, adapter, ref, aadObjectId).catch(console.error));
      return; // adapter sends 200 after handler returns
    }

    // installationUpdate / conversationUpdate — store conversation ref (existing logic)
    const botId = process.env.AZURE_CLIENT_ID;
    const isInstall = type === 'installationUpdate' ||
      (type === 'conversationUpdate' &&
        (context.activity.membersAdded || []).some(m => m.id?.includes(botId)));

    if (isInstall && aadObjectId) {
      db.prepare(`INSERT OR REPLACE INTO bot_conversations
        (aad_object_id, conversation_id, service_url, tenant_id, updated_at)
        VALUES (?, ?, ?, ?, datetime('now'))`)
        .run(aadObjectId, conversation?.id, ref.serviceUrl, context.activity.channelData?.tenant?.id || null);
    }
  });
});

module.exports = { router, adapter }; // export adapter for use in conversationService
```

### conversationService.js Skeleton

```javascript
// Source: pattern derived from briefingService.js + botbuilder docs
'use strict';

const Anthropic = require('@anthropic-ai/sdk');
const db = require('../db');

const HISTORY_WINDOW = 10; // last 10 turns (5 user + 5 assistant exchanges)
const CONV_MAX_TOKENS = 800; // conversational replies are short

async function handleUserMessage(context, adapter, ref, aadObjectId) {
  const userText = (context.activity.text || '').trim();
  if (!userText) return;

  // 1. Look up user (D-05: guaranteed to exist)
  const user = db.prepare('SELECT * FROM users WHERE entra_oid = ?').get(aadObjectId);

  // 2. Load or create active conversation
  let conv = db.prepare(
    'SELECT * FROM conversations WHERE user_id = ? AND closed_at IS NULL ORDER BY opened_at DESC LIMIT 1'
  ).get(user.id);
  if (!conv) return; // no active conversation means no brief was sent yet; ignore

  // 3. Update conversation_ref in case it changed (e.g. serviceUrl rotation)
  db.prepare('UPDATE conversations SET teams_conversation_ref = ?, last_active_at = datetime("now") WHERE id = ?')
    .run(JSON.stringify(ref), conv.id);

  // 4. Load message history (sliding window)
  const history = db.prepare(
    'SELECT role, content FROM conversation_messages WHERE conversation_id = ? ORDER BY sent_at DESC LIMIT ?'
  ).all(conv.id, HISTORY_WINDOW).reverse(); // reverse: oldest first

  // 5. (Optional) Fetch fresh M365 data if user question requires it — Claude's discretion
  // const freshData = await classifyAndFetch(userText, user.entra_oid);

  // 6. Build and call Claude
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const system = buildConversationalSystem(conv.brief_text, null /* freshData */);
  const messages = [...history.map(h => ({ role: h.role, content: h.content })),
                    { role: 'user', content: userText }];
  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: CONV_MAX_TOKENS,
    system,
    messages,
  });
  const replyText = response.content[0]?.text || "I'm sorry, I couldn't process that.";

  // 7. Persist messages (only Claude-generated content; no raw M365 data)
  const now = new Date().toISOString();
  db.prepare('INSERT INTO conversation_messages (conversation_id, role, content, sent_at) VALUES (?, ?, ?, ?)')
    .run(conv.id, 'user', userText, now);
  db.prepare('INSERT INTO conversation_messages (conversation_id, role, content, sent_at) VALUES (?, ?, ?, ?)')
    .run(conv.id, 'assistant', replyText, now);

  // 8. Send reply via continueConversation (async, after 200 already sent)
  await adapter.continueConversation(ref, async (ctx) => {
    await ctx.sendActivity(replyText);
  });
}

function buildConversationalSystem(briefText, freshData) {
  return `You are KBrief, an AI assistant for KramerAV employees.
The user received this daily brief earlier:

--- BRIEF ---
${briefText}
--- END BRIEF ---
${freshData ? `\n--- FRESH DATA ---\n${freshData}\n--- END FRESH DATA ---` : ''}

Respond conversationally and concisely. Reference the brief when relevant.
Do not regenerate the full brief. Plain text only — no markdown formatting needed.`;
}

module.exports = { handleUserMessage };
```

### deliveryService.js: Opening a Conversation on Brief Send

```javascript
// Extend sendTeamsDM to manage conversations table
// Source: CONTEXT.md D-02 lifecycle specification + existing deliveryService pattern

async function sendTeamsDM(entraOid, briefText) {
  // ... existing send logic ...

  // After successful send: close old conversation, open new one
  const user = db.prepare('SELECT id FROM users WHERE entra_oid = ?').get(entraOid);
  if (user) {
    // Transaction: close existing + open new (atomic)
    const now = new Date().toISOString();
    const convId = context.activity?.conversation?.id || botRef.conversation_id;
    db.transaction(() => {
      db.prepare('UPDATE conversations SET closed_at = ? WHERE user_id = ? AND closed_at IS NULL')
        .run(now, user.id);
      db.prepare(`INSERT INTO conversations
        (user_id, teams_conversation_id, teams_conversation_ref, brief_text, opened_at, last_active_at)
        VALUES (?, ?, ?, ?, ?, ?)`)
        .run(user.id, convId, JSON.stringify(buildInitialRef(botRef)), briefText, now, now);
    })();
  }
}
```

---

## Runtime State Inventory

Not applicable — this is a greenfield feature addition. No rename/refactor operations.

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Bot Framework SDK (v3) | Bot Framework SDK (v4) — `botbuilder` 4.x | 2019 | v4 is current; v3 fully deprecated |
| `BotFrameworkAdapter` (BF SDK) | `CloudAdapter` (newer BF SDK pattern) | ~2022 (SDK 4.14+) | `BotFrameworkAdapter` still works; `CloudAdapter` is the newer pattern but not required for this use case |
| Per-activity proactive send | `adapter.continueConversation` | BF SDK 4.x | Current standard for async replies |

**Deprecated/outdated:**
- Bot Framework SDK v3 (`botbuilder` 3.x): fully deprecated. Do not use.
- `BotFrameworkAdapter` to `CloudAdapter` migration: Microsoft has archived the Bot Framework SDK repo as of Dec 31, 2025, recommending the Agents SDK or Teams AI Library for new projects. For KBrief's narrow use case (simple message handling, no complex dialogs), `BotFrameworkAdapter` in `botbuilder@4.23.3` remains fully functional and appropriate. [CITED: learn.microsoft.com/en-us/azure/bot-service/bot-builder-basics — deprecation notice included]

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `adapter.continueConversation` works with a partially-reconstructed ConversationReference (built from `bot_conversations` table fields) | Code Examples / Architecture Patterns | Reply delivery fails; must always capture full ref from first incoming message before using continueConversation |
| A2 | `botbuilder@4.23.3` is compatible with Express 5 (`^5.2.1`) as used in KBrief | Pitfall 5 | processActivity may behave unexpectedly; needs Wave 0 smoke test |
| A3 | `AZURE_CLIENT_ID` and `AZURE_CLIENT_SECRET` serve as the correct `appId`/`appPassword` for the Bot Framework adapter (they are the Azure Bot App registration credentials) | Standard Stack / Code Examples | JWT validation fails on all incoming activities; need separate bot app registration credentials |

---

## Open Questions (RESOLVED)

1. **ConversationReference reconstruction vs capture-on-first-reply**
   - RESOLVED: Plan 07-04 reconstructs a minimal ConversationReference from the `bot_conversations` table (with `bot: { id: AZURE_CLIENT_ID, name: 'KBrief' }`) for the first outbound reply. Plan 07-03 Task 1 updates `teams_conversation_ref` with the full SDK-captured ref (`TurnContext.getConversationReference(activity)`) on the first incoming user message. The reconstructed ref is therefore only used once; all subsequent replies use the complete ref. If the reconstructed ref fails (observable via server log error from `continueConversation`), the user's first reply triggers a full ref capture which self-heals for all subsequent turns.

2. **Azure Bot Service registration for messaging endpoint**
   - RESOLVED: Handled as an explicit manual checkpoint in Plan 07-05 Task 2. No code change required — the task instructs the executor to verify (and update if needed) the messaging endpoint URL in the Azure Bot Service portal before marking the plan complete.

3. **Token usage logging for conversational turns**
   - RESOLVED: Plan 07-03 Task 1 includes `INSERT INTO token_usage` after each Claude call, using the same pattern as `briefingService.js`. This ensures Phase 6 admin cost reporting accurately includes conversational token consumption.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `botbuilder` npm package | Incoming message handling | Not installed | — (4.23.3 latest) | None — must install |
| `AZURE_CLIENT_ID` env var | `appId` for BotFrameworkAdapter | Assumed present | — | Blocks bot auth |
| `AZURE_CLIENT_SECRET` env var | `appPassword` for BotFrameworkAdapter | Assumed present | — | Blocks bot auth |
| Azure Bot Service registration | Messaging endpoint delivery | Assumed present | — | Teams won't route incoming messages |
| SQLite (better-sqlite3) | Conversation storage | Installed (12.10.0) | 12.10.0 | — |
| Anthropic SDK | Conversational Claude calls | Installed (0.39.0) | 0.39.0 | — |

**Missing dependencies with no fallback:**
- `botbuilder`: `cd server && npm install botbuilder` (Wave 0 first task)

**Missing dependencies with fallback:**
- None

---

## Validation Architecture

> Nyquist validation status: `.planning/config.json` not present — treating as enabled.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | None detected — no test config files found in project |
| Config file | None — Wave 0 must create |
| Quick run command | TBD (see Wave 0 Gaps) |
| Full suite command | TBD |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| CONV-01 | Incoming message activity processed, reply sent within 15s | Integration (manual) | Manual Teams test | ❌ Wave 0 |
| CONV-02 | Bot reply references brief content | Unit | Test `buildConversationalSystem()` with known brief text | ❌ Wave 0 |
| CONV-03 | Fresh M365 data injected when question requires it | Unit | Test intent classification function | ❌ Wave 0 |
| CONV-04 | New brief closes old conversation row | Unit | Test `sendTeamsDM` DB side effects | ❌ Wave 0 |
| CONV-05 | Message history window loaded correctly | Unit | Test history slice logic | ❌ Wave 0 |

### Wave 0 Gaps

- [ ] `server/test/conversationService.test.js` — unit tests for CONV-02, CONV-03, CONV-04, CONV-05
- [ ] No test framework installed — add jest or node:test to server dev dependencies
- [ ] Framework install: `cd server && npm install --save-dev jest`

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | Yes | BotFrameworkAdapter JWT validation (automatic) |
| V3 Session Management | No | Stateless Bot Framework activities; conversation state in SQLite |
| V4 Access Control | Yes | Only enrolled users with an active conversation can trigger bot replies; `D-05` user lookup is the gate |
| V5 Input Validation | Yes | `userText` from activity must be sanitized before inserting into DB and before passing to Claude |
| V6 Cryptography | No | No new crypto; existing HTTPS transport |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Spoofed activity from non-Teams source | Spoofing | `BotFrameworkAdapter` validates Bot Framework JWT on every request |
| Prompt injection via user message | Tampering | Claude system prompt places brief/identity before user input; user content is in `messages[]` not `system`; Claude's inherent prompt injection resistance |
| SQL injection via activity.text | Tampering | Use parameterized queries (existing pattern throughout codebase) |
| Unauthorized user triggering Claude call | Elevation of Privilege | User lookup by `aadObjectId` in enrolled users table; non-enrolled users have no conversation row → request silently ignored |
| Raw M365 data stored in conversation_messages | Information Disclosure | Only store Claude-generated content; fresh M365 fetches are ephemeral per turn |

---

## Sources

### Primary (HIGH confidence)
- [jsDocs.io/package/botbuilder](https://www.jsdocs.io/package/botbuilder) — BotFrameworkAdapter constructor, processActivity, continueConversation patterns; version 4.23.3
- [learn.microsoft.com TurnContext](https://learn.microsoft.com/en-us/javascript/api/botbuilder-core/turncontext?view=botbuilder-ts-latest) — `getConversationReference`, `sendActivity` method signatures
- [learn.microsoft.com ConversationReference](https://learn.microsoft.com/en-us/javascript/api/botframework-schema/conversationreference?view=botbuilder-ts-latest) — Full interface field specification
- [learn.microsoft.com Long Operations](https://learn.microsoft.com/en-us/azure/bot-service/bot-builder-howto-long-operations-guidance?view=azure-bot-service-4.0) — 15-second timeout pattern, recommended proactive message approach
- KBrief codebase (`server/routes/botMessages.js`, `server/services/deliveryService.js`, `server/db/init.js`, `server/services/briefingService.js`) — verified current state, existing patterns

### Secondary (MEDIUM confidence)
- [learn.microsoft.com Bot Basics](https://learn.microsoft.com/en-us/azure/bot-service/bot-builder-basics?view=azure-bot-service-4.0) — Activity types, adapter pattern, 15-second deadline
- [learn.microsoft.com Teams Chat Member API](https://learn.microsoft.com/en-us/microsoftteams/platform/resources/team-chat-member-api-changes) — `aadObjectId` guaranteed for authenticated Teams users

### Tertiary (LOW confidence)
- None — all critical claims verified from primary sources

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — botbuilder 4.23.3 verified via jsDocs.io; existing deps verified from package.json
- Architecture: HIGH — processActivity/continueConversation patterns from official docs; existing codebase thoroughly read
- Pitfalls: HIGH — 15-second deadline from official docs; others from codebase analysis
- ConversationReference reconstruction: MEDIUM — partially assumed (A1)

**Research date:** 2026-06-17
**Valid until:** 2026-07-17 (botbuilder SDK stable, 30-day window)

---

## RESEARCH COMPLETE
