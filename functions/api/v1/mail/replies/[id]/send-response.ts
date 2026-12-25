import { D1Client } from '../../../../../../src/lib/db';
import { sendSmtpEmail } from '../../../../../../src/lib/mail/smtp';
import { UserProfile } from '../../../../../../src/types';

interface Env {
  DB: any;
  GMAIL_ADDRESS?: string;
  GMAIL_APP_PASSWORD?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { params, request, env } = context;
  const db = new D1Client(env.DB);
  const replyId = params.id as string;

  try {
    const body = (await request.json()) as { messageText: string };
    if (!body.messageText) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'INVALID_INPUT', message: 'messageText is required' } }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const reply = await db.first<any>('SELECT * FROM employer_replies WHERE id = ?', [replyId]);
    if (!reply) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'NOT_FOUND', message: 'Employer reply not found' } }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );
    }



    const profileRow = await db.first<any>('SELECT * FROM user_profile LIMIT 1');
    const profile: UserProfile = profileRow || {
      id: 'usr',
      display_name: 'Candidate',
      contact_email: env.GMAIL_ADDRESS || 'candidate@example.com',
      target_roles: [],
      work_preferences: {},
      profile_version: 1,
    };

    const smtpConfig = {
      host: env.SMTP_HOST || 'smtp.gmail.com',
      port: parseInt(env.SMTP_PORT || '587', 10),
      user: env.GMAIL_ADDRESS || '',
      pass: env.GMAIL_APP_PASSWORD || '',
    };

    const replySubject = reply.subject.startsWith('Re:') ? reply.subject : `Re: ${reply.subject}`;

    const sendRes = await sendSmtpEmail(smtpConfig, {
      from: env.GMAIL_ADDRESS || profile.contact_email,
      to: reply.sender,
      subject: replySubject,
      text: body.messageText,
      inReplyTo: reply.message_id,
      references: reply.message_id,
    });

    if (sendRes.status === 'smtp_accepted') {
      await db.execute("UPDATE employer_replies SET reply_state = 'response_sent' WHERE id = ?", [replyId]);

      // Record audit
      await db.logAuditEvent('EMPLOYER_RESPONSE_SENT', 'employer_replies', replyId, {
        recipient: reply.sender,
        messageId: sendRes.messageId,
      });

      return new Response(
        JSON.stringify({
          success: true,
          data: {
            messageId: sendRes.messageId,
            status: 'response_sent',
            message: 'Response successfully dispatched via SMTP.',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    } else {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'SEND_FAILED', message: sendRes.error } }),
        { status: 502, headers: { 'Content-Type': 'application/json' } }
      );
    }
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'DISPATCH_ERROR', message: (err as Error).message } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
