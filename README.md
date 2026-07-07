# KBrief — AI-Powered Daily Briefing Platform

An AI briefing system that aggregates each employee's Microsoft 365 activity — emails, calendar, Teams chats, and meeting transcripts — and delivers a personalised daily brief via email and Microsoft Teams. Built for a 500-person organisation to replace the morning "what did I miss?" problem.

![Preferences light](screenshots/preferences-light.png)

## How it works

Every morning (or on demand), KBrief pulls the user's Microsoft 365 data via Graph API, synthesises it with Claude, and delivers a structured brief tailored to their preferences. The brief surfaces action items, key conversations, upcoming meetings, and anything that needs attention — without the user having to open their inbox.

## Features

**AI brief generation**
- Powered by Claude (Anthropic) — reads emails, calendar events, Teams chats, and meeting transcripts
- Configurable lookback window (last 24h / 3 days / 1 week / 2 weeks)
- Surfaces action items, important conversations, and schedule context in a single read

**Personalisation**
- Report style slider: Short & Direct → Concise → Detailed → In-Depth
- Custom instructions: free-text field to tell Claude exactly how to structure your brief ("Always start with unread emails from my manager", "Skip forwarded messages", etc.)
- Data source toggles: choose which of Mailbox, Calendar & Meetings, Teams Chats, and Meeting Transcripts to include

**Delivery**
- Email delivery to the user's mailbox
- Microsoft Teams chatbot — brief delivered as a Teams message with back-and-forth conversation capabilities (ask follow-up questions about your brief)
- Configurable send time and delivery days (work week only supported)

**Microsoft 365 integration (via Graph API)**
- Mailbox: inbox, sent, all folders — paginated up to 500 messages
- Calendar: past and upcoming events with attendees, organiser, location
- Teams chats: 1:1 and group chat messages with sender resolution
- Meeting transcripts: VTT transcript parsing with per-occurrence filtering for recurring meetings
- Org hierarchy: manager and direct reports context included in brief

![Preferences dark](screenshots/preferences-dark.png)

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Node.js, Express |
| Frontend | React (Vite) |
| Auth | Azure Entra ID (MSAL) |
| AI | Anthropic Claude API |
| Microsoft 365 | Microsoft Graph API |
| Teams bot | Azure Bot Framework |
| Database | SQLite (session + brief history) |
| Deployment | Azure App Service |

## Running Locally (Demo Mode)

No Azure account needed to run the app — the UI and preferences are fully functional. Brief generation requires an Anthropic API key and Microsoft 365 credentials.

**Prerequisites:** Node.js 18+

```bash
git clone https://github.com/omricn/kbrief.git
cd kbrief

cp .env.example .env
# Add your ANTHROPIC_API_KEY to .env

npm install
cd client && npm install && npm run build && cd ..

NODE_ENV=production npm start
```

Open **http://localhost:3000** — you'll be logged in automatically as Demo User.

> To enable brief generation, add real Microsoft 365 app credentials (`AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `AZURE_TENANT_ID`) to `.env`.
