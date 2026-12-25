import { D1Client } from '../../../../../src/lib/db';
import { verifyApprovalExecution } from '../../../../../src/lib/approvals';
import { sendSmtpEmail } from '../../../../../src/lib/mail/smtp';
import { ApprovalRecord } from '../../../../../src/types';

interface Env {
  DB: any;
  GMAIL_ADDRESS?: string;
  GMAIL_APP_PASSWORD?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, params, env } = context;
  const db = new D1Client(env.DB);
  const approvalId = params.id as string;

  const approval = await db.first<any>('SELECT * FROM approvals WHERE id = ?', [approvalId]);
  if (!approval) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'NOT_FOUND', message: 'Approval record not found' } }),
      { status: 404, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // Idempotency check: key is approvalId
  const idempotencyKey = `exec_${approvalId}`;
  const existingAction = await db.first<any>('SELECT * FROM external_actions WHERE idempotency_key = ?', [idempotencyKey]);
  if (existingAction) {
    return new Response(
      JSON.stringify({
        success: false,
        error: { code: 'ALREADY_EXECUTED', message: 'Action has already been executed previously.' },
      }),
      { status: 409, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // Privacy Guard: Document binaries are supplied ephemerally by local client/agent during execute.
  // They are verified against the cryptographic SHA-256 approval record and NEVER stored in D1.
  let attachmentsToVerify: { filename: string; mimeType: string; bytes: Uint8Array }[] = [];

  let requestBody: any = {};
  try {
    requestBody = await request.json();
  } catch {
    // Body is optional
  }

  if (requestBody.attachments && Array.isArray(requestBody.attachments)) {
    for (const att of requestBody.attachments) {
      let bytes: Uint8Array;
      if (att.file_bytes) {
        bytes = new Uint8Array(att.file_bytes);
      } else if (att.contentBase64) {
        const bin = atob(att.contentBase64);
        bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      } else if (att.bytes) {
        bytes = new Uint8Array(att.bytes);
      } else {
        continue;
      }
      attachmentsToVerify.push({
        filename: att.filename,
        mimeType: att.mimeType || 'application/pdf',
        bytes,
      });
    }
  } else {
    // Fallback: check stored attachments if any exist
    const storedAttachments = await db.query<any>(
      'SELECT filename, mime_type, file_bytes FROM approval_attachments WHERE approval_id = ?',
      [approvalId],
      10
    );
    attachmentsToVerify = storedAttachments
      .filter((att) => att.file_bytes)
      .map((att) => ({
        filename: att.filename,
        mimeType: att.mime_type,
        bytes: new Uint8Array(att.file_bytes),
      }));
  }

  const approvalRecord: ApprovalRecord = {
    ...approval,
    attachment_hashes: typeof approval.attachment_hashes === 'string' ? JSON.parse(approval.attachment_hashes) : approval.attachment_hashes || [],
  };

  // Re-verify execution criteria, byte hashes, and master content hash
  const verification = await verifyApprovalExecution(approvalRecord, attachmentsToVerify);
  if (!verification.valid) {
    if (verification.error?.includes('HASH_MISMATCH')) {
      await db.execute("UPDATE approvals SET state = 'stale' WHERE id = ?", [approvalId]);
    }
    await db.logAuditEvent('APPROVAL_EXECUTION_BLOCKED', 'approvals', approvalId, {
      error: verification.error,
    });
    return new Response(
      JSON.stringify({
        success: false,
        error: { code: 'APPROVAL_VERIFICATION_FAILED', message: verification.error },
      }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // Action is valid. Dispatch via SMTP
  const smtpConfig = {
    host: env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(env.SMTP_PORT || '587', 10),
    user: env.GMAIL_ADDRESS || '',
    pass: env.GMAIL_APP_PASSWORD || '',
  };

  const outboundMsg = {
    from: env.GMAIL_ADDRESS || 'candidate@example.com',
    to: approval.recipient,
    subject: approval.subject,
    text: approval.body,
    attachments: attachmentsToVerify.map((att) => ({
      filename: att.filename,
      contentType: att.mimeType,
      content: att.bytes,
    })),
  };

  const sendResult = await sendSmtpEmail(smtpConfig, outboundMsg);

  if (sendResult.status === 'smtp_accepted') {
    // 1. Mark approval as executed
    await db.execute(
      `UPDATE approvals SET state = 'executed', executed_at = DATETIME('now') WHERE id = ?`,
      [approvalId]
    );

    // 2. Insert into external_actions (Idempotency table)
    const actionId = `act_${crypto.randomUUID()}`;
    await db.execute(
      `INSERT INTO external_actions (id, idempotency_key, action_type, target_id, request_hash, result_state, provider_message_id, sanitized_result)
       VALUES (?, ?, ?, ?, ?, 'success', ?, ?)`,
      [actionId, idempotencyKey, approval.action_type, approval.target_id, approval.content_hash, sendResult.messageId, sendResult.smtpResponse]
    );

    // 3. Upsert application record with status 'applied'
    const appId = `app_${approval.target_id}`;
    await db.execute(
      `INSERT INTO applications (id, job_id, status, application_route, contact_email, applied_at)
       VALUES (?, ?, 'applied', 'email', ?, DATETIME('now'))
       ON CONFLICT(job_id) DO UPDATE SET
         status = 'applied',
         applied_at = DATETIME('now'),
         updated_at = DATETIME('now')`,
      [appId, approval.target_id, approval.recipient]
    );

    // 4. Record application status history
    const histId = `hist_${crypto.randomUUID()}`;
    await db.execute(
      `INSERT INTO application_status_history (id, application_id, from_status, to_status, actor, reason)
       VALUES (?, ?, 'approved', 'applied', 'system', 'Email application accepted by SMTP')`,
      [histId, appId]
    );

    // 5. Record in mail_messages
    const mailId = `mail_${crypto.randomUUID()}`;
    await db.execute(
      `INSERT INTO mail_messages (id, application_id, message_id, recipient, subject, content_hash, state, smtp_accepted_at)
       VALUES (?, ?, ?, ?, ?, ?, 'smtp_accepted', DATETIME('now'))`,
      [mailId, appId, sendResult.messageId, approval.recipient, approval.subject, approval.content_hash]
    );

    // 6. Update job status
    await db.execute(`UPDATE jobs SET status = 'applied' WHERE id = ?`, [approval.target_id]);

    await db.logAuditEvent('APPLICATION_EMAIL_SENT', 'approvals', approvalId, {
      messageId: sendResult.messageId,
      recipient: approval.recipient,
      status: 'smtp_accepted',
    });

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          status: 'smtp_accepted',
          messageId: sendResult.messageId,
          recipient: approval.recipient,
          message: 'Application email accepted by SMTP server.',
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } else if (sendResult.status === 'outcome-unknown') {
    // Record outcome-unknown, do NOT retry automatically
    const actionId = `act_${crypto.randomUUID()}`;
    await db.execute(
      `INSERT INTO external_actions (id, idempotency_key, action_type, target_id, request_hash, result_state, sanitized_result)
       VALUES (?, ?, ?, ?, ?, 'outcome-unknown', ?)`,
      [actionId, idempotencyKey, approval.action_type, approval.target_id, approval.content_hash, sendResult.error]
    );

    await db.logAuditEvent('APPLICATION_EMAIL_UNCERTAIN', 'approvals', approvalId, {
      error: sendResult.error,
    });

    return new Response(
      JSON.stringify({
        success: false,
        error: {
          code: 'OUTCOME_UNKNOWN',
          message: 'Network disconnect occurred after transmission. Action marked outcome-unknown to prevent double applications.',
          details: sendResult.error,
        },
      }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );
  } else {
    // Definitive send failure
    await db.logAuditEvent('APPLICATION_EMAIL_FAILED', 'approvals', approvalId, {
      error: sendResult.error,
    });

    return new Response(
      JSON.stringify({
        success: false,
        error: { code: 'SMTP_SEND_FAILED', message: sendResult.error },
      }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
