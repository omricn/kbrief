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
  const select = 'subject,from,receivedDateTime,bodyPreview,importance,isRead,hasAttachments,parentFolderId';
  const since  = new Date(Date.now() - lookbackDays * 86400000).toISOString();
  const filter = encodeURIComponent(`receivedDateTime ge ${since}`);

  // Paginate up to 3 pages of 250 (750 max) so heavy inboxes get adequate coverage,
  // then cap at 500 before sending to Claude to keep token cost sane.
  const MAX_PAGES = 3;
  const PAGE_SIZE = 250;
  const CLAUDE_CAP = 500;
  let allMessages = [];
  let nextUrl = `/users/${entraOid}/messages?$filter=${filter}&$select=${select}&$top=${PAGE_SIZE}&$orderby=receivedDateTime%20desc`;
  for (let page = 0; page < MAX_PAGES && nextUrl; page++) {
    const pageData = await graphGet(nextUrl, token);
    allMessages = allMessages.concat(pageData.value || []);
    nextUrl = pageData['@odata.nextLink'] || null;
    if (allMessages.length >= CLAUDE_CAP) break;
  }
  allMessages = allMessages.slice(0, CLAUDE_CAP);

  const [inboxFolder, sentFolder, inboxChildren, deletedFolder] = await Promise.all([
    graphGet(`/users/${entraOid}/mailFolders/inbox?$select=id`, token),
    graphGet(`/users/${entraOid}/mailFolders/sentItems?$select=id`, token),
    graphGet(`/users/${entraOid}/mailFolders/inbox/childFolders?$select=id,displayName&$top=100`, token).catch(() => ({ value: [] })),
    graphGet(`/users/${entraOid}/mailFolders/deleteditems?$select=id`, token).catch(() => null),
  ]);

  const inboxId   = inboxFolder?.id;
  const sentId    = sentFolder?.id;
  const deletedId = deletedFolder?.id;
  const childMap  = Object.fromEntries((inboxChildren?.value || []).map(f => [f.id, f.displayName]));

  return allMessages
    .filter(m => !deletedId || m.parentFolderId !== deletedId)
    .map(m => {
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

  // Resolve display names for 1:1 chats so the AI knows who the conversation is with
  const chatTopicCache = {};
  async function resolveOneOnOneTopic(chatId) {
    if (chatTopicCache[chatId]) return chatTopicCache[chatId];
    try {
      const members = await graphGet(`/chats/${chatId}/members?$select=displayName,userId`, token);
      const other = (members.value || []).find(m => m.userId !== entraOid);
      const name = other?.displayName || 'Direct message';
      chatTopicCache[chatId] = name;
      return name;
    } catch (_) { return 'Direct message'; }
  }

  const messages = [];
  for (const chat of chats.slice(0, 12)) {
    try {
      const msgsData = await graphGet(`/chats/${chat.id}/messages?$top=20`, token);
      const recent = (msgsData.value || []).filter(
        m => m.createdDateTime >= since && m.messageType === 'message'
      );
      if (!recent.length) continue;

      let chatTopic = chat.topic;
      if (!chatTopic) {
        chatTopic = chat.chatType === 'oneOnOne'
          ? await resolveOneOnOneTopic(chat.id)
          : 'Group chat';
      }

      for (const m of recent) {
        const body = (m.body?.content || '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (!body) continue;
        messages.push({
          chatTopic,
          chatType: chat.chatType || 'unknown',
          sender:   m.from?.user?.displayName || 'Unknown',
          body:     body.substring(0, 300),
          sent:     m.createdDateTime,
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
  const until = new Date(Date.now() + 86400000).toISOString(); // include today

  try {
    // Use calendarView so we catch meetings the user attended (not just organized)
    const calData = await graphGet(
      `/users/${entraOid}/calendarView?startDateTime=${since}&endDateTime=${until}&$select=subject,start,onlineMeeting,onlineMeetingUrl,isOnlineMeeting&$top=20`,
      token
    );
    const calEvents = (calData.value || []).filter(
      e => e.onlineMeeting?.joinUrl || e.onlineMeetingUrl
    );
    console.log(`[transcripts] ${calData.value?.length ?? 0} calendar events, ${calEvents.length} with join URL`);

    const transcripts = [];

    for (const event of calEvents.slice(0, 10)) {
      const joinUrl = event.onlineMeeting?.joinUrl || event.onlineMeetingUrl;
      if (!joinUrl) continue;
      try {
        // Use $filter=joinWebUrl eq '...' — more reliable than the key-selector
        // syntax which can break when the URL contains already-encoded % characters.
        const filterVal = joinUrl.replace(/'/g, "''");
        const meetData = await graphGet(
          `/users/${entraOid}/onlineMeetings?$filter=joinWebUrl eq '${filterVal}'`,
          token
        );
        const meetingId = meetData.value?.[0]?.id;
        if (!meetingId) {
          console.log(`[transcripts] no meeting found for "${event.subject}"`);
          continue;
        }

        const tData = await graphGet(
          `/users/${entraOid}/onlineMeetings/${meetingId}/transcripts?$top=10`,
          token
        );
        // For recurring meetings the same joinUrl covers all occurrences, so filter
        // transcripts to only those created within 24h after this specific event's start.
        const eventStart = event.start?.dateTime ? new Date(event.start.dateTime).getTime() : null;
        const relevantTranscripts = (tData.value || []).filter(t => {
          if (!eventStart || !t.createdDateTime) return true;
          const created = new Date(t.createdDateTime).getTime();
          return created >= eventStart && created <= eventStart + 2 * 86400000;
        });
        console.log(`[transcripts] "${event.subject}": ${tData.value?.length ?? 0} total, ${relevantTranscripts.length} for this occurrence`);
        for (const t of relevantTranscripts.slice(0, 2)) {
          try {
            const res = await fetch(
              `${GRAPH}/users/${entraOid}/onlineMeetings/${meetingId}/transcripts/${t.id}/content?$format=text/vtt`,
              { headers: { Authorization: `Bearer ${token}` } }
            );
            if (!res.ok) { console.log(`[transcripts] content fetch ${res.status} for "${event.subject}"`); continue; }
            const vtt = await res.text();
            const text = vtt
              .split('\n')
              .filter(l => l && !l.startsWith('WEBVTT') && !l.match(/^\d{2}:\d{2}/) && !l.match(/^NOTE/))
              .join(' ')
              .replace(/\s+/g, ' ')
              .trim()
              .substring(0, 3000);
            if (text.length > 80) {
              transcripts.push({
                subject:   event.subject || '(untitled)',
                startTime: event.start?.dateTime || '',
                content:   text,
              });
            }
          } catch (e) { console.log(`[transcripts] content error for "${event.subject}":`, e.message); }
        }
      } catch (e) { console.log(`[transcripts] meeting lookup error for "${event.subject}":`, e.message); }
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
