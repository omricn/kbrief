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

// ── Inline markdown → HTML (no H2; sections are split before calling this) ───

function renderBlock(md) {
  let out = (md || '').trim();
  if (!out) return '';

  // Markdown tables
  out = out.replace(/\|(.+)\|\n\|[-| :]+\|\n((?:\|.+\|\n?)*)/g, (_, hRow, bRows) => {
    const ths = hRow.split('|').filter(Boolean)
      .map(h => `<th style="padding:5px 10px;border:1px solid #e0e0e0;background:#f5f0ff;font-size:12px;text-align:left">${h.trim()}</th>`)
      .join('');
    const rows = bRows.trim().split('\n').map(row =>
      `<tr>${row.split('|').filter(Boolean)
        .map(c => `<td style="padding:5px 10px;border:1px solid #e0e0e0;font-size:12px">${c.trim()}</td>`)
        .join('')}</tr>`
    ).join('');
    return `<table style="border-collapse:collapse;width:100%;margin:8px 0"><thead><tr>${ths}</tr></thead><tbody>${rows}</tbody></table>`;
  });

  // H3 subheadings — uppercase small caps
  out = out.replace(/^### (.+)$/gm,
    '<div style="font-size:12px;font-weight:700;color:#8205B4;text-transform:uppercase;letter-spacing:0.8px;margin:16px 0 6px">$1</div>');

  // H1 greeting — large light-weight
  out = out.replace(/^# (.+)$/gm,
    '<div style="font-size:28px;font-weight:300;color:#1a1a1a;margin:0 0 4px;line-height:1.2">$1</div>');

  // Bold + italic
  out = out.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  out = out.replace(/\*\*(.+?)\*\*/g, '<strong style="color:#1a1a1a">$1</strong>');
  out = out.replace(/\*(.+?)\*/g, '<em>$1</em>');

  // Horizontal rule
  out = out.replace(/^---+$/gm, '<hr style="border:none;border-top:1px solid #eeeeee;margin:10px 0">');

  // Blockquote
  out = out.replace(/^> (.+)$/gm,
    '<div style="margin:6px 0;padding:7px 12px;border-left:3px solid #8205B4;background:#f9f5ff;color:#555;font-size:16px;font-style:italic">$1</div>');

  // Unordered lists — table-cell layout for purple bullets in all email clients
  out = out.replace(/((?:^- .+\n?)+)/gm, match => {
    const rows = match.trim().split('\n').map(l => {
      const content = l.replace(/^- /, '');
      return `<tr>` +
        `<td style="width:12px;padding:4px 8px 4px 0;vertical-align:top;color:#8205B4;font-size:18px;font-weight:bold;line-height:1.4">•</td>` +
        `<td style="padding:4px 0;font-size:17px;color:#2a2a2a;line-height:1.65"><span style="font-size:17px;color:#2a2a2a;line-height:1.65">${content}</span></td>` +
        `</tr>`;
    }).join('');
    return `<table cellpadding="0" cellspacing="0" style="font-size:17px;border-collapse:collapse;width:100%;margin:6px 0"><tbody>${rows}</tbody></table>`;
  });

  // Paragraphs — split on double newlines
  const paras = out.split(/\n\n+/).filter(Boolean);
  return paras.map(p =>
    `<p style="margin:0 0 10px;font-size:17px;color:#2a2a2a;line-height:1.65">${p.replace(/\n/g, '<br>')}</p>`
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

// ── Email HTML builder — table-based layout for Outlook compatibility ─────────

function buildEmailHtml(briefText, today) {
  const { intro, sections } = splitMd(briefText);

  const sectionCards = sections.map(({ title, body }) =>
    `<div style="margin-bottom:16px;border-radius:6px;overflow:hidden;border:1px solid #e0e0e0">` +
      `<div style="background:#8205B4;padding:10px 20px">` +
        `<span style="color:#fff;font-size:14px;font-weight:700;letter-spacing:0.4px;text-transform:uppercase">${esc(title)}</span>` +
      `</div>` +
      `<div style="background:#ffffff;padding:18px 20px;font-size:17px;color:#2a2a2a">` +
        renderBlock(body) +
      `</div>` +
    `</div>`
  ).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#ffffff;font-family:'Segoe UI',Arial,sans-serif">
<table role="presentation" cellpadding="0" cellspacing="0" width="100%">
<tr><td>

  <!-- Brand header -->
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
    <tr>
      <td style="background:#8205B4;padding:16px 28px">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td style="color:#ffffff;font-size:20px;font-weight:700;letter-spacing:0.5px">KBrief</td>
            <td align="right" style="color:rgba(255,255,255,0.75);font-size:14px">${today}</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>

  <!-- Greeting / intro -->
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
    <tr>
      <td style="background:#ffffff;padding:24px 28px 18px;border-bottom:2px solid #f0f0f0">
        ${renderBlock(intro)}
      </td>
    </tr>
  </table>

  <!-- Section cards -->
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
    <tr>
      <td style="background:#f6f6f6;padding:20px 28px 24px">
        ${sectionCards}
      </td>
    </tr>
  </table>

  <!-- Footer -->
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
    <tr>
      <td style="background:#f9f9f9;padding:12px 28px;border-top:1px solid #e8e8e8">
        <p style="margin:0;font-size:12px;color:#aaa">
          Sent by KBrief &mdash;
          <a href="https://kbrief.kramerav.com" style="color:#8205B4;text-decoration:none">Manage preferences</a>
        </p>
      </td>
    </tr>
  </table>

</td></tr>
</table>
</body>
</html>`;
}

// ── Teams HTML builder — Teams strips block backgrounds; use border-left cards ─

function buildTeamsHtml(briefText) {
  const { intro, sections } = splitMd(briefText);
  const parts = [];

  if (intro.trim()) {
    parts.push(`<div style="margin-bottom:12px">${renderBlock(intro)}</div>`);
  }

  for (const { title, body } of sections) {
    parts.push(
      `<div style="margin:14px 0 4px;padding:8px 12px;background:#f9f5ff;border-left:3px solid #8205B4;border-radius:0 4px 4px 0">` +
        `<span style="font-size:12px;font-weight:700;color:#8205B4;text-transform:uppercase;letter-spacing:0.7px">${esc(title)}</span>` +
      `</div>` +
      `<div style="padding-left:15px;margin-bottom:6px">${renderBlock(body)}</div>`
    );
  }

  parts.push(
    `<p style="margin-top:14px;font-size:11px;color:#aaa">` +
      `Sent by KBrief · <a href="https://kbrief.kramerav.com" style="color:#8205B4;text-decoration:none">Manage preferences</a>` +
    `</p>`
  );

  return `<div style="font-family:'Segoe UI',Arial,sans-serif;font-size:13px;line-height:1.5;color:#2a2a2a">${parts.join('\n')}</div>`;
}

// ── Teams DM delivery ─────────────────────────────────────────────────────────

async function sendTeamsDM(entraOid, briefText) {
  const token = await getAppToken();
  const appId = KBRIEF_APP_ID;
  if (!appId) throw new Error('AZURE_CLIENT_ID not set — cannot determine KBrief app ID');

  const installations = await graphGet(
    `/users/${entraOid}/teamwork/installedApps?$expand=teamsApp`,
    token
  );
  const allApps = installations.value || [];
  console.log(`[teams] user ${entraOid} has ${allApps.length} installed apps`);

  const installation = allApps.find(a =>
    a.teamsApp?.externalId === appId || a.teamsApp?.id === appId
  );
  if (!installation) {
    const ids = allApps.map(a => `${a.teamsApp?.displayName}(ext:${a.teamsApp?.externalId})`).join(', ');
    throw new Error(`KBrief app not found in user's Teams. Installed: [${ids}]`);
  }
  console.log(`[teams] found KBrief installation: ${installation.id}`);

  const chatData = await graphGet(
    `/users/${entraOid}/teamwork/installedApps/${installation.id}/chat`,
    token
  );
  const chatId = chatData.id;
  if (!chatId) throw new Error('Could not retrieve Teams chat ID for this user');

  await graphPost(`/chats/${chatId}/messages`, token, {
    body: { contentType: 'html', content: buildTeamsHtml(briefText) },
  });
}

// ── Email delivery ────────────────────────────────────────────────────────────

async function sendEmail(userEmail, displayName, briefText) {
  const token = await getAppToken();
  const today = new Date().toLocaleDateString('en-IL', {
    weekday: 'long', day: 'numeric', month: 'long',
    timeZone: 'Asia/Jerusalem',
  });

  await graphPost(`/users/kbrief@kramerav.com/sendMail`, token, {
    message: {
      subject:        `Your KBrief — ${today}`,
      body:           { contentType: 'HTML', content: buildEmailHtml(briefText, today) },
      toRecipients:   [{ emailAddress: { address: userEmail, name: displayName || userEmail } }],
    },
  });
}

module.exports = { sendTeamsDM, sendEmail };
