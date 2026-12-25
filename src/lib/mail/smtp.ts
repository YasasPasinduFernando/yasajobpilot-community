import { SmtpConfig, OutboundMessage, SmtpResult } from '../../types';

export function generateRfcMessageId(domain: string = 'yasajobpilot.app'): string {
  const random = crypto.randomUUID();
  const timestamp = Date.now();
  return `<${timestamp}.${random}@${domain}>`;
}

/**
 * Format RFC 2822 MIME message including multipart text, HTML, and base64 attachments
 */
export function formatMimeMessage(message: OutboundMessage, messageId: string): string {
  const boundary = `====_YasaJobPilot_${crypto.randomUUID()}====`;
  const altBoundary = `====_YasaJobPilot_Alt_${crypto.randomUUID()}====`;

  const lines: string[] = [
    `Message-ID: ${messageId}`,
    `From: ${message.from}`,
    `To: ${message.to}`,
    `Subject: ${message.subject}`,
    `Date: ${new Date().toUTCString()}`,
    `MIME-Version: 1.0`,
  ];

  if (message.inReplyTo) {
    lines.push(`In-Reply-To: ${message.inReplyTo}`);
  }
  if (message.references) {
    lines.push(`References: ${message.references}`);
  }

  const hasAttachments = message.attachments && message.attachments.length > 0;

  if (hasAttachments) {
    lines.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
    lines.push('');
    lines.push(`--${boundary}`);
  }

  if (message.html) {
    lines.push(`Content-Type: multipart/alternative; boundary="${altBoundary}"`);
    lines.push('');
    lines.push(`--${altBoundary}`);
    lines.push('Content-Type: text/plain; charset=UTF-8');
    lines.push('Content-Transfer-Encoding: 7bit');
    lines.push('');
    lines.push(message.text);
    lines.push('');
    lines.push(`--${altBoundary}`);
    lines.push('Content-Type: text/html; charset=UTF-8');
    lines.push('Content-Transfer-Encoding: 7bit');
    lines.push('');
    lines.push(message.html);
    lines.push('');
    lines.push(`--${altBoundary}--`);
  } else {
    lines.push('Content-Type: text/plain; charset=UTF-8');
    lines.push('Content-Transfer-Encoding: 7bit');
    lines.push('');
    lines.push(message.text);
  }

  if (hasAttachments && message.attachments) {
    for (const att of message.attachments) {
      lines.push('');
      lines.push(`--${boundary}`);
      lines.push(`Content-Type: ${att.contentType}; name="${att.filename}"`);
      lines.push(`Content-Disposition: attachment; filename="${att.filename}"`);
      lines.push('Content-Transfer-Encoding: base64');
      lines.push('');

      // Base64 encode byte array
      let binary = '';
      const len = att.content.byteLength;
      for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(att.content[i]);
      }
      const base64 = btoa(binary);
      // Chunk base64 into 76-char lines according to RFC 2045
      const chunks = base64.match(/.{1,76}/g) || [base64];
      lines.push(...chunks);
    }
    lines.push('');
    lines.push(`--${boundary}--`);
  }

  return lines.join('\r\n');
}

/**
 * Send an email via Gmail SMTP
 * Uses Cloudflare TCP sockets when available, or local mock transport in test environments.
 */
export async function sendSmtpEmail(config: SmtpConfig, message: OutboundMessage): Promise<SmtpResult> {
  const messageId = generateRfcMessageId();

  // Validate configuration presence
  if (!config.user || !config.pass) {
    return {
      success: false,
      messageId,
      smtpResponse: '',
      timestamp: new Date().toISOString(),
      status: 'failed',
      error: 'SMTP_CONFIG_MISSING: GMAIL_ADDRESS or GMAIL_APP_PASSWORD is not configured.',
    };
  }

  // Local Mock Mode for offline tests
  if (config.mockMode || process.env.MOCK_MAIL_TRANSPORT === 'true') {
    return {
      success: true,
      messageId,
      smtpResponse: '250 2.0.0 OK (mock transport accepted)',
      timestamp: new Date().toISOString(),
      status: 'smtp_accepted',
    };
  }

  // Cloudflare Workers TCP Socket connection
  try {
    // Attempt dynamic import of cloudflare:sockets (supported in Workers/Pages runtime)
    const { connect } = await import('cloudflare:sockets');
    const socket = connect(
      {
        hostname: config.host || 'smtp.gmail.com',
        port: config.port || 587,
      },
      { secureTransport: 'starttls', allowHalfOpen: false }
    );

    const writer = socket.writable.getWriter();
    const reader = socket.readable.getReader();
    const decoder = new TextDecoder();
    const encoder = new TextEncoder();

    async function readResponse(): Promise<string> {
      const { value, done } = await reader.read();
      if (done || !value) throw new Error('SMTP connection closed unexpectedly by server');
      return decoder.decode(value);
    }

    async function sendCommand(cmd: string): Promise<string> {
      await writer.write(encoder.encode(cmd + '\r\n'));
      return await readResponse();
    }

    // Read initial greeting (220)
    const greeting = await readResponse();
    if (!greeting.startsWith('220')) throw new Error(`Invalid SMTP greeting: ${greeting}`);

    // EHLO
    await sendCommand('EHLO yasajobpilot.app');

    // STARTTLS
    const startTlsRes = await sendCommand('STARTTLS');
    if (!startTlsRes.startsWith('220')) throw new Error(`STARTTLS failed: ${startTlsRes}`);

    // Release plaintext stream locks before upgrading to TLS
    reader.releaseLock();
    writer.releaseLock();

    // Upgrade socket to TLS
    const secureSocket = socket.startTls({ expectedServerHostname: config.host || 'smtp.gmail.com' });
    const secureWriter = secureSocket.writable.getWriter();
    const secureReader = secureSocket.readable.getReader();

    async function secureSend(cmd: string): Promise<string> {
      await secureWriter.write(encoder.encode(cmd + '\r\n'));
      const { value, done } = await secureReader.read();
      if (done || !value) throw new Error('SMTP connection closed unexpectedly by server');
      return decoder.decode(value);
    }

    // EHLO after TLS
    await secureSend('EHLO yasajobpilot.app');

    // AUTH LOGIN
    await secureSend('AUTH LOGIN');
    await secureSend(btoa(config.user));
    const authRes = await secureSend(btoa(config.pass));
    if (!authRes.startsWith('235')) throw new Error(`SMTP Auth failed: ${authRes}`);

    // MAIL FROM & RCPT TO
    await secureSend(`MAIL FROM:<${config.user}>`);
    const rcptRes = await secureSend(`RCPT TO:<${message.to}>`);
    if (!rcptRes.startsWith('250')) throw new Error(`Recipient rejected: ${rcptRes}`);

    // DATA
    await secureSend('DATA');
    const mimePayload = formatMimeMessage(message, messageId);

    // Send payload + CRLF.CRLF
    let dataRes = '';
    try {
      dataRes = await secureSend(mimePayload + '\r\n.\r\n');
    } catch (dataErr) {
      // If network fails after sending data bytes, the outcome is uncertain
      return {
        success: false,
        messageId,
        smtpResponse: '',
        timestamp: new Date().toISOString(),
        status: 'outcome-unknown',
        error: `UNCERTAIN_SEND: Network error after DATA transmission (${(dataErr as Error).message}). Requires reconciliation.`,
      };
    }

    // QUIT
    try {
      await secureSend('QUIT');
    } catch {
      // Ignore quit error
    }

    if (dataRes.startsWith('250')) {
      return {
        success: true,
        messageId,
        smtpResponse: dataRes.trim(),
        timestamp: new Date().toISOString(),
        status: 'smtp_accepted',
      };
    } else {
      return {
        success: false,
        messageId,
        smtpResponse: dataRes.trim(),
        timestamp: new Date().toISOString(),
        status: 'failed',
        error: `SMTP error response: ${dataRes}`,
      };
    }
  } catch (err) {
    return {
      success: false,
      messageId,
      smtpResponse: '',
      timestamp: new Date().toISOString(),
      status: 'failed',
      error: `SMTP_TRANSPORT_ERROR: ${(err as Error).message}`,
    };
  }
}
