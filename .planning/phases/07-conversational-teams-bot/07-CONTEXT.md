# Phase 7: Conversational Teams Bot — Context

**Gathered:** 2026-06-17
**Status:** Ready for planning
**Source:** Design discussion (inline session)

<domain>
## Phase Boundary

This phase adds a reply handler to the existing KBrief Teams bot, turning the one-way
proactive brief delivery into a two-way conversational interface. Users who receive a
KBrief Teams DM can reply to ask follow-up questions, get deeper analysis, or request
fresh M365 data lookups — all in the same Teams thread.

The bot engine is KBrief's own Claude API (not a separate service). The brief becomes
the context anchor for each conversation session.

</domain>

<decisions>
## Implementation Decisions

### Context Storage
- **D-01 [LOCKED]** Store the full generated brief text per conversation in SQLite.
  Rationale: brief text is Claude's output, not raw M365 data, so it does not conflict
  with the "no M365 data stored" constraint in CLAUDE.md. It is the essential context
  anchor for all follow-up replies.

### Conversation Lifecycle
- **D-02 [LOCKED]** A conversation is opened when a brief is sent to the user via Teams DM.
  It remains active until the next brief is sent to that user, at which point it is
  closed and a new conversation is opened with the new brief as context.
  One active conversation per user at any time.

### Bot Scope — M365 Access
- **D-03 [LOCKED]** The bot CAN fetch fresh M365 data mid-conversation using the same
  `graphService` functions already used by the briefing engine. This allows the bot to
  answer questions like "what emails came in since my brief?" or "who else is in my 3pm?".
  Each mid-conversation fetch uses the user's `entra_oid` with the application-level
  client credentials flow (same as briefing).

### Prompt Design
- **D-04 [LOCKED]** The conversational Claude prompt is DISTINCT from `buildPrompt` in
  briefingService.js. It is a chat-style prompt that:
  - Establishes KBrief's identity as a Teams assistant
  - Injects the user's most recent brief as static context
  - Injects the conversation history (prior turns)
  - Injects any freshly fetched M365 data when relevant
  - Does NOT generate a formatted markdown brief — it responds conversationally

### User Mapping
- **D-05 [LOCKED]** Map incoming Teams messages to KBrief users via:
  `activity.from.aadObjectId` → `users.entra_oid`
  This lookup is always reliable: the Teams DM only exists because KBrief created it,
  meaning the user is enrolled and their `entra_oid` is in the database. No error path
  for "user not found" is needed.

### Messaging Endpoint
- **D-06 [LOCKED]** Add `POST /api/messages` Express route. This is the Bot Framework
  messaging endpoint — Teams POSTs an Activity payload here for every incoming message.
  Register this URL in Azure Bot Service as the "Messaging endpoint".

### Database Schema
- **D-07 [LOCKED]** Two new SQLite tables:
  ```
  conversations(
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    teams_conversation_id TEXT NOT NULL,
    teams_conversation_ref TEXT NOT NULL,  -- JSON: Bot Framework ConversationReference
    brief_text TEXT NOT NULL,
    opened_at TEXT NOT NULL,
    last_active_at TEXT NOT NULL,
    closed_at TEXT
  )

  conversation_messages(
    id INTEGER PRIMARY KEY,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id),
    role TEXT NOT NULL CHECK(role IN ('user','assistant')),
    content TEXT NOT NULL,
    sent_at TEXT NOT NULL
  )
  ```

### Claude's Discretion
- Message history window size (how many prior turns to include in each API call)
- Whether to classify user intent before deciding to fetch fresh M365 data
- Error handling for failed Graph API calls mid-conversation (graceful degradation)
- Token budget for conversational replies (separate from brief generation maxTokens)

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Existing KBrief services (patterns to follow and extend)
- `server/services/graphService.js` — Graph API client; all M365 data fetching functions live here
- `server/services/briefingService.js` — buildPrompt and generateBrief patterns; conversational prompt should follow similar structure
- `server/db.js` — SQLite initialization and schema pattern; new tables go here
- `server/routes/` — Express route patterns

### Bot Framework delivery (existing Teams outbound code)
- `server/services/teamsService.js` (or equivalent) — existing proactive message delivery; conversation reference storage pattern

### Project constraints
- `CLAUDE.md` — "No M365 data stored" (brief text is derived/generated output, not raw M365 data — this is acceptable)
- `.planning/ROADMAP.md` Phase 7 — full task and success criteria list

</canonical_refs>

<specifics>
## Specific Implementation Notes

- Bot Framework `ConversationReference` object must be stored when sending the brief
  (during proactive send) so the bot can reply to the same thread later.
- Bot Framework adapter: `botbuilder` npm package already used for proactive delivery;
  the same adapter handles incoming activities via `adapter.processActivity(req, res, handler)`.
- The `POST /api/messages` endpoint must respond with HTTP 200 quickly (within Bot Framework
  timeout); process the Claude call asynchronously if needed.
- Conversation history sent to Claude should be capped (e.g., last 10 turns) to keep
  token usage predictable.

</specifics>

<deferred>
## Deferred Ideas

- Rich Teams Adaptive Cards for bot replies (plain text is sufficient for v1)
- Proactive follow-up messages from bot (bot-initiated, not reply-triggered)
- Multi-user group chat support (v1 is 1:1 DM only)
- Feedback buttons on conversational replies

</deferred>

---

*Phase: 07-conversational-teams-bot*
*Context gathered: 2026-06-17 from design discussion*
