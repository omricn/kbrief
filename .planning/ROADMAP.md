# Roadmap: KBrief

**Project:** KBrief — AI Daily Briefing for KramerAV  
**Created:** 2026-06-08  
**Milestone:** M1 — v1.0 Launch  
**Phases:** 6  
**Requirements:** 41 v1 requirements, 100% mapped ✓

---

## Overview

| # | Phase | Goal | Requirements | Status |
|---|-------|------|-------------|--------|
| 1 | Foundation & Auth | Project scaffolded with working SSO login | AUTH-01, AUTH-02, AUTH-03, APIM-03 | **Complete** ✓ |
| 2 | Enrollment & Preferences | User can enroll and configure all briefing preferences | ENRL-01–03, PREF-01–07 | Pending |
| 3 | Briefing Engine | System generates a valid AI briefing from live M365 data | BENG-01–08 | Pending |
| 4 | Delivery & Scheduler | Briefings delivered on schedule via Teams/email; failures logged | DLVR-01–03, SCHED-01–03, LOGS-01, LOGS-03 | Pending |
| 5 | Portal Polish & On-Demand | User portal complete with on-demand runs and delivery history | ODEM-01–03, LOGS-02 | Pending |
| 6 | Admin Panel & Cost Tracking | IT admin has full visibility, control, and cost reporting | ADMN-01–06, APIM-01–02 | Pending |
| 7 | Conversational Teams Bot | Users can reply to their brief for a context-aware multi-turn conversation | CONV-01–05 | In Progress (1/5 plans) |

---

## Phase 1: Foundation & Auth

**Goal:** A working Node.js/Express + React project with Microsoft SSO login, SQLite database, and environment-based API key configuration.

**Requirements:** AUTH-01, AUTH-02, AUTH-03, APIM-03

**Plans:** 4 plans

Plans:
- [x] 01-01-PLAN.md — Project scaffold: root package.json, server/ skeleton, .env.example, .gitignore (2026-06-08)
- [x] 01-02-PLAN.md — SQLite database: better-sqlite3 instance, full schema init (users, preferences, delivery_logs, token_usage) (2026-06-08)
- [x] 01-03-PLAN.md — MSAL backend auth: AuthProvider class, /auth routes, /api/me endpoint, requireAuth middleware (2026-06-09)
- [x] 01-04-PLAN.md — React frontend: Vite, Kramer brand scaffold, login/logout UI, admin nav link (2026-06-09)

**Tasks:**
1. Initialize Node.js/Express backend with project structure (`/api`, `/scheduler`, `/routes`, `/services`)
2. Initialize React frontend with Vite (or CRA), Kramer brand scaffold (GT Eesti font, color palette)
3. Set up SQLite database with initial schema (users, preferences, delivery_logs, token_usage)
4. Configure MSAL authentication (Entra ID app registration, auth routes, session middleware)
5. Implement Microsoft SSO login/logout flow in React frontend
6. Add admin role detection (env-configured list of admin emails)
7. Wire environment config: ANTHROPIC_API_KEY, AZURE_CLIENT_ID/SECRET/TENANT_ID, GRAPH_*

**Success Criteria:**
1. A KramerAV employee can visit the app and sign in with their Microsoft account
2. Session persists across browser refresh — user stays logged in
3. An admin email address is recognized and the admin nav link is visible
4. ANTHROPIC_API_KEY is read from environment and never hardcoded
5. SQLite database initializes on first run with correct schema

**UI hint**: yes

**Dependencies:** None

---

## Phase 2: Enrollment & Preferences

**Goal:** Users can enroll in KBrief and configure all their briefing preferences through a clean, functional portal.

**Requirements:** ENRL-01, ENRL-02, ENRL-03, PREF-01, PREF-02, PREF-03, PREF-04, PREF-05, PREF-06, PREF-07

**Tasks:**
1. Build enrollment API endpoints (POST /api/enrollment, DELETE /api/enrollment)
2. Build preferences API endpoints (GET /api/preferences, PUT /api/preferences)
3. Build Enrollment & Preferences page in React with all fields:
   - Enrollment toggle (enroll/unenroll)
   - Delivery time picker with timezone display (Asia/Jerusalem default)
   - Delivery method checkboxes (Teams DM / Email / Both)
   - Data scope multi-select (email / + calendar / + Teams chats / + meeting transcripts)
   - Language selector (English / Hebrew)
   - Lookback window input (days, 1–14)
   - Custom instructions textarea (free text)
4. Persist preferences to SQLite on save
5. Load and display current preferences on page load

**Success Criteria:**
1. User can enroll — status updates immediately in the UI
2. User can unenroll — status updates; no briefings will be sent
3. All 6 preference fields save correctly and reload on next visit
4. Delivery time shows "07:00 Israel time" default for new users
5. Custom instructions text is saved and visible on reload

**UI hint**: yes

**Depends on:** Phase 1

---

## Phase 3: Briefing Engine

**Goal:** The system can fetch a user's M365 data via Microsoft Graph and generate a valid, structured AI briefing using Claude.

**Requirements:** BENG-01, BENG-02, BENG-03, BENG-04, BENG-05, BENG-06, BENG-07, BENG-08

**Tasks:**
1. Set up Microsoft Graph API service with application-level auth (client credentials flow)
   - Register app permissions: Mail.Read, Calendars.Read, Chat.Read, OnlineMeetingTranscript.Read
2. Implement email fetcher: GET /users/{id}/messages filtered by date range and relevance
3. Implement calendar fetcher: GET /users/{id}/calendarView for the lookback + upcoming window
4. Implement Teams chat fetcher: GET /users/{id}/chats + messages (when scope enabled)
5. Implement meeting transcript fetcher (when scope enabled)
6. Build prompt composer: assembles all fetched data + user preferences + custom instructions into a structured Claude prompt
7. Implement Claude API call (claude-sonnet-4-20250514, structured output prompt)
8. Parse and format the AI response into a clean briefing report (markdown or HTML for delivery)
9. Log token usage (input tokens, output tokens) to token_usage table
10. Build /api/generate endpoint for programmatic invocation

**Success Criteria:**
1. System successfully fetches emails for a test user via Graph API
2. System successfully fetches calendar events for a test user
3. Generated briefing contains: action items section, email summary section, upcoming meetings section
4. Hebrew prompt produces a Hebrew-language report; English prompt produces English
5. Custom instructions visibly affect the output (e.g., "keep it under 200 words" produces a shorter report)
6. Token usage is recorded in the database after each run

**Depends on:** Phase 1, Phase 2

---

## Phase 4: Delivery & Scheduler

**Goal:** Briefings are automatically delivered to enrolled users at their configured time via Teams DM and/or email, with all outcomes logged.

**Requirements:** DLVR-01, DLVR-02, DLVR-03, SCHED-01, SCHED-02, SCHED-03, LOGS-01, LOGS-03

**Tasks:**
1. Implement Teams DM delivery service using Graph API (POST /users/{id}/sendMail or Teams channel message)
   - Use ChannelMessage.Send or Chat.Create permission for Teams DM
2. Implement email delivery service using Graph API (Mail.Send — send as service account or user)
3. Build delivery orchestrator: generate briefing → route to Teams/email/both based on user preference → log result
4. Implement node-cron scheduler:
   - On startup, load all enrolled users
   - Schedule each user's daily job at their configured time (timezone-aware, Asia/Jerusalem default)
   - Re-schedule on preference changes
5. Write delivery log entries: user_id, timestamp, method, status, error_message
6. Handle delivery failures gracefully: log error, continue to next user, don't crash scheduler

**Success Criteria:**
1. Scheduler starts on app boot and runs the briefing job at the configured time
2. Teams DM is received by a test user at the scheduled time
3. Email is received by a test user at the scheduled time
4. A simulated delivery failure (invalid email, revoked token) is logged with the error detail
5. One user's failure does not affect other users' scheduled deliveries

**Depends on:** Phase 3

---

## Phase 5: Portal Polish & On-Demand

**Goal:** The user-facing portal is complete: Kramer-branded, polished, supports on-demand briefings, and shows delivery history.

**Requirements:** ODEM-01, ODEM-02, ODEM-03, LOGS-02

**Tasks:**
1. Build on-demand trigger: POST /api/briefing/run → runs generate + deliver for the requesting user
2. Add "Run Now" button to portal with loading state and success/error feedback
3. Build delivery history view: GET /api/delivery-logs/me → table of past deliveries (date, method, status)
4. Apply full Kramer branding to all portal pages (GT Eesti font, Kramer color palette, logo per kramer-brand skill)
5. Add responsive layout for desktop/laptop (Teams sidebar width, browser full screen)
6. Polish all empty states, loading states, error messages
7. Add navigation: Home / My Preferences / Delivery History (+ Admin link for admins)

**Success Criteria:**
1. User clicks "Run Now" and receives a Teams DM or email within ~30 seconds
2. Delivery history table shows accurate past deliveries with correct statuses
3. Portal visually matches Kramer brand standards (font, colors, logo)
4. All loading states are handled (spinner during on-demand run, skeleton on data load)

**UI hint**: yes

**Depends on:** Phase 4

---

## Phase 6: Admin Panel & Cost Tracking

**Goal:** IT admin has a complete panel: all enrolled users, their preferences and delivery status, the ability to enroll/unenroll/retry, and API cost reporting.

**Requirements:** ADMN-01, ADMN-02, ADMN-03, ADMN-04, ADMN-05, ADMN-06, APIM-01, APIM-02

**Tasks:**
1. Build admin API endpoints:
   - GET /api/admin/users — all enrolled users with preferences + last delivery status
   - POST /api/admin/users/:email/enroll — manually enroll a user
   - DELETE /api/admin/users/:email — unenroll a user
   - GET /api/admin/users/:id/logs — full delivery log for a user
   - POST /api/admin/users/:id/retry — retry last failed delivery
   - GET /api/admin/usage — aggregate token usage + cost estimates
2. Build Admin Users table: columns for name, email, enrolled date, preferences summary, last delivery status, actions
3. Build manual enroll form (email input → enroll with defaults)
4. Build user drill-down: click user → see full delivery log
5. Build retry button for failed deliveries (per-user)
6. Build API Usage section: total tokens, estimated cost breakdown by user, current month vs last month

**Success Criteria:**
1. Admin page shows all enrolled users with their preferences and last delivery status
2. Admin can enroll a new user by email — they appear in the list immediately
3. Admin can unenroll a user — they're removed from scheduler
4. Admin can see full delivery log for any user
5. Admin can retry a failed delivery — the retry is attempted and logged
6. Cost table shows per-user estimated monthly cost, calculated from actual token usage

**UI hint**: yes

**Depends on:** Phase 5

---

---

## Phase 7: Conversational Teams Bot

**Goal:** Enrolled users can reply to their KBrief Teams DM to have a multi-turn, context-aware conversation with the bot, powered by Claude with access to live M365 data.

**Requirements:** CONV-01, CONV-02, CONV-03, CONV-04, CONV-05

**Plans:** 5 plans

Plans:
- [x] 07-01-PLAN.md — SQLite schema (conversations + conversation_messages tables) + botbuilder install (2026-06-17)
- [x] 07-02-PLAN.md — botMessages.js rewrite: BotFrameworkAdapter with JWT validation and message dispatch (2026-06-17)
- [x] 07-03-PLAN.md — conversationService.js: user lookup, Claude call with brief context, reply, message persistence (2026-06-17)
- [x] 07-04-PLAN.md — deliveryService.js: open/close conversation rows on Teams DM brief send (2026-06-17)
- [ ] 07-05-PLAN.md — M365 intent classification, fresh data fetch, and Azure Bot Service endpoint verification

**Plans:** 5 plans

Plans:
- [x] 07-01-PLAN.md — SQLite schema (conversations + conversation_messages) + botbuilder install + jest test stubs (Wave 1) (2026-06-17)
- [x] 07-02-PLAN.md — BotFrameworkAdapter: replace botMessages.js with JWT-validated adapter + setImmediate dispatch (Wave 2) (2026-06-17)
- [x] 07-03-PLAN.md — conversationService: Claude call with brief context, history window, reply, message persistence (Wave 3) (2026-06-17)
- [x] 07-04-PLAN.md — deliveryService lifecycle: open/close conversations atomically on brief send (Wave 3) (2026-06-17)
- [ ] 07-05-PLAN.md — M365 intent classification + fresh data fetch + Azure Bot Service endpoint checkpoint (Wave 4)

**Tasks:**
1. Add `POST /api/messages` Express route with Bot Framework adapter for incoming activities
2. Create `conversations` table in SQLite: `id`, `user_id`, `teams_conversation_id`, `teams_conversation_ref` (JSON), `brief_text`, `opened_at`, `last_active_at`, `closed_at`
3. Create `conversation_messages` table: `id`, `conversation_id`, `role` (user/assistant), `content`, `sent_at`
4. When a brief is sent via Teams: open (or replace) a conversation row, store the Teams conversation reference and full brief text
5. Build conversation handler: receive activity → look up user by `aadObjectId` → load conversation + message history → call Claude with conversational prompt → reply via Teams → persist messages
6. Build conversational Claude prompt (distinct from `buildPrompt`): includes brief as context, conversation history, live M365 fetch if needed
7. Implement M365 mid-conversation fetch: route user questions requiring fresh data to graphService
8. Conversation lifecycle: close current conversation and open new one when next brief is sent
9. Register `POST /api/messages` as the Bot Framework messaging endpoint in Azure Bot Service

**Success Criteria:**
1. User sends a message to the KBrief bot in Teams and receives a coherent, context-aware reply
2. Bot references content from the user's most recent brief in its replies
3. Bot can answer questions requiring fresh M365 data (e.g., "what emails came in since my brief?")
4. Sending a new brief automatically closes the old conversation and opens a new one
5. Multi-turn conversation works: bot remembers what was said earlier in the same session
6. No conversation data persists after the conversation is closed

**UI hint**: no

**Depends on:** Phase 4

---

## Milestone M1 Completion Criteria

- [ ] All 41 v1 requirements implemented and verified
- [ ] Daily scheduler runs reliably for all enrolled users
- [ ] Teams DM and email delivery both working in production
- [ ] Admin panel operational with real enrolled users
- [ ] Deployed to Azure App Service (Israel Central)
- [ ] Environment variables and secrets configured in Azure
- [ ] IT team briefed on admin panel operation

---
*Roadmap created: 2026-06-08*
*Last updated: 2026-06-08 after Phase 1 planning*
