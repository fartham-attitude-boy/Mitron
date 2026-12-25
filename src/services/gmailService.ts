import { clearAccessToken, getAccessToken } from '../firebase';

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  snippet: string;
  unread: boolean;
  labelIds: string[];
}

export interface GmailMessageDetail extends GmailMessageSummary {
  bodyText: string;
  messageIdHeader?: string;
}

export class GmailAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GmailAuthError';
  }
}

async function gmailFetch(path: string, init?: RequestInit) {
  const token = await getAccessToken();
  if (!token) {
    throw new GmailAuthError('Connect your Google account with Gmail access to load Study Mail.');
  }

  const res = await fetch(`${GMAIL_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401 || res.status === 403) {
    const errData = await res.json().catch(() => ({}));
    const rawMsg: string = errData?.error?.message || '';
    const reason: string = errData?.error?.errors?.[0]?.reason || '';

    if (res.status === 401) {
      clearAccessToken();
      throw new GmailAuthError('Your Gmail session expired. Please reconnect with Google.');
    }

    if (/accessNotConfigured|has not been used|disabled/i.test(`${reason} ${rawMsg}`)) {
      throw new GmailAuthError(
        'The Gmail API is not enabled for this Google Cloud project yet. Enable Gmail API in Google Cloud Console, then reconnect.'
      );
    }

    if (/insufficient|scope|permission/i.test(`${reason} ${rawMsg}`)) {
      clearAccessToken();
      throw new GmailAuthError(
        'Gmail permissions are missing. Tap "Connect Gmail with Google" and make sure all Gmail checkboxes are checked.'
      );
    }

    clearAccessToken();
    throw new GmailAuthError(rawMsg || 'Gmail permission expired or missing. Please reconnect with Google.');
  }

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData?.error?.message || `Gmail request failed (${res.status}).`);
  }

  return res.json();
}

function getHeader(headers: Array<{ name: string; value: string }> | undefined, name: string): string {
  if (!headers) return '';
  const match = headers.find((h) => h.name.toLowerCase() === name.toLowerCase());
  return match?.value ?? '';
}

export function extractSenderEmail(fromHeader: string): string {
  const angleMatch = fromHeader.match(/<([^>]+)>/);
  if (angleMatch?.[1]) return angleMatch[1].trim();
  const emailMatch = fromHeader.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return emailMatch?.[0] ?? '';
}

function decodeBase64Url(data: string): string {
  try {
    const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    const binary = atob(normalized + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function encodeBase64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function encodeBase64Url(input: string): string {
  return encodeBase64(input).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Encodes non-ASCII subject headers using RFC 2047 UTF-8 Base64 so bullets,
 * Hindi Devanagari, and emojis send cleanly via Gmail API.
 */
function encodeMimeHeader(value: string): string {
  const cleaned = value.replace(/[\r\n]+/g, ' ').trim();
  if (/^[\x20-\x7E]*$/.test(cleaned)) {
    return cleaned;
  }
  return `=?UTF-8?B?${encodeBase64(cleaned)}?=`;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code) => {
      const num = Number(code);
      return Number.isFinite(num) ? String.fromCharCode(num) : '';
    });
}

function stripHtml(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|tr|li|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

interface GmailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
}

function findPartBody(payload: GmailPart | undefined, mimeType: string): string {
  if (!payload) return '';
  if (payload.mimeType === mimeType && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      const found = findPartBody(part, mimeType);
      if (found) return found;
    }
  }
  return '';
}

function extractBodyText(payload?: GmailPart): string {
  const plain = findPartBody(payload, 'text/plain');
  if (plain.trim()) return plain.trim();
  const html = findPartBody(payload, 'text/html');
  if (html.trim()) return stripHtml(html);
  return '';
}

function buildRawRfc2822(params: {
  to: string;
  subject: string;
  body: string;
  inReplyTo?: string;
}): string {
  const safeTo = params.to.replace(/[\r\n]+/g, ' ').trim();
  const encodedSubject = encodeMimeHeader(params.subject);
  const normalizedBody = params.body.replace(/\r?\n/g, '\r\n');
  const lines = [
    `To: ${safeTo}`,
    `Subject: ${encodedSubject}`,
    ...(params.inReplyTo ? [`In-Reply-To: ${params.inReplyTo}`, `References: ${params.inReplyTo}`] : []),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    encodeBase64(normalizedBody).replace(/(.{76})/g, '$1\r\n'),
  ];
  return encodeBase64Url(lines.join('\r\n'));
}

export async function listGmailMessages(query = '', maxResults = 15): Promise<GmailMessageSummary[]> {
  const params = new URLSearchParams({ maxResults: String(maxResults) });
  if (query.trim()) {
    params.set('q', query.trim());
  }

  const listData = await gmailFetch(`/messages?${params.toString()}`);
  const ids: Array<{ id: string; threadId: string }> = listData.messages ?? [];
  if (ids.length === 0) return [];

  const settled = await Promise.allSettled(
    ids.map(async (item) => {
      const msg = await gmailFetch(
        `/messages/${encodeURIComponent(item.id)}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`
      );
      const headers = msg.payload?.headers ?? [];
      const labelIds: string[] = msg.labelIds ?? [];
      return {
        id: msg.id,
        threadId: msg.threadId,
        from: getHeader(headers, 'From') || 'Unknown Sender',
        to: getHeader(headers, 'To'),
        subject: getHeader(headers, 'Subject') || '(No Subject)',
        date: getHeader(headers, 'Date'),
        snippet: decodeHtmlEntities(msg.snippet || ''),
        unread: labelIds.includes('UNREAD'),
        labelIds,
      } satisfies GmailMessageSummary;
    })
  );

  // If every single metadata fetch failed due to auth error, surface it instead of showing an empty list
  const authFailure = settled.find(
    (r): r is PromiseRejectedResult => r.status === 'rejected' && r.reason instanceof GmailAuthError
  );
  if (authFailure) {
    throw authFailure.reason;
  }

  return settled
    .filter((r): r is PromiseFulfilledResult<GmailMessageSummary> => r.status === 'fulfilled')
    .map((r) => r.value);
}

export async function getGmailMessageDetail(messageId: string): Promise<GmailMessageDetail> {
  const msg = await gmailFetch(`/messages/${encodeURIComponent(messageId)}?format=full`);
  const headers = msg.payload?.headers ?? [];
  const labelIds: string[] = msg.labelIds ?? [];
  const bodyText = extractBodyText(msg.payload) || decodeHtmlEntities(msg.snippet || '');

  return {
    id: msg.id,
    threadId: msg.threadId,
    from: getHeader(headers, 'From') || 'Unknown Sender',
    to: getHeader(headers, 'To'),
    subject: getHeader(headers, 'Subject') || '(No Subject)',
    date: getHeader(headers, 'Date'),
    snippet: decodeHtmlEntities(msg.snippet || ''),
    unread: labelIds.includes('UNREAD'),
    labelIds,
    bodyText,
    messageIdHeader: getHeader(headers, 'Message-ID') || getHeader(headers, 'Message-Id') || undefined,
  };
}

export async function sendGmailMessage(params: {
  to: string;
  subject: string;
  body: string;
  threadId?: string;
  inReplyTo?: string;
}) {
  const raw = buildRawRfc2822({
    to: params.to,
    subject: params.subject,
    body: params.body,
    inReplyTo: params.inReplyTo,
  });
  return gmailFetch('/messages/send', {
    method: 'POST',
    body: JSON.stringify({
      raw,
      ...(params.threadId ? { threadId: params.threadId } : {}),
    }),
  });
}

export async function createGmailDraft(params: { to: string; subject: string; body: string }) {
  const raw = buildRawRfc2822(params);
  return gmailFetch('/drafts', {
    method: 'POST',
    body: JSON.stringify({ message: { raw } }),
  });
}

export async function trashGmailMessage(messageId: string) {
  return gmailFetch(`/messages/${encodeURIComponent(messageId)}/trash`, {
    method: 'POST',
  });
}

export async function markGmailRead(messageId: string) {
  return gmailFetch(`/messages/${encodeURIComponent(messageId)}/modify`, {
    method: 'POST',
    body: JSON.stringify({ removeLabelIds: ['UNREAD'] }),
  });
}
