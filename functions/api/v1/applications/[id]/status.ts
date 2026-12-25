import { D1Client } from '../../../../../src/lib/db';
import { ApplicationStatus } from '../../../../../src/types';

interface Env {
  DB: any;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { params, env, request } = context;
  const db = new D1Client(env.DB);
  const applicationId = params.id as string;
  const actor = request.headers.get('x-authenticated-user') || 'user';

  try {
    const body = (await request.json()) as {
      to_status: ApplicationStatus;
      reason?: string;
      follow_up_at?: string;
    };

    if (!body.to_status) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'INVALID_INPUT', message: 'to_status is required' } }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const currentApp = await db.first<any>('SELECT status, job_id FROM applications WHERE id = ?', [applicationId]);
    if (!currentApp) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'NOT_FOUND', message: 'Application not found' } }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const fromStatus = currentApp.status;

    await db.execute(
      `UPDATE applications SET status = ?, follow_up_at = ?, updated_at = DATETIME('now') WHERE id = ?`,
      [body.to_status, body.follow_up_at || null, applicationId]
    );

    const histId = `hist_${crypto.randomUUID()}`;
    await db.execute(
      `INSERT INTO application_status_history (id, application_id, from_status, to_status, actor, reason)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [histId, applicationId, fromStatus, body.to_status, actor, body.reason || null]
    );

    await db.logAuditEvent('APPLICATION_STATUS_CHANGED', 'applications', applicationId, {
      fromStatus,
      toStatus: body.to_status,
      reason: body.reason,
    });

    return new Response(
      JSON.stringify({
        success: true,
        data: { id: applicationId, fromStatus, toStatus: body.to_status, message: 'Status updated' },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'STATUS_UPDATE_FAILED', message: (err as Error).message } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
