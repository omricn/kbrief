---
phase: 7
slug: conversational-teams-bot
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-06-17
---

# Phase 7 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | jest (to be installed in Wave 1) |
| **Config file** | `server/package.json` → `"scripts": { "test": "jest" }` — Wave 1 installs |
| **Quick run command** | `cd server && npm test -- --testPathPattern=conversationService` |
| **Full suite command** | `cd server && npm test` |
| **Estimated runtime** | ~5 seconds |

---

## Sampling Rate

- **After every task commit:** Run `cd server && npm test -- --testPathPattern=conversationService`
- **After every plan wave:** Run `cd server && npm test`
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 10 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------------|-----------|-------------------|-------------|--------|
| 07-01-T1 | 01 | 1 | CONV-04, CONV-05 | conversations/conversation_messages tables exist with correct schema | structural | `node -e "const db=require('./server/db'); db.prepare('SELECT id,user_id,brief_text,closed_at FROM conversations LIMIT 0').run()"` | ✅ | ⬜ pending |
| 07-01-T2 | 01 | 1 | CONV-04, CONV-05 | jest installed, test file exists with stubs | unit | `cd server && npm test -- --listTests` | ❌ W1 | ⬜ pending |
| 07-02-T1 | 02 | 2 | CONV-01 | JWT-validated adapter loads without error | structural | `node -e "process.env.AZURE_CLIENT_ID='t';process.env.AZURE_CLIENT_SECRET='t';require('./server/routes/botMessages')"` | ✅ | ⬜ pending |
| 07-03-T1 | 03 | 3 | CONV-01, CONV-02, CONV-05 | buildConversationalSystem places brief in system param; history window capped at 10 | unit | `cd server && npm test -- --testNamePattern="buildConversationalSystem"` | ❌ W1 | ⬜ pending |
| 07-03-T2 | 03 | 3 | CONV-02 | bot replies reference brief content | unit | `cd server && npm test -- --testNamePattern="brief context"` | ❌ W1 | ⬜ pending |
| 07-04-T1 | 04 | 3 | CONV-04 | sendTeamsDM closes old conversation and opens new one atomically | unit | `cd server && npm test -- --testNamePattern="conversation lifecycle"` | ❌ W1 | ⬜ pending |
| 07-05-T1 | 05 | 4 | CONV-03 | intent classifier routes data-needing questions to graphService | unit | `cd server && npm test -- --testNamePattern="classifyAndFetch"` | ❌ W1 | ⬜ pending |
| 07-05-T2 | 05 | 4 | CONV-01 | Azure Bot Service messaging endpoint verified | manual | Manual Azure portal check | N/A | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Not applicable — no Wave 0 exists. Wave 1 (Plan 07-01) installs jest and creates test stubs as part of its scope.

---

## Wave 1 Test Bootstrap (Plan 07-01 Task 2)

- [ ] `server/test/conversationService.test.js` — stubs for CONV-02, CONV-03, CONV-04, CONV-05
- [ ] jest installed as dev dependency: `cd server && npm install --save-dev jest`
- [ ] `server/package.json` → `"scripts": { "test": "jest" }`

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| User sends Teams DM reply → receives coherent response | CONV-01 | Requires live Teams environment and Bot Framework endpoint | Send a message to KBrief bot in Teams; verify reply arrives within 15s |
| Azure Bot Service messaging endpoint registration | CONV-01 | Azure portal change, not testable in code | Navigate to Azure Bot resource → Configuration → verify Messaging endpoint = `https://kbrief.kramerav.com/api/messages` |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 1 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 1 covers all MISSING (❌ W1) references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
