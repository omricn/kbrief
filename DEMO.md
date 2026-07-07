# Running KBrief Locally (Demo Mode)

**Stack:** Node.js · Express · React (Vite) · Anthropic Claude API

## Prerequisites
- Node.js 18+
- An [Anthropic API key](https://console.anthropic.com/)

## Quick start

```bash
git clone https://github.com/omricn/kbrief.git
cd kbrief

cp .env.example .env
# Edit .env — paste your ANTHROPIC_API_KEY

# Install dependencies
npm install
cd client && npm install && npm run build && cd ..

# Start server
npm start

# Open
open http://localhost:3000
```

You'll be logged in automatically as Demo User — no Azure account needed.

## What works in demo mode
- Full briefing generation via Claude API
- Scheduling, preferences, history
- Admin panel (you're auto-assigned as admin via `ADMIN_EMAILS` in `.env`)

## What's mocked
- Azure SSO → replaced by automatic session injection
