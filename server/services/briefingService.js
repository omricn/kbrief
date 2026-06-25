'use strict';

const Anthropic = require('@anthropic-ai/sdk');
const db    = require('../db');
const graph = require('./graphService');

const COMPLEXITY = [
  {
    label:     'Short & Direct',
    maxTokens: 1500,
    instruction: 'Be extremely concise. Surface only the 3–5 highest-priority items. One sentence per item maximum. Skip anything routine or low-urgency.',
  },
  {
    label:     'Concise',
    maxTokens: 3500,
    instruction: `Think like a smart executive assistant who has read all the data. Write a brief that drives action — not a catalogue of what arrived.

ACTION ITEMS: Identify what specifically needs to be done. If multiple emails are part of the same topic or thread, combine them into ONE action item — do not list the same situation as several separate points. Infer implicit tasks (if a chain of emails shows someone is waiting for your response, that is one action item). If an action item relates to an upcoming meeting, call it out explicitly ("Before your 1:1 with X at HH:MM..."). Aim for 3–6 prioritised action items.

EMAIL HIGHLIGHTS: A few important informational items that don't require immediate action but are worth knowing. Do not re-list anything already in Action Items.

SCHEDULE: List today's meetings. For each, write one focused sentence of prep context drawn from related emails, the meeting description, or attendee history. Mention any deliverable or preparation the user should complete beforehand.

Be selective. Skip routine notifications, automated messages, and low-urgency FYI emails. Do not enumerate emails one-by-one — synthesise threads into insights and actions.`,
  },
  {
    label:     'Detailed',
    maxTokens: 5000,
    instruction: 'Think like a senior executive assistant. Analyse important email threads in depth, synthesise related emails into coherent action items (never list the same thread as multiple items), write thorough meeting prep notes (agenda, attendees, relevant email context, what to prepare), and flag anything needing follow-up. Be analytical, not just descriptive.',
  },
  {
    label:     'In-Depth',
    maxTokens: 7000,
    instruction: 'Be comprehensive and analytical. Synthesise all significant email threads into clear action items and themes, write detailed meeting briefs with full prep context drawn from related emails, identify patterns and trends across communications, and surface items that might be easy to overlook. Connect the dots across conversations.',
  },
];

function fmt(iso) {
  if (!iso) return '';
  // Append Z if no timezone indicator — Graph returns UTC datetimes without the Z suffix
  const normalized = /[Z+]/.test(iso) ? iso : iso + 'Z';
  return new Date(normalized).toLocaleString('en-GB', {
    timeZone:  'Asia/Jerusalem',
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function buildOrgBlock(org) {
  if (!org) return '';
  const lines = [];
  if (org.manager) {
    lines.push(`Manager: ${org.manager.name}${org.manager.title ? ` (${org.manager.title})` : ''}${org.manager.email ? ` <${org.manager.email}>` : ''}`);
  }
  if (org.directReports.length) {
    const names = org.directReports
      .map(r => `${r.name}${r.title ? ` (${r.title})` : ''}${r.email ? ` <${r.email}>` : ''}`)
      .join('\n  - ');
    lines.push(`Direct reports:\n  - ${names}`);
  }
  return lines.length
    ? `\n## ORG CONTEXT — use this to identify and prioritise communications from key people\n${lines.join('\n')}\n`
    : '';
}

function buildPrompt(user, prefs, data) {
  const level     = COMPLEXITY[prefs.reportComplexity ?? 1];
  const firstName = (user.display_name || user.email || '').split(' ')[0] || 'there';
  const now       = new Date();
  const today     = now.toLocaleDateString('en-IL', {
    timeZone: 'Asia/Jerusalem',
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  });
  const hourJerusalem = parseInt(now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', hour12: false }), 10);
  const timeGreeting  = hourJerusalem < 12 ? 'Good morning' : hourJerusalem < 17 ? 'Good afternoon' : 'Good evening';

  // Server-side subfolder exclusion: if the user's custom instructions indicate
  // they want inbox subfolders excluded, filter them before sending to Claude.
  // This is more reliable than asking Claude to filter.
  const excludeSubfolders = !!prefs.customInstructions &&
    /exclude.*subfolder|subfolder.*exclude|only\s+(the\s+)?inbox\s+(itself|only)|inbox\s+itself\s+is\s+relevant/i
      .test(prefs.customInstructions);

  let emails = data.emails;
  let excludedFolderSummary = '';
  if (excludeSubfolders) {
    const excluded = data.emails.filter(e => e.folder && e.folder.startsWith('Inbox/'));
    emails = data.emails.filter(e => !e.folder || !e.folder.startsWith('Inbox/'));
    if (excluded.length > 0) {
      // Group by folder name and count unread
      const byFolder = {};
      for (const e of excluded) {
        if (!byFolder[e.folder]) byFolder[e.folder] = { total: 0, unread: 0 };
        byFolder[e.folder].total++;
        if (!e.isRead) byFolder[e.folder].unread++;
      }
      const notes = Object.entries(byFolder)
        .filter(([, v]) => v.unread > 0)
        .map(([f, v]) => `${f}: ${v.unread} unread of ${v.total}`);
      if (notes.length > 0) {
        excludedFolderSummary = `\n### EXCLUDED SUBFOLDERS (per user settings — do not include in main sections)\n` +
          notes.map(n => `- ${n}`).join('\n') +
          `\nMention these briefly at the end as a note if any have unread messages.`;
      }
    }
  }

  const sections = [];

  if (emails.length) {
    const lines = emails.map(e => {
      const flags = [
        e.folder || '',
        e.isRead ? '' : 'UNREAD',
        e.importance === 'high' ? 'HIGH PRIORITY' : '',
        e.hasAttachments ? 'has attachment' : '',
      ].filter(Boolean).join(' · ');
      return `- [${flags}] "${e.subject}" from ${e.from} (${fmt(e.received)})\n  ${e.preview}`;
    }).join('\n');
    sections.push(`### EMAILS — ${emails.length} messages, last ${prefs.lookbackDays} days\n${lines}${excludedFolderSummary}`);
  }

  if (data.calendar.length) {
    // Cap to events from 2 days ago onward (max 60) — distant past meetings waste tokens
    const twoDaysAgo = Date.now() - 2 * 86400000;
    const calEvents  = data.calendar
      .filter(e => !e.start || new Date(e.start).getTime() >= twoDaysAgo)
      .slice(0, 60);
    const lines = calEvents.map(e => {
      const when = e.isAllDay
        ? `${fmt(e.start).split(',')[0]} (all day)`
        : `${fmt(e.start)} → ${fmt(e.end)}`;
      const with_ = e.attendees.length ? ` · with ${e.attendees.slice(0, 5).join(', ')}` : '';
      const loc   = e.location ? ` · ${e.location}` : '';
      const desc  = e.preview ? `\n  Description: ${e.preview}` : '';
      return `- ${when}: "${e.subject}"${with_}${loc}${desc}`;
    }).join('\n');
    sections.push(`### CALENDAR — ${calEvents.length} events\n${lines}`);
  }

  if (data.chats.length) {
    const lines = data.chats.slice(0, 30).map(m =>
      `- [${fmt(m.sent)}] ${m.chatTopic} — from ${m.from}${m.to ? ` to ${m.to}` : ''}: ${m.body}`
    ).join('\n');
    sections.push(`### TEAMS CHATS — ${data.chats.length} messages\n${lines}`);
  }

  if (data.transcripts.length) {
    const parts = data.transcripts.map(t =>
      `Meeting: "${t.subject}" (${fmt(t.startTime)}) [user-response: ${t.userResponse || 'none'}]\n${t.content.substring(0, 1500)}`
    ).join('\n\n');
    sections.push(`### MEETING TRANSCRIPTS — ${data.transcripts.length}\n${parts}`);
  }

  const dataBlock   = sections.length ? sections.join('\n\n') : 'No data available for the selected sources and time range.';
  const orgBlock    = buildOrgBlock(data.org);
  const customBlock = prefs.customInstructions
    ? `\n## CUSTOM INSTRUCTIONS\n${prefs.customInstructions}`
    : '';

  return `You are KBrief, an AI assistant generating personalized daily briefings for KramerAV employees.

Today is ${today}. This briefing is for ${user.display_name || user.email}.
${orgBlock}
## EMAIL FOLDER LABELS
Each email is tagged: [Inbox] = top-level inbox, [Inbox/FolderName] = inbox subfolder, [Sent Items] = sent mail, [other folder] = other.
Subfolder filtering has already been applied server-side per the user's settings. Only include emails shown in the DATA section. If an EXCLUDED SUBFOLDERS block appears, mention it briefly at the very end as a single note line.

## DATA
${dataBlock}
${customBlock}

## TASK
Generate a personal briefing for ${firstName}.

${level.instruction}

Use markdown. Include only sections where there is relevant data. Write them IN THIS ORDER:
- Start with exactly this as an H1 heading: # ${timeGreeting}, ${firstName}
- **Action Items** — synthesised tasks and replies needed; group related emails into single items; connect to meetings where relevant
- **Email Highlights** — important informational items only; skip anything already covered in Action Items
- **Today's Schedule** — today's meetings only; include a focused prep note per meeting drawn from emails, descriptions, and attendee history
- **Meeting Insights** — if transcript data is present, summarise key decisions, action items, and discussion points from each transcript
- **Upcoming This Week** — meetings beyond today within the briefing window; one prep note per meeting where relevant
- **Team Conversations** — if Teams chat data is present

Critical rules:
- Never describe the same email thread as multiple separate items — synthesise into one
- If preparing for a meeting requires an action from email, say so in Action Items
- Emails and messages from the user's manager or direct reports should be treated as higher priority — flag them clearly when relevant
- When a known person from the ORG CONTEXT appears in the data, use their name and role naturally (e.g. "your manager Sarah" or "your report John")
- Be factual. Do not invent information not present in the data
- **Meeting attendance language**: each transcript includes a [user-response: ...] tag. If the response is 'accepted' or 'organizer', you may say "you attended". For any other response (tentativelyAccepted, notResponded, none, etc.), use neutral language: "a transcript from this meeting shows..." — never assume attendance without confirmation
- **If transcript data is present, the Meeting Insights section is mandatory and must always be written in full** — do not skip, abbreviate, or omit it regardless of brief length or complexity level`;
}

async function generateBrief(userId, entraOid, prefs) {
  const client    = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const level     = COMPLEXITY[prefs.reportComplexity ?? 1];
  const scope     = Array.isArray(prefs.dataScope)
    ? prefs.dataScope
    : (prefs.dataScope || 'mailbox,calendar,teams,transcripts').split(',');

  // Fetch all requested data sources in parallel — org context always fetched
  const [emailsR, calendarR, chatsR, transcriptsR, orgR] = await Promise.allSettled([
    scope.includes('mailbox')     ? graph.getEmails(entraOid, prefs.lookbackDays)             : Promise.resolve([]),
    scope.includes('calendar')    ? graph.getCalendarEvents(entraOid, prefs.lookbackDays)     : Promise.resolve([]),
    scope.includes('teams')       ? graph.getTeamsChats(entraOid, prefs.lookbackDays)         : Promise.resolve([]),
    scope.includes('transcripts') ? graph.getMeetingTranscripts(entraOid, prefs.lookbackDays) : Promise.resolve([]),
    graph.getOrgContext(entraOid),
  ]);

  const fetchErrors = {};
  if (emailsR.status      === 'rejected') { fetchErrors.emails      = emailsR.reason?.message;      console.error('[brief] emails:',      emailsR.reason?.message); }
  if (calendarR.status    === 'rejected') { fetchErrors.calendar    = calendarR.reason?.message;    console.error('[brief] calendar:',    calendarR.reason?.message); }
  if (chatsR.status       === 'rejected') { fetchErrors.chats       = chatsR.reason?.message;       console.error('[brief] chats:',       chatsR.reason?.message); }
  if (transcriptsR.status === 'rejected') { fetchErrors.transcripts = transcriptsR.reason?.message; console.error('[brief] transcripts:', transcriptsR.reason?.message); }
  if (orgR.status         === 'rejected') { console.error('[brief] org:', orgR.reason?.message); }

  const data = {
    emails:      emailsR.status      === 'fulfilled' ? emailsR.value      : [],
    calendar:    calendarR.status    === 'fulfilled' ? calendarR.value    : [],
    chats:       chatsR.status       === 'fulfilled' ? chatsR.value       : [],
    transcripts: transcriptsR.status === 'fulfilled' ? transcriptsR.value : [],
    org:         orgR.status         === 'fulfilled' ? orgR.value         : null,
  };

  const userRow = db.prepare('SELECT email, display_name FROM users WHERE id = ?').get(userId);
  const prompt  = buildPrompt(userRow, prefs, data);

  // Guarantee space for all transcripts regardless of complexity preference.
  // Each transcript gets an additional 700-token budget above the base level.
  const maxTokens = level.maxTokens + data.transcripts.length * 700;

  const response = await client.messages.create({
    model:      'claude-sonnet-4-6',
    max_tokens: maxTokens,
    messages:   [{ role: 'user', content: prompt }],
  });

  const brief        = response.content[0]?.text || '';
  const inputTokens  = response.usage?.input_tokens  || 0;
  const outputTokens = response.usage?.output_tokens || 0;

  db.prepare(`
    INSERT INTO token_usage (user_id, run_at, input_tokens, output_tokens)
    VALUES (?, CURRENT_TIMESTAMP, ?, ?)
  `).run(userId, inputTokens, outputTokens);

  return {
    brief,
    dataFetched: {
      emails:      data.emails.length,
      calendar:    data.calendar.length,
      chats:       data.chats.length,
      transcripts: data.transcripts.length,
    },
    fetchErrors: Object.keys(fetchErrors).length ? fetchErrors : undefined,
    tokens: { input: inputTokens, output: outputTokens },
  };
}

module.exports = { generateBrief };
