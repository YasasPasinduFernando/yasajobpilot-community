import { ImapConfig, InboundMessage } from '../../types';

export function parseImapHeaderLines(rawHeaders: string): Record<string, string> {
  const headers: Record<string, string> = {};
  const lines = rawHeaders.split(/\r?\n/);
  let currentKey = '';

  for (const line of lines) {
    if (line.startsWith(' ') || line.startsWith('\t')) {
      // Continuation line
      if (currentKey) {
        headers[currentKey] += ' ' + line.trim();
      }
    } else {
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        currentKey = line.slice(0, colonIdx).trim().toLowerCase();
        headers[currentKey] = line.slice(colonIdx + 1).trim();
      }
    }
  }

  return headers;
}

/**
 * Fetch recent incoming messages via Gmail IMAP
 * Uses Cloudflare TCP sockets with TLS over port 993, or mock transport in tests.
 */
export async function fetchRecentImapReplies(
  config: ImapConfig,
  _sinceMinutes: number = 30
): Promise<{ success: boolean; messages: InboundMessage[]; error?: string }> {
  // Validate configuration presence
  if (!config.user || !config.pass) {
    return {
      success: false,
      messages: [],
      error: 'IMAP_CONFIG_MISSING: GMAIL_ADDRESS or GMAIL_APP_PASSWORD is not configured.',
    };
  }

  // Local Mock Mode for offline tests
  if (config.mockMode || process.env.MOCK_MAIL_TRANSPORT === 'true') {
    return {
      success: true,
      messages: [],
    };
  }

  let socket: any = null;
  try {
    const { connect } = await import('cloudflare:sockets');
    // Connect directly with TLS enabled for port 993
    socket = connect(
      {
        hostname: config.host || 'imap.gmail.com',
        port: config.port || 993,
      },
      { secureTransport: 'on', allowHalfOpen: false }
    );

    const writer = socket.writable.getWriter();
    const reader = socket.readable.getReader();
    const decoder = new TextDecoder();
    const encoder = new TextEncoder();

    let tagCounter = 1;
    async function executeCommand(cmd: string): Promise<string> {
      const tag = `A${tagCounter++}`;
      await writer.write(encoder.encode(`${tag} ${cmd}\r\n`));

      let result = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done || !value) break;
        const chunk = decoder.decode(value);
        result += chunk;
        if (result.includes(`${tag} OK`) || result.includes(`${tag} NO`) || result.includes(`${tag} BAD`)) {
          break;
        }
      }
      return result;
    }

    // Read initial greeting
    const { value: greetingVal } = await reader.read();
    const greeting = decoder.decode(greetingVal);
    if (!greeting.includes('* OK')) {
      throw new Error(`Invalid IMAP greeting: ${greeting}`);
    }

    // LOGIN
    const loginRes = await executeCommand(`LOGIN "${config.user}" "${config.pass}"`);
    if (!loginRes.includes('OK')) {
      throw new Error(`IMAP login failed: ${loginRes}`);
    }

    // SELECT INBOX
    const selectRes = await executeCommand('SELECT INBOX');
    if (!selectRes.includes('OK')) {
      throw new Error(`IMAP select INBOX failed: ${selectRes}`);
    }

    // SEARCH UNSEEN
    const searchRes = await executeCommand('SEARCH UNSEEN');
    const uidsMatch = searchRes.match(/\* SEARCH ([\d\s]+)/);
    const uids = uidsMatch ? uidsMatch[1].trim().split(/\s+/).filter(Boolean) : [];

    const messages: InboundMessage[] = [];

    // Fetch headers for up to 10 recent messages
    for (const uidStr of uids.slice(-10)) {
      const uid = parseInt(uidStr, 10);
      const fetchRes = await executeCommand(`FETCH ${uid} (BODY.PEEK[HEADER.FIELDS (MESSAGE-ID IN-REPLY-TO REFERENCES FROM TO SUBJECT DATE)] BODY.PEEK[TEXT]<0.300>)`);

      const headers = parseImapHeaderLines(fetchRes);
      messages.push({
        uid,
        messageId: headers['message-id'] || `<unknown.${uid}@imap>`,
        inReplyTo: headers['in-reply-to'],
        references: headers['references'] ? headers['references'].split(/\s+/) : [],
        from: headers['from'] || '',
        to: headers['to'] || '',
        subject: headers['subject'] || '',
        date: headers['date'] || new Date().toISOString(),
        snippet: fetchRes.slice(fetchRes.indexOf('\r\n\r\n') + 4, fetchRes.indexOf('\r\n\r\n') + 200).trim(),
      });
    }

    // LOGOUT
    try {
      await executeCommand('LOGOUT');
    } catch {
      // Ignore logout errors
    }

    return {
      success: true,
      messages,
    };
  } catch (err) {
    return {
      success: false,
      messages: [],
      error: `IMAP_TRANSPORT_ERROR: ${(err as Error).message}`,
    };
  } finally {
    try {
      socket?.close();
    } catch {
      // Ignore socket close error
    }
  }
}
