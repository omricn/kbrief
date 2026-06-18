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

  // Paginate calendarView — $top=50 silently truncates busy calendars.
  // $orderby is intentionally omitted: Graph calendarView returns events in
  // start order by default, and some tenants reject the parameter with a 400.
  const PAGE_SIZE = 100;
  let allEvents = [];
  let nextUrl = `/users/${entraOid}/calendarView?startDateTime=${start}&endDateTime=${end}&$select=${select}&$top=${PAGE_SIZE}`;
  for (let page = 0; page < 5 && nextUrl; page++) {
    const pageData = await graphGet(nextUrl, token);
    allEvents = allEvents.concat(pageData.value || []);
    nextUrl = pageData['@odata.nextLink'] || null;
  }
  const data = { value: allEvents };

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
        // Skip bot/application messages (e.g. KBrief delivery notifications)
        if (!m.from?.user) continue;

        const body = (m.body?.content || '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (!body) continue;

        const isMe = m.from.user.id === entraOid;
        const sender = isMe ? 'Me' : (m.from.user.displayName || 'Unknown');
        // For 1:1 chats, set recipient to the other person; for group chats use the topic
        const to = chat.chatType === 'oneOnOne' ? chatTopic : null;

        messages.push({
          chatType: chat.chatType || 'unknown',
          chatTopic,
          from:     sender,
          to,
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
    // Use calendarView so we catch meetings the user attended (not just organized).
    // Paginate — $top=20 silently truncates a 2-week window with many meetings.
    const CAL_SELECT = 'subject,start,organizer,onlineMeeting,onlineMeetingUrl,isOnlineMeeting,responseStatus';
    let allCalEvents = [];
    let nextCalUrl = `/users/${entraOid}/calendarView?startDateTime=${since}&endDateTime=${until}&$select=${CAL_SELECT}&$top=100`;
    for (let p = 0; p < 5 && nextCalUrl; p++) {
      const pageData = await graphGet(nextCalUrl, token);
      allCalEvents = allCalEvents.concat(pageData.value || []);
      nextCalUrl = pageData['@odata.nextLink'] || null;
    }

    // Log which online meetings are missing a joinUrl so we can diagnose exclusions
    const noJoinUrl = allCalEvents.filter(e => !e.onlineMeeting?.joinUrl && !e.onlineMeetingUrl && e.isOnlineMeeting);
    if (noJoinUrl.length) {
      console.log(`[transcripts] ${noJoinUrl.length} isOnlineMeeting events with NO joinUrl:`,
        noJoinUrl.map(e => `"${e.subject}" (${e.start?.dateTime})`).join(', '));
    }

    // Keep only online meetings, then sort most-recent first so we
    // prioritise newer meetings where transcripts are most likely to exist.
    const calEvents = allCalEvents
      .filter(e => e.onlineMeeting?.joinUrl || e.onlineMeetingUrl)
      .sort((a, b) => new Date(b.start?.dateTime || 0) - new Date(a.start?.dateTime || 0));

    console.log(`[transcripts] ${allCalEvents.length} calendar events, ${calEvents.length} with join URL, checking top ${Math.min(calEvents.length, 20)}`);

    const transcripts = [];

    // Look up meeting ID via joinWebUrl — try the briefed user first, then the organizer
    // (Graph only resolves this for the meeting organizer, so attendees must use the organizer's context)
    async function resolveMeetingId(joinUrl, organizerEmail) {
      const filterVal = joinUrl.replace(/'/g, "''");
      const candidates = [entraOid];

      // Teams join URLs embed the organizer's OID in the context param:
      // ?context={"Tid":"...","Oid":"<organizer-oid>"}
      // Use this OID (more reliable than the calendar email field).
      let organizerOid = null;
      try {
        const m = joinUrl.match(/[?&]context=([^&]+)/i);
        if (m) {
          const ctx = JSON.parse(decodeURIComponent(m[1]));
          if (ctx.Oid && ctx.Oid !== entraOid) organizerOid = ctx.Oid;
        }
      } catch (_) {}

      if (organizerOid) {
        candidates.push(organizerOid);
      } else if (organizerEmail && organizerEmail !== entraOid) {
        candidates.push(organizerEmail);
      }

      for (const userId of candidates) {
        try {
          const meetData = await graphGet(
            `/users/${userId}/onlineMeetings?$filter=joinWebUrl eq '${filterVal}'`,
            token
          );
          const id = meetData.value?.[0]?.id;
          if (id) return { meetingId: id, resolvedUserId: userId };
          console.log(`[transcripts] resolveMeeting empty result for userId=${userId}`);
        } catch (err) {
          console.log(`[transcripts] resolveMeeting error for userId=${userId}: ${err.message}`);
        }
      }
      return null;
    }

    for (const event of calEvents.slice(0, 20)) {
      const joinUrl = event.onlineMeeting?.joinUrl || event.onlineMeetingUrl;
      if (!joinUrl) continue;
      const organizerEmail = event.organizer?.emailAddress?.address;
      try {
        const resolved = await resolveMeetingId(joinUrl, organizerEmail);
        if (!resolved) {
          console.log(`[transcripts] no meeting found for "${event.subject}"`);
          continue;
        }
        const { meetingId, resolvedUserId } = resolved;
        console.log(`[transcripts] resolved "${event.subject}" via ${resolvedUserId === entraOid ? 'self' : organizerEmail}`);

        const tData = await graphGet(
          `/users/${resolvedUserId}/onlineMeetings/${meetingId}/transcripts?$top=10`,
          token
        );
        // For recurring meetings the same joinUrl covers all occurrences, so filter
        // transcripts to only those created within 48h after this specific event's start.
        const eventStart = event.start?.dateTime ? new Date(event.start.dateTime).getTime() : null;
        const relevantTranscripts = (tData.value || []).filter(t => {
          if (!eventStart || !t.createdDateTime) return true;
          const created = new Date(t.createdDateTime).getTime();
          return created >= eventStart && created <= eventStart + 2 * 86400000;
        });
        console.log(`[transcripts] "${event.subject}": ${tData.value?.length ?? 0} total transcripts, ` +
          `${relevantTranscripts.length} pass 48h filter (eventStart=${event.start?.dateTime}, ` +
          `transcriptTimes=${(tData.value || []).map(t => t.createdDateTime).join(', ') || 'none'})`);
        for (const t of relevantTranscripts.slice(0, 2)) {
          try {
            const res = await fetch(
              `${GRAPH}/users/${resolvedUserId}/onlineMeetings/${meetingId}/transcripts/${t.id}/content?$format=text/vtt`,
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
                subject:      event.subject || '(untitled)',
                startTime:    event.start?.dateTime || '',
                content:      text,
                userResponse: event.responseStatus?.response || 'none',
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

// ── Org hierarchy ─────────────────────────────────────────────────────────────

async function getOrgContext(entraOid) {
  const token  = await getAppToken();
  const select = 'id,displayName,jobTitle,mail';

  const [managerRes, reportsRes] = await Promise.allSettled([
    graphGet(`/users/${entraOid}/manager?$select=${select}`, token),
    graphGet(`/users/${entraOid}/directReports?$select=${select}`, token),
  ]);

  const manager = managerRes.status === 'fulfilled' ? {
    name:  managerRes.value.displayName || '',
    title: managerRes.value.jobTitle    || '',
    email: managerRes.value.mail        || '',
  } : null;

  const directReports = reportsRes.status === 'fulfilled'
    ? (reportsRes.value.value || []).map(r => ({
        name:  r.displayName || '',
        title: r.jobTitle    || '',
        email: r.mail        || '',
      }))
    : [];

  return { manager, directReports };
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

module.exports = { getEmails, getCalendarEvents, getTeamsChats, getMeetingTranscripts, getOrgContext, getAppToken, graphGet, graphPost };
