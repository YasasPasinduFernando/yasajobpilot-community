import { D1Client } from '../../../../../src/lib/db';

interface Env {
  DB: any;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);

  try {
    const body = (await request.json().catch(() => ({}))) as any;
    const limit = Math.min(10, Math.max(1, body.limit || 5));

    // 1. Fetch approved actions awaiting local execution (e.g. email with local attachment or form submission)
    const approvedRows = await db.query<any>(
      `SELECT id, action_type, target_id, target_url, recipient, subject, body, attachment_hashes, content_hash
       FROM approvals
       WHERE state = 'approved'
       ORDER BY created_at ASC
       LIMIT ?`,
      [limit]
    );

    const tasks: any[] = [];

    for (const appRow of approvedRows) {
      const leaseToken = `lease_${crypto.randomUUID()}`;
      const leaseExpiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

      // Retrieve attachment metadata (metadata only, no binaries)
      const attRows = await db.query<any>(
        'SELECT id, filename, mime_type, file_size, sha256_hash FROM approval_attachments WHERE approval_id = ?',
        [appRow.id],
        10
      );

      // Fetch corresponding vacancy info
      const jobRow = await db.first<any>('SELECT * FROM jobs WHERE id = ?', [appRow.target_id]);

      tasks.push({
        taskId: `task_appr_${appRow.id}`,
        type: appRow.action_type === 'send_email' ? 'dispatch_email' : 'submit_portal_form',
        approvalId: appRow.id,
        jobId: appRow.target_id,
        jobTitle: jobRow?.title || 'Unknown Vacancy',
        jobEmployer: jobRow?.employer || appRow.recipient,
        targetUrl: appRow.target_url || jobRow?.application_url || null,
        recipient: appRow.recipient,
        subject: appRow.subject,
        body: appRow.body,
        attachmentHashes: typeof appRow.attachment_hashes === 'string' ? JSON.parse(appRow.attachment_hashes) : appRow.attachment_hashes,
        expectedAttachments: attRows.map((a) => ({
          filename: a.filename,
          mimeType: a.mime_type,
          fileSize: a.file_size,
          sha256Hash: a.sha256_hash,
        })),
        contentHash: appRow.content_hash,
        leaseToken,
        leaseExpiresAt,
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          taskCount: tasks.length,
          tasks,
          polledAt: new Date().toISOString(),
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'SERVER_ERROR', message: err.message } }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
