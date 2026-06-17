'use strict';

const { getAppToken, graphGet, graphPost } = require('./graphService');

const KBRIEF_APP_ID = process.env.AZURE_CLIENT_ID;

// ── Utilities ─────────────────────────────────────────────────────────────────

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// ── Inline markdown → HTML ────────────────────────────────────────────────────

function renderBlock(md) {
  let out = (md || '').trim();
  if (!out) return '';

  // Markdown tables — bordered cells matching older brief style
  out = out.replace(/\|(.+)\|\n\|[-| :]+\|\n((?:\|.+\|\n?)*)/g, (_, hRow, bRows) => {
    const ths = hRow.split('|').filter(Boolean)
      .map(h => `<th style="padding:6px 10px;border:1px solid #ccc;background:#f5f5f5;text-align:left">${h.trim()}</th>`)
      .join('');
    const rows = bRows.trim().split('\n').map(row =>
      `<tr>${row.split('|').filter(Boolean)
        .map(c => `<td style="padding:6px 10px;border:1px solid #ccc;vertical-align:top">${c.trim()}</td>`)
        .join('')}</tr>`
    ).join('');
    return `<table style="border-collapse:collapse;width:100%;margin:8px 0"><thead><tr>${ths}</tr></thead><tbody>${rows}</tbody></table>`;
  });

  // H3 subheadings
  out = out.replace(/^### (.+)$/gm,
    '<h3 style="margin:16px 0 4px;font-size:15px;color:#333">$1</h3>');

  // H1 — greeting (used as fallback if not stripped by buildEmailHtml)
  out = out.replace(/^# (.+)$/gm,
    '<p style="margin:8px 0;font-size:16px">$1</p>');

  // Bold + italic
  out = out.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*(.+?)\*/g,      '<em>$1</em>');

  // Horizontal rule
  out = out.replace(/^---+$/gm, '<hr style="border:none;border-top:1px solid #ddd;margin:12px 0">');

  // Blockquote
  out = out.replace(/^> (.+)$/gm,
    '<div style="margin:6px 0;padding:6px 12px;border-left:3px solid #8205B4;color:#555;font-style:italic">$1</div>');

  // Unordered lists — standard ul/li
  out = out.replace(/((?:^[-*] .+\n?)+)/gm, match => {
    const items = match.trim().split('\n').map(l => {
      const content = l.replace(/^[-*] /, '');
      return `<li style="margin:3px 0">${content}</li>`;
    }).join('');
    return `<ul style="margin:6px 0;padding-left:22px">${items}</ul>`;
  });

  // Paragraphs — split on double newlines
  const paras = out.split(/\n\n+/).filter(Boolean);
  return paras.map(p =>
    `<p style="margin:8px 0">${p.replace(/\n/g, '<br>')}</p>`
  ).join('');
}

// ── Markdown splitter: intro + H2 sections ────────────────────────────────────

function splitMd(md) {
  const parts = md.split(/^(?=## )/m);
  const intro = parts[0] || '';
  const sections = parts.slice(1).map(s => {
    const nl = s.indexOf('\n');
    return {
      title: s.slice(3, nl < 0 ? undefined : nl).trim(),
      body:  nl < 0 ? '' : s.slice(nl + 1),
    };
  });
  return { intro, sections };
}

// ── Email HTML builder — simple older structure ───────────────────────────────

function buildEmailHtml(briefText, dateLabel, timeLabel, stats) {
  const { intro, sections } = splitMd(briefText);

  // Extract H1 greeting line from intro (e.g. "# Good afternoon, Omri")
  let greeting = '';
  let introRest = intro;
  const greetMatch = intro.match(/^# (.+)$/m);
  if (greetMatch) {
    greeting = greetMatch[1];
    introRest = intro.replace(/^# .+\n?/m, '').trim();
  }

  const header = timeLabel
    ? `KBrief &middot; ${dateLabel} &middot; ${timeLabel}`
    : `KBrief &middot; ${dateLabel}`;

  const sectionHtml = sections.map(({ title, body }) =>
    `<hr style="border:none;border-top:1px solid #ddd;margin:20px 0">` +
    `<h2 style="margin:20px 0 6px;color:#8205B4;font-family:'Segoe UI',Arial,sans-serif">${esc(title)}</h2>` +
    renderBlock(body)
  ).join('\n');

  let statsLine = '';
  if (stats) {
    const parts = [];
    if (stats.emails)      parts.push(`${stats.emails} email${stats.emails !== 1 ? 's' : ''}`);
    if (stats.calendar)    parts.push(`${stats.calendar} calendar event${stats.calendar !== 1 ? 's' : ''}`);
    if (stats.chats)       parts.push(`${stats.chats} Teams message${stats.chats !== 1 ? 's' : ''}`);
    if (stats.transcripts) parts.push(`${stats.transcripts} transcript${stats.transcripts !== 1 ? 's' : ''}`);
    const window = stats.lookbackDays ? ` &mdash; last ${stats.lookbackDays} day${stats.lookbackDays !== 1 ? 's' : ''}` : '';
    if (parts.length) {
      statsLine = `<p style="margin:0 0 6px;font-size:12px;color:#aaa">Generated from ${parts.join(' &middot; ')}${window}</p>\n`;
    }
  }

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:'Segoe UI',Arial,sans-serif;font-size:14px;line-height:1.6;color:#222;max-width:800px;margin:0 auto;padding:20px">

<h1 style="margin:0 0 12px;color:#8205B4;font-family:'Segoe UI',Arial,sans-serif">${header}</h1>
${greeting ? `<p style="margin:8px 0">${esc(greeting)}</p>` : ''}
${introRest ? renderBlock(introRest) : ''}
${sectionHtml}

<hr style="border:none;border-top:1px solid #ddd;margin:24px 0 16px">
${statsLine}<p style="margin:0;font-size:12px;color:#aaa">
  Sent by KBrief &mdash;
  <a href="https://kbrief.kramerav.com" style="color:#8205B4;text-decoration:none">Manage preferences</a>
</p>

</body>
</html>`;
}

// ── Teams HTML builder — Teams strips block backgrounds; use border-left cards ─

function renderBlockDark(md) {
  return renderBlock(md)
    .replace(/color:#333/g,     'color:#e0e0e0')
    .replace(/color:#555/g,     'color:#bbb')
    .replace(/color:#ccc/g,     'color:#555')
    .replace(/background:#f5f5f5/g, 'background:#2a2a2a')
    .replace(/border-top:1px solid #ddd/g, 'border-top:1px solid #555');
}

function buildTeamsHtml(briefText) {
  const { intro, sections } = splitMd(briefText);
  const parts = [];

  if (intro.trim()) {
    parts.push(`<div style="margin-bottom:12px">${renderBlockDark(intro)}</div>`);
  }

  for (const { title, body } of sections) {
    parts.push(
      `<div style="margin:14px 0 4px;padding:8px 12px;background:rgba(130,5,180,0.25);border-left:3px solid #8205B4;border-radius:0 4px 4px 0">` +
        `<span style="font-size:12px;font-weight:700;color:#c97ff7;text-transform:uppercase;letter-spacing:0.7px">${esc(title)}</span>` +
      `</div>` +
      `<div style="padding-left:15px;margin-bottom:6px">${renderBlockDark(body)}</div>`
    );
  }

  parts.push(
    `<p style="margin-top:14px;font-size:11px;color:#888">` +
      `Sent by KBrief · <a href="https://kbrief.kramerav.com" style="color:#c97ff7;text-decoration:none">Manage preferences</a>` +
    `</p>`
  );

  return `<div style="font-family:'Segoe UI',Arial,sans-serif;font-size:13px;line-height:1.5;color:#e0e0e0">${parts.join('\n')}</div>`;
}

// ── Teams DM delivery ─────────────────────────────────────────────────────────

async function getBotFrameworkToken() {
  const params = new URLSearchParams({
    grant_type:    'client_credentials',
    client_id:     process.env.AZURE_CLIENT_ID,
    client_secret: process.env.AZURE_CLIENT_SECRET,
    scope:         'https://api.botframework.com/.default',
  });
  const res = await fetch(
    `https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID}/oauth2/v2.0/token`,
    { method: 'POST', body: params }
  );
  const data = await res.json();
  if (!data.access_token) throw new Error(`Bot Framework token failed: ${JSON.stringify(data)}`);
  return data.access_token;
}

async function ensureKBriefInstalled(entraOid, graphToken, appId) {
  const installations = await graphGet(
    `/users/${entraOid}/teamwork/installedApps?$expand=teamsApp`,
    graphToken
  );
  const allApps = installations.value || [];
  console.log(`[teams] user ${entraOid} has ${allApps.length} installed apps`);

  let installation = allApps.find(a =>
    a.teamsApp?.externalId === appId || a.teamsApp?.id === appId
  );

  if (!installation) {
    console.log(`[teams] KBrief not installed — looking up catalog app ID...`);
    const catalog = await graphGet(
      `/appCatalogs/teamsApps?$filter=externalId eq '${appId}'&$select=id,displayName`,
      graphToken
    );
    const catalogApp = catalog.value?.[0];
    if (!catalogApp) throw new Error(`KBrief not found in Teams catalog (externalId=${appId})`);

    console.log(`[teams] installing KBrief (catalogId=${catalogApp.id}) for user ${entraOid}...`);
    await graphPost(
      `/users/${entraOid}/teamwork/installedApps`,
      graphToken,
      { 'teamsApp@odata.bind': `https://graph.microsoft.com/v1.0/appCatalogs/teamsApps/${catalogApp.id}` }
    );

    const updated = await graphGet(
      `/users/${entraOid}/teamwork/installedApps?$expand=teamsApp`,
      graphToken
    );
    installation = (updated.value || []).find(a =>
      a.teamsApp?.externalId === appId || a.teamsApp?.id === appId
    );
    if (!installation) throw new Error('KBrief install succeeded but not visible in installedApps');
    console.log(`[teams] KBrief installed successfully`);
  }

  return installation;
}

async function sendTeamsDM(entraOid, briefText) {
  const appId    = KBRIEF_APP_ID;
  const tenantId = process.env.AZURE_TENANT_ID;
  if (!appId)    throw new Error('AZURE_CLIENT_ID not set');
  if (!tenantId) throw new Error('AZURE_TENANT_ID not set');

  // Ensure the app is installed (uses Graph API)
  const graphToken   = await getAppToken();
  const installation = await ensureKBriefInstalled(entraOid, graphToken, appId);

  // Look up stored Bot Framework conversation reference (captured by /api/messages endpoint
  // when Teams sent the installationUpdate activity after the app was installed)
  const db  = require('../db');
  const ref = db.prepare('SELECT * FROM bot_conversations WHERE aad_object_id = ?').get(entraOid);

  let conversationId, serviceUrl;

  if (ref) {
    conversationId = ref.conversation_id;
    serviceUrl     = ref.service_url.endsWith('/') ? ref.service_url : ref.service_url + '/';
    console.log(`[teams] using stored conversation ref: ${conversationId} @ ${serviceUrl}`);
  } else {
    // Fallback: derive from Graph chat ID — Teams personal bot chats use the
    // same 19:..._...@unq.gbl.spaces format as Bot Framework conversation IDs
    const chatData = await graphGet(
      `/users/${entraOid}/teamwork/installedApps/${installation.id}/chat`,
      graphToken
    );
    conversationId = chatData.id;
    serviceUrl     = 'https://smba.trafficmanager.net/teams/';
    if (!conversationId) throw new Error('Could not get Teams bot chat ID and no stored conversation ref');
    console.log(`[teams] fallback: using Graph chat ID as conversation: ${conversationId}`);
  }

  const botToken = await getBotFrameworkToken();
  const msgRes   = await fetch(`${serviceUrl}v3/conversations/${encodeURIComponent(conversationId)}/activities`, {
    method:  'POST',
    headers: { Authorization: `Bearer ${botToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type:       'message',
      text:       buildTeamsHtml(briefText),
      textFormat: 'xml',
    }),
  });
  if (!msgRes.ok) {
    const errBody = await msgRes.text();
    throw new Error(`Bot Framework send message ${msgRes.status}: ${errBody.substring(0, 300)}`);
  }
  console.log(`[teams] message sent successfully`);

  // Conversation lifecycle — D-02: open new conversation, close old one atomically
  try {
    const user = db.prepare('SELECT id FROM users WHERE entra_oid = ?').get(entraOid);
    if (user) {
      const now = new Date().toISOString();
      // Build ConversationReference from bot_conversations row.
      // This ref will be updated by conversationService on the first incoming reply
      // if serviceUrl has rotated (RESEARCH.md Pitfall 2 mitigation).
      const convRef = {
        channelId:    'msteams',
        serviceUrl:   serviceUrl.endsWith('/') ? serviceUrl.slice(0, -1) : serviceUrl,
        conversation: {
          id:       conversationId,
          tenantId: process.env.AZURE_TENANT_ID,
        },
        bot: {
          id:   process.env.AZURE_CLIENT_ID,
          name: 'KBrief',
        },
        user: {
          aadObjectId: entraOid,
        },
      };

      db.transaction(() => {
        // Close any existing open conversation (Pitfall 3: prevents duplicate open rows)
        db.prepare('UPDATE conversations SET closed_at = ? WHERE user_id = ? AND closed_at IS NULL')
          .run(now, user.id);
        // Open new conversation with this brief
        db.prepare(`
          INSERT INTO conversations
            (user_id, teams_conversation_id, teams_conversation_ref, brief_text, opened_at, last_active_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(user.id, conversationId, JSON.stringify(convRef), briefText, now, now);
      })();

      console.log(`[teams] conversation opened for user ${user.id}`);
    }
  } catch (convErr) {
    // Log but do not rethrow — brief was delivered successfully; conversation tracking failure is non-fatal
    console.error('[teams] failed to manage conversation lifecycle:', convErr.message);
  }
}

// ── Email delivery ────────────────────────────────────────────────────────────

async function sendEmail(userEmail, displayName, briefText, stats) {
  const token = await getAppToken();
  const now = new Date();
  const dateLabel = now.toLocaleDateString('en-IL', {
    weekday: 'long', day: 'numeric', month: 'long',
    timeZone: 'Asia/Jerusalem',
  });
  const timeLabel = now.toLocaleTimeString('en-IL', {
    hour: '2-digit', minute: '2-digit', hour12: false,
    timeZone: 'Asia/Jerusalem',
  });

  await graphPost(`/users/kbrief@kramerav.com/sendMail`, token, {
    message: {
      subject:        `Your KBrief — ${dateLabel}`,
      body:           { contentType: 'HTML', content: buildEmailHtml(briefText, dateLabel, timeLabel, stats) },
      toRecipients:   [{ emailAddress: { address: userEmail, name: displayName || userEmail } }],
    },
  });
}

module.exports = { sendTeamsDM, sendEmail, getBotFrameworkToken };
