'use strict';

const msal = require('@azure/msal-node');
const { msalConfig } = require('../authConfig');

const GRAPH = 'https://graph.microsoft.com/v1.0';

// Singleton CCA for client-credentials token acquisition (token cached in-memory by MSAL)
const _cca = new msal.ConfidentialClientApplication(msalConfig);

async function getAppToken() {
  const result = await _cca.acquireTokenByClientCredential({
    scopes: ['https://graph.microsoft.com/.default'],
  });
  if (!result?.accessToken) throw new Error('Graph: failed to acquire app token');
  return result.accessToken;
}

async function graphGet(path, token, timeoutMs = 15000) {
  const url = path.startsWith('http') ? path : `${GRAPH}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Graph ${res.status} ${path}: ${body.substring(0, 200)}`);
    }
    return res.json();
  } finally {
    clearTimeout(timer);
  }
}

// ── Emails ────────────────────────────────────────────────────────────────────

async function getEmails(entraOid, lookbackDays) {
  const token = await getAppToken();
  const since = new Date(Date.now() - lookbackDays * 86400000).toISOString();
  const select = 'subject,from,receivedDateTime,bodyPreview,importance,isRead,hasAttachments,parentFolderId';
  const filter = encodeURIComponent(`receivedDateTime ge ${since}`);

  // Fetch messages + folder structure so each email gets a clear folder label
  // Inbox subfolders are labeled "Inbox/FolderName" so Claude can act on
  // instructions like "exclude inbox subfolders" without needing folder names
  const [data, inboxFolder, sentFolder, inboxChildren] = await Promise.all([
    graphGet(`/users/${entraOid}/messages?$filter=${filter}&$select=${select}&$top=50&$orderby=receivedDateTime desc`, token),
    graphGet(`/users/${entraOid}/mailFolders/inbox?$select=id`, token),
    graphGet(`/users/${entraOid}/mailFolders/sentItems?$select=id`, token),
    graphGet(`/users/${entraOid}/mailFolders/inbox/childFolders?$select=id,displayName&$top=100`, token).catch(() => ({ value: [] })),
  ]);

  const inboxId    = inboxFolder?.id;
  const sentId     = sentFolder?.id;
  const childMap   = Object.fromEntries((inboxChildren?.value || []).map(f => [f.id, f.displayName]));

  return (data.value || []).map(m => {
    let folder;
    if (m.parentFolderId === inboxId)         folder = 'Inbox';
    else if (m.parentFolderId === sentId)     folder = 'Sent Items';
    else if (childMap[m.parentFolderId])      folder = `Inbox/${childMap[m.parentFolderId]}`;
    else                                      folder = 'other folder';

    return {
      subject:        m.subject || '(no subject)',
      from:           m.from?.emailAddress?.name || m.from?.emailAddress?.address || 'Unknown',
      received:       m.receivedDateTime,
      preview:        (m.bodyPreview || '').substring(0, 400),
      importance:     m.importance || 'normal',
      isRead:         m.isRead,
      hasAttachments: m.hasAttachments,
      folder,
    };
  });
}

// ── Calendar ──────────────────────────────────────────────────────────────────

async function getCalendarEvents(entraOid, lookbackDays) {
  const token = await getAppToken();
  const start = new Date(Date.now() - lookbackDays * 86400000).toISOString();
  const end   = new Date(Date.now() + 7 * 86400000).toISOString(); // include 7 days ahead
  const select = 'subject,start,end,organizer,attendees,location,isAllDay,bodyPreview,isCancelled';
  const path = `/users/${entraOid}/calendarView?startDateTime=${start}&endDateTime=${end}&$select=${select}&$top=50&$orderby=start/dateTime`;
  const data = await graphGet(path, token);
  return (data.value || [])
    .filter(e => !e.isCancelled)
    .map(e => ({
      subject:   e.subject || '(no title)',
      start:     e.start?.dateTime || '',
      end:       e.end?.dateTime   || '',
      isAllDay:  e.isAllDay || false,
      organizer: e.organizer?.emailAddress?.name || '',
      attendees: (e.attendees || [])
        .slice(0, 8)
        .map(a => a.emailAddress?.name || a.emailAddress?.address || '')
        .filter(Boolean),
      location:  e.location?.displayName || '',
      preview:   (e.bodyPreview || '').substring(0, 200),
    }));
}

// ── Teams chats ───────────────────────────────────────────────────────────────

async function getTeamsChats(entraOid, lookbackDays) {
  const token = await getAppToken();
  const since = new Date(Date.now() - lookbackDays * 86400000).toISOString();

  const chatsData = await graphGet(`/users/${entraOid}/chats?$top=20`, token);
  const chats = chatsData.value || [];

  const messages = [];
  for (const chat of chats.slice(0, 12)) {
    try {
      const msgsData = await graphGet(`/chats/${chat.id}/messages?$top=20`, token);
      const recent = (msgsData.value || []).filter(
        m => m.createdDateTime >= since && m.messageType === 'message'
      );
      for (const m of recent) {
        const body = (m.body?.content || '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (!body) continue;
        messages.push({
          chatTopic: chat.topic || (chat.chatType === 'oneOnOne' ? 'Direct message' : 'Group chat'),
          chatType:  chat.chatType || 'unknown',
          sender:    m.from?.user?.displayName || 'Unknown',
          body:      body.substring(0, 300),
          sent:      m.createdDateTime,
        });
      }
    } catch (_) { /* skip unreadable chats */ }
  }
  return messages;
}

// ── Meeting transcripts ───────────────────────────────────────────────────────

async function getMeetingTranscripts(entraOid, lookbackDays) {
  const token = await getAppToken();
  const since = new Date(Date.now() - lookbackDays * 86400000).toISOString();

  try {
    const meetData = await graphGet(
      `/users/${entraOid}/onlineMeetings?$filter=startDateTime ge ${since}&$top=10`,
      token
    );
    const meetings = meetData.value || [];
    const transcripts = [];

    for (const meeting of meetings) {
      try {
        const tData = await graphGet(
          `/users/${entraOid}/onlineMeetings/${meeting.id}/transcripts?$top=3`,
          token
        );
        for (const t of (tData.value || []).slice(0, 2)) {
          try {
            const res = await fetch(
              `${GRAPH}/users/${entraOid}/onlineMeetings/${meeting.id}/transcripts/${t.id}/content?$format=text/vtt`,
              { headers: { Authorization: `Bearer ${token}` } }
            );
            if (!res.ok) continue;
            const vtt = await res.text();
            // Strip VTT header and timestamps → plain text
            const text = vtt
              .split('\n')
              .filter(l => l && !l.startsWith('WEBVTT') && !l.match(/^\d{2}:\d{2}/) && !l.match(/^NOTE/))
              .join(' ')
              .replace(/\s+/g, ' ')
              .trim()
              .substring(0, 3000);
            if (text.length > 80) {
              transcripts.push({
                subject:   meeting.subject || '(untitled)',
                startTime: meeting.startDateTime,
                content:   text,
              });
            }
          } catch (_) {}
        }
      } catch (_) {}
    }
    return transcripts;
  } catch (_) {
    return [];
  }
}

async function graphPost(path, token, body, timeoutMs = 30000) {
  const url = path.startsWith('http') ? path : `${GRAPH}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      const respBody = await res.text().catch(() => '');
      throw new Error(`Graph POST ${res.status} ${path}: ${respBody.substring(0, 300)}`);
    }
    if (res.status === 204) return null;
    return res.json().catch(() => null);
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { getEmails, getCalendarEvents, getTeamsChats, getMeetingTranscripts, getAppToken, graphGet, graphPost };
