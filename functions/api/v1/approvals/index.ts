import { D1Client } from '../../../../src/lib/db';
import {
  computeSha256,
  computeApprovalHash,
  validatePdfMagicBytes,
  MAX_ATTACHMENT_SIZE_BYTES,
} from '../../../../src/lib/approvals';

interface Env {
  DB: any;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);
  const url = new URL(request.url);
  const state = url.searchParams.get('state');

  let sql = `
    SELECT a.*, j.title as job_title, j.employer as job_employer
    FROM approvals a
    LEFT JOIN jobs j ON a.target_id = j.id
    WHERE 1=1
  `;
  const params: unknown[] = [];

  if (state) {
    sql += ' AND a.state = ?';
    params.push(state);
  }
  sql += ' ORDER BY a.created_at DESC LIMIT 50';

  const approvals = await db.query<any>(sql, params, 50);

  const formatted = approvals.map((appr) => ({
    ...appr,
    attachment_hashes: typeof appr.attachment_hashes === 'string' ? JSON.parse(appr.attachment_hashes) : appr.attachment_hashes || [],
  }));

  return new Response(JSON.stringify({ success: true, data: formatted }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);

  try {
    const body = (await request.json()) as {
      action_type: 'send_email' | 'submit_form';
      target_id: string;
      recipient: string;
      subject: string;
      body: string;
      attachments?: {
        filename: string;
        mimeType: string;
        base64Data: string;
      }[];
    };

    if (!body.action_type || !body.target_id || !body.recipient || !body.subject || !body.body) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'INVALID_INPUT', message: 'All email fields are required' } }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const processedAttachments: {
      id: string;
      filename: string;
      mimeType: string;
      fileSize: number;
      sha256Hash: string;
      bytes: Uint8Array;
    }[] = [];

    let totalBytes = 0;
    const attachmentHashes: string[] = [];

    if (body.attachments && body.attachments.length > 0) {
      for (const att of body.attachments) {
        // Decode base64 to Uint8Array
        const binaryStr = atob(att.base64Data);
        const len = binaryStr.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binaryStr.charCodeAt(i);
        }

        if (bytes.length === 0) {
          return new Response(
            JSON.stringify({
              success: false,
              error: { code: 'ATTACHMENT_EMPTY', message: `File ${att.filename} contains 0 bytes` },
            }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }

        if (bytes.length > MAX_ATTACHMENT_SIZE_BYTES) {
          return new Response(
            JSON.stringify({
              success: false,
              error: {
                code: 'PAYLOAD_TOO_LARGE',
                message: `Attachment ${att.filename} (${bytes.length} bytes) exceeds 1.5MB D1 safe storage limit (${MAX_ATTACHMENT_SIZE_BYTES} bytes)`,
              },
            }),
            { status: 413, headers: { 'Content-Type': 'application/json' } }
          );
        }

        totalBytes += bytes.length;

        if (att.mimeType === 'application/pdf' && !validatePdfMagicBytes(bytes)) {
          return new Response(
            JSON.stringify({
              success: false,
              error: { code: 'INVALID_PDF', message: `File ${att.filename} does not contain valid PDF magic bytes` },
            }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }

        const sha256Hash = await computeSha256(bytes);
        attachmentHashes.push(sha256Hash);

        processedAttachments.push({
          id: `att_${crypto.randomUUID()}`,
          filename: att.filename,
          mimeType: att.mimeType,
          fileSize: bytes.length,
          sha256Hash,
          bytes,
        });
      }
    }

    const contentHash = await computeApprovalHash({
      actionType: body.action_type,
      targetId: body.target_id,
      recipient: body.recipient,
      subject: body.subject,
      body: body.body,
      attachmentHashes,
    });

    const approvalId = `appr_${crypto.randomUUID()}`;

    // Insert approval record
    await db.execute(
      `INSERT INTO approvals (id, action_type, target_id, recipient, subject, body, attachment_hashes, content_hash, state, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', DATETIME('now'))`,
      [
        approvalId,
        body.action_type,
        body.target_id,
        body.recipient.trim(),
        body.subject.trim(),
        body.body.trim(),
        JSON.stringify(attachmentHashes),
        contentHash,
      ]
    );

    // Privacy Guard: Store attachment metadata and SHA-256 hash only.
    // Document binaries remain strictly on local workstation/client and are NEVER persisted in D1.
    for (const att of processedAttachments) {
      await db.execute(
        `INSERT INTO approval_attachments (id, approval_id, filename, mime_type, file_size, sha256_hash, file_bytes)
         VALUES (?, ?, ?, ?, ?, ?, NULL)`,
        [att.id, approvalId, att.filename, att.mimeType, att.fileSize, att.sha256Hash]
      );
    }

    await db.logAuditEvent('APPROVAL_CREATED', 'approvals', approvalId, {
      actionType: body.action_type,
      targetId: body.target_id,
      contentHash,
      attachmentCount: processedAttachments.length,
    });

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          id: approvalId,
          contentHash,
          attachmentCount: processedAttachments.length,
          state: 'pending',
          message: 'Approval queued. Action requires explicit approval before dispatch.',
        },
      }),
      { status: 201, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'CREATE_APPROVAL_FAILED', message: (err as Error).message } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
