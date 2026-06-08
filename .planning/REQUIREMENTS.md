# Requirements: KBrief

**Defined:** 2026-06-08
**Core Value:** Every enrolled KramerAV employee starts their day with a concise AI briefing surfacing what matters from their inbox, calendar, and chat automatically.

## v1 Requirements

### Authentication

- [ ] **AUTH-01**: User can sign in with their Microsoft 365 account via SSO (Entra ID / MSAL)
- [ ] **AUTH-02**: User session persists across browser refresh without re-authentication
- [ ] **AUTH-03**: Admin role is recognized (via Entra ID group or env-configured email list) and granted access to admin panel

### Enrollment

- [ ] **ENRL-01**: User can enroll in the briefing service from the portal (opt-in)
- [ ] **ENRL-02**: User can unenroll from the briefing service at any time
- [ ] **ENRL-03**: User's current enrollment status is clearly visible in the portal

### User Preferences

- [ ] **PREF-01**: User can set their preferred delivery time (default: 07:00 Asia/Jerusalem)
- [ ] **PREF-02**: User can select delivery method: Teams DM, email, or both
- [ ] **PREF-03**: User can select data scope: email only / + calendar / + Teams chats / + meeting transcripts
- [ ] **PREF-04**: User can select report language: English or Hebrew
- [ ] **PREF-05**: User can set lookback window (number of days of data to include)
- [ ] **PREF-06**: User can enter custom focus instructions (e.g., "pay close attention to emails from [person]", "make the report shorter")
- [ ] **PREF-07**: User preferences are saved and persist across sessions

### Briefing Engine

- [ ] **BENG-01**: System fetches user's emails from Microsoft Graph API for the configured lookback window
- [ ] **BENG-02**: System fetches user's calendar events from Microsoft Graph API for the configured lookback window
- [ ] **BENG-03**: System fetches user's Teams chat messages from Microsoft Graph API (when scope includes Teams)
- [ ] **BENG-04**: System fetches available meeting transcripts from Microsoft Graph API (when scope includes transcripts)
- [ ] **BENG-05**: Aggregated M365 data is sent to Claude API (claude-sonnet-4-20250514) with a structured briefing prompt
- [ ] **BENG-06**: Generated briefing covers: key action items, important email threads, upcoming meetings, and anything requiring attention
- [ ] **BENG-07**: Report is generated in the user's selected language (English or Hebrew)
- [ ] **BENG-08**: User's custom focus instructions are incorporated into the prompt

### Delivery

- [ ] **DLVR-01**: Briefing is delivered to user via Teams DM (when delivery method includes Teams)
- [ ] **DLVR-02**: Briefing is delivered to user via email (when delivery method includes email)
- [ ] **DLVR-03**: Delivery success or failure is logged with timestamp, method, and error detail if applicable

### Scheduler

- [ ] **SCHED-01**: Daily briefing job runs automatically at each enrolled user's configured delivery time
- [ ] **SCHED-02**: Scheduler correctly handles multiple users with different delivery time zones and times
- [ ] **SCHED-03**: Default delivery time is 07:00 Asia/Jerusalem for new enrollments

### On-Demand

- [ ] **ODEM-01**: User can trigger an on-demand briefing from the portal at any time
- [ ] **ODEM-02**: On-demand briefing runs with the same parameters as the scheduled run
- [ ] **ODEM-03**: User sees clear confirmation (and loading state) after triggering an on-demand run

### Admin Panel

- [ ] **ADMN-01**: Admin can view all enrolled users with their preferences and enrollment date
- [ ] **ADMN-02**: Admin can view the last delivery status (success/failed/pending) for each enrolled user
- [ ] **ADMN-03**: Admin can manually enroll any KramerAV user (by email)
- [ ] **ADMN-04**: Admin can manually unenroll any user
- [ ] **ADMN-05**: Admin can view full delivery log for any user (all attempts, status, timestamps)
- [ ] **ADMN-06**: Admin can retry a failed delivery for any user

### API Management

- [ ] **APIM-01**: Admin can view total Anthropic API token consumption (input + output tokens)
- [ ] **APIM-02**: Admin sees estimated cost per user per month (calculated from token usage)
- [ ] **APIM-03**: Anthropic API key is configured via environment variable (never stored in database)

### Delivery Logs

- [ ] **LOGS-01**: System logs each delivery attempt: user ID, timestamp, method, status, error message if failed
- [ ] **LOGS-02**: User can view their own delivery history from the portal (date, method, status)
- [ ] **LOGS-03**: Delivery logs do not store generated report content (privacy)

## v2 Requirements

### Extended Integrations

- **EXT-01**: Jira/Confluence ticket summary in briefing
- **EXT-02**: Salesforce pipeline snapshot in briefing
- **EXT-03**: Slack delivery channel support

### Report Management

- **RPT-01**: User can view archived past reports in the portal
- **RPT-02**: User can download a report as PDF

### Team Features

- **TEAM-01**: Manager can view team members' enrollment status
- **TEAM-02**: Manager can see aggregate team briefing delivery health

### UI / UX

- **UX-01**: Hebrew-language portal UI (current v1 UI is English-only)
- **UX-02**: Mobile-responsive portal

## Out of Scope

| Feature | Reason |
|---------|--------|
| Storing M365 email/chat/calendar content | Privacy by design — all data fetched fresh per run, never persisted |
| Per-user delegated Graph API auth | Application permissions with admin consent is simpler and sufficient |
| Non-M365 data sources | Out of scope for v1; Graph API is the only integration |
| Mobile app | Web portal only in v1 |
| Public / external access | Internal KramerAV employees only |
| Report content archiving in v1 | Delivery logs only; no report content stored |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| AUTH-01 | Phase 1 | Pending |
| AUTH-02 | Phase 1 | Pending |
| AUTH-03 | Phase 1 | Pending |
| ENRL-01 | Phase 2 | Pending |
| ENRL-02 | Phase 2 | Pending |
| ENRL-03 | Phase 2 | Pending |
| PREF-01 | Phase 2 | Pending |
| PREF-02 | Phase 2 | Pending |
| PREF-03 | Phase 2 | Pending |
| PREF-04 | Phase 2 | Pending |
| PREF-05 | Phase 2 | Pending |
| PREF-06 | Phase 2 | Pending |
| PREF-07 | Phase 2 | Pending |
| BENG-01 | Phase 3 | Pending |
| BENG-02 | Phase 3 | Pending |
| BENG-03 | Phase 3 | Pending |
| BENG-04 | Phase 3 | Pending |
| BENG-05 | Phase 3 | Pending |
| BENG-06 | Phase 3 | Pending |
| BENG-07 | Phase 3 | Pending |
| BENG-08 | Phase 3 | Pending |
| DLVR-01 | Phase 4 | Pending |
| DLVR-02 | Phase 4 | Pending |
| DLVR-03 | Phase 4 | Pending |
| SCHED-01 | Phase 4 | Pending |
| SCHED-02 | Phase 4 | Pending |
| SCHED-03 | Phase 4 | Pending |
| LOGS-01 | Phase 4 | Pending |
| LOGS-02 | Phase 5 | Pending |
| LOGS-03 | Phase 4 | Pending |
| ODEM-01 | Phase 5 | Pending |
| ODEM-02 | Phase 5 | Pending |
| ODEM-03 | Phase 5 | Pending |
| ADMN-01 | Phase 6 | Pending |
| ADMN-02 | Phase 6 | Pending |
| ADMN-03 | Phase 6 | Pending |
| ADMN-04 | Phase 6 | Pending |
| ADMN-05 | Phase 6 | Pending |
| ADMN-06 | Phase 6 | Pending |
| APIM-01 | Phase 6 | Pending |
| APIM-02 | Phase 6 | Pending |
| APIM-03 | Phase 1 | Pending |

**Coverage:**
- v1 requirements: 41 total
- Mapped to phases: 41
- Unmapped: 0 ✓

---
*Requirements defined: 2026-06-08*
*Last updated: 2026-06-08 after initial definition*
