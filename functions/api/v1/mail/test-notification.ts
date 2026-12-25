import { sendSmtpEmail } from '../../../../src/lib/mail/smtp';

interface Env {
  GMAIL_ADDRESS?: string;
  GMAIL_APP_PASSWORD?: string;
  REPORT_TO_EMAIL?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;

  try {
    const body = (await request.json()) as { confirmed: boolean };
    if (!body.confirmed) {
      return new Response(
        JSON.stringify({
          success: false,
          error: { code: 'CONFIRMATION_REQUIRED', message: 'Test email requires explicit confirmation.' },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const recipient = env.REPORT_TO_EMAIL || env.GMAIL_ADDRESS;
    if (!recipient) {
      return new Response(
        JSON.stringify({
          success: false,
          error: { code: 'RECIPIENT_MISSING', message: 'No notification destination email configured.' },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const smtpConfig = {
      host: env.SMTP_HOST || 'smtp.gmail.com',
      port: parseInt(env.SMTP_PORT || '587', 10),
      user: env.GMAIL_ADDRESS || '',
      pass: env.GMAIL_APP_PASSWORD || '',
    };

    const dateStr = new Date().toISOString().split('T')[0];
    const result = await sendSmtpEmail(smtpConfig, {
      from: env.GMAIL_ADDRESS || 'system@yasajobpilot.app',
      to: recipient,
      subject: `📊 [YasaJobPilot] Test Notification | ${dateStr}`,
      text: 'This is a test notification from your YasaJobPilot system.\n\nYour Gmail SMTP configuration is operating properly.',
      html: '<p>This is a test notification from your <strong>YasaJobPilot</strong> system.</p><p>Your Gmail SMTP configuration is operating properly.</p>',
    });

    if (result.success) {
      return new Response(
        JSON.stringify({
          success: true,
          data: { recipient, messageId: result.messageId, message: 'Test email delivered successfully.' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    } else {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'SEND_FAILED', message: result.error } }),
        { status: 502, headers: { 'Content-Type': 'application/json' } }
      );
    }
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'BAD_REQUEST', message: (err as Error).message } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
