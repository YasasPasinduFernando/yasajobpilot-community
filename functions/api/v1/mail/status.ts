import { D1Client } from '../../../../src/lib/db';

interface Env {
  DB: any;
  GMAIL_ADDRESS?: string;
  GMAIL_APP_PASSWORD?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  IMAP_HOST?: string;
  IMAP_PORT?: string;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env } = context;
  const db = new D1Client(env.DB);

  const isConfigured = Boolean(env.GMAIL_ADDRESS && env.GMAIL_APP_PASSWORD);
  let maskedAddress = 'Not configured';
  if (env.GMAIL_ADDRESS) {
    const parts = env.GMAIL_ADDRESS.split('@');
    if (parts.length === 2) {
      const user = parts[0];
      maskedAddress = `${user.slice(0, 3)}***@${parts[1]}`;
    }
  }

  const syncState = await db.first<any>('SELECT * FROM mail_sync_state LIMIT 1');

  return new Response(
    JSON.stringify({
      success: true,
      data: {
        isConfigured,
        account: maskedAddress,
        smtpHost: env.SMTP_HOST || 'smtp.gmail.com',
        smtpPort: parseInt(env.SMTP_PORT || '587', 10),
        imapHost: env.IMAP_HOST || 'imap.gmail.com',
        imapPort: parseInt(env.IMAP_PORT || '993', 10),
        lastSyncAt: syncState?.last_sync_at || null,
        lastSyncStatus: syncState?.status || 'idle',
      },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
