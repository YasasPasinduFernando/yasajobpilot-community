import { D1Client } from '../../../../src/lib/db';
import { fetchRecentImapReplies } from '../../../../src/lib/mail/imap';
import { correlateReplyToApplication, buildEmployerReplyRecord, ReplyMatchCandidate } from '../../../../src/lib/mail/reply-matcher';
import { renderEmployerReplyNotification, renderSuggestedReplyDraft } from '../../../../src/lib/mail/templates';
import { sendSmtpEmail } from '../../../../src/lib/mail/smtp';
import { Application, Job, UserProfile } from '../../../../src/types';

interface Env {
  DB: any;
  GMAIL_ADDRESS?: string;
  GMAIL_APP_PASSWORD?: string;
  REPORT_TO_EMAIL?: string;
  IMAP_HOST?: string;
  IMAP_PORT?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  try {
    const { env } = context;
    const db = new D1Client(env.DB);

  const imapConfig = {
    host: env.IMAP_HOST || 'imap.gmail.com',
    port: parseInt(env.IMAP_PORT || '993', 10),
    user: env.GMAIL_ADDRESS || '',
    pass: env.GMAIL_APP_PASSWORD || '',
  };

  const imapResult = await fetchRecentImapReplies(imapConfig, 30);
  if (!imapResult.success) {
    await db.execute(
      `INSERT INTO mail_sync_state (id, status, error_message, updated_at)
       VALUES ('singleton', 'error', ?, DATETIME('now'))
       ON CONFLICT(id) DO UPDATE SET status = 'error', error_message = excluded.error_message, updated_at = DATETIME('now')`,
      [imapResult.error || 'IMAP sync failure']
    );

    return new Response(
      JSON.stringify({ success: false, error: { code: 'SYNC_FAILED', message: imapResult.error } }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // Load existing applications and jobs for correlation
  const apps = await db.query<Application>('SELECT * FROM applications LIMIT 50');
  const candidates: ReplyMatchCandidate[] = [];

  for (const app of apps) {
    const job = await db.first<Job>('SELECT * FROM jobs WHERE id = ?', [app.job_id]);
    const mailRows = await db.query<any>('SELECT message_id FROM mail_messages WHERE application_id = ?', [app.id]);
    const messageIds = mailRows.map((m) => m.message_id);

    if (job) {
      candidates.push({
        application: app,
        job,
        outboundMessageIds: messageIds,
      });
    }
  }

  const profileRow = await db.first<any>('SELECT * FROM user_profile LIMIT 1');
  const profile: UserProfile = profileRow || {
    id: 'usr',
    display_name: 'Candidate',
    contact_email: 'candidate@example.com',
    target_roles: [],
    work_preferences: {},
    profile_version: 1,
  };

  let newRepliesCount = 0;

  for (const msg of imapResult.messages) {
    // Check if message was already processed
    const existing = await db.first('SELECT id FROM employer_replies WHERE message_id = ?', [msg.messageId]);
    if (existing) continue;

    const matchResult = correlateReplyToApplication(msg, candidates);
    const replyRecord = buildEmployerReplyRecord(msg, matchResult);

    await db.execute(
      `INSERT INTO employer_replies (id, message_id, thread_id, in_reply_to, sender, sender_domain, subject, received_at, matched_application_id, match_confidence, match_reason, preview_snippet, reply_state, notification_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        replyRecord.id,
        replyRecord.message_id,
        replyRecord.thread_id || null,
        replyRecord.in_reply_to || null,
        replyRecord.sender,
        replyRecord.sender_domain,
        replyRecord.subject,
        replyRecord.received_at,
        replyRecord.matched_application_id || null,
        replyRecord.match_confidence,
        replyRecord.match_reason,
        replyRecord.preview_snippet,
        'suggested_draft',
        'pending',
      ]
    );

    newRepliesCount++;

    // Prepare suggested reply draft if matched to a job (draft-only, never auto-sent)
    if (matchResult.matchedCandidate?.job) {
      const suggestedText = renderSuggestedReplyDraft(replyRecord, profile, matchResult.matchedCandidate.job);
      const draftId = `draft_${crypto.randomUUID()}`;
      await db.execute(
        `INSERT INTO application_drafts (id, job_id, document_type, content_json, rendered_text, version_hash, state)
         VALUES (?, ?, 'suggested_reply', ?, ?, 'v1', 'draft')`,
        [
          draftId,
          matchResult.matchedCandidate.job.id,
          JSON.stringify({ replyId: replyRecord.id }),
          suggestedText,
        ]
      );
    }

    // Send notification email to user if SMTP is configured
    if (env.GMAIL_ADDRESS && env.GMAIL_APP_PASSWORD) {
      const notifEmail = renderEmployerReplyNotification(replyRecord, matchResult.matchedCandidate?.job);
      const recipient = env.REPORT_TO_EMAIL || env.GMAIL_ADDRESS;
      const smtpConfig = {
        host: env.SMTP_HOST || 'smtp.gmail.com',
        port: parseInt(env.SMTP_PORT || '587', 10),
        user: env.GMAIL_ADDRESS,
        pass: env.GMAIL_APP_PASSWORD,
      };

      const sendRes = await sendSmtpEmail(smtpConfig, {
        from: env.GMAIL_ADDRESS,
        to: recipient,
        subject: notifEmail.subject,
        text: notifEmail.text,
        html: notifEmail.html,
      });

      if (sendRes.success) {
        await db.execute("UPDATE employer_replies SET notification_status = 'sent' WHERE id = ?", [replyRecord.id]);
      }
    }
  }

  // Update sync state
  await db.execute(
    `INSERT INTO mail_sync_state (id, last_sync_at, status, updated_at)
     VALUES ('singleton', DATETIME('now'), 'success', DATETIME('now'))
     ON CONFLICT(id) DO UPDATE SET last_sync_at = DATETIME('now'), status = 'success', error_message = null, updated_at = DATETIME('now')`
  );

  await db.logAuditEvent('MAIL_SYNC_COMPLETED', 'employer_replies', 'inbox', {
    fetchedMessages: imapResult.messages.length,
    newReplies: newRepliesCount,
  });

  return new Response(
    JSON.stringify({
      success: true,
      data: {
        fetchedCount: imapResult.messages.length,
        newRepliesCount,
        message: `Inbox synced. Found ${newRepliesCount} new employer messages.`,
      },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: { code: 'SYNC_ERROR', message: err.message || 'Unknown inbox sync failure' },
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
