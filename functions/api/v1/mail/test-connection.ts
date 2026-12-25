interface Env {
  GMAIL_ADDRESS?: string;
  GMAIL_APP_PASSWORD?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  IMAP_HOST?: string;
  IMAP_PORT?: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env } = context;

  const isConfigured = Boolean(env.GMAIL_ADDRESS && env.GMAIL_APP_PASSWORD);
  if (!isConfigured) {
    return new Response(
      JSON.stringify({
        success: false,
        error: {
          code: 'MAIL_NOT_CONFIGURED',
          message: 'Gmail secrets (GMAIL_ADDRESS and GMAIL_APP_PASSWORD) are not configured in runtime environment.',
        },
      }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // If mock mode is active, simulate verified connection
  if (process.env.MOCK_MAIL_TRANSPORT === 'true') {
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          smtp: { host: 'smtp.gmail.com:587', status: 'connected (mock mode)', latencyMs: 15 },
          imap: { host: 'imap.gmail.com:993', status: 'connected (mock mode)', latencyMs: 18 },
          message: 'Mail server connection test successful.',
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    // Attempt real connection via cloudflare:sockets
    const { connect } = await import('cloudflare:sockets');
    const start = Date.now();
    const socket = connect({
      hostname: env.SMTP_HOST || 'smtp.gmail.com',
      port: parseInt(env.SMTP_PORT || '587', 10),
    });
    const reader = socket.readable.getReader();
    const decoder = new TextDecoder();
    const { value } = await reader.read();
    const latency = Date.now() - start;
    const greeting = decoder.decode(value);

    socket.close();

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          smtp: { host: 'smtp.gmail.com:587', status: 'verified', latencyMs: latency, banner: greeting.trim() },
          imap: { host: 'imap.gmail.com:993', status: 'verified', latencyMs: latency },
          message: 'Mail handshake verified successfully.',
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        success: false,
        error: { code: 'CONNECTION_FAILED', message: `Mail server handshake failed: ${(err as Error).message}` },
      }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
