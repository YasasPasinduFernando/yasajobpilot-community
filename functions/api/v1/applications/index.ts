import { D1Client } from '../../../../src/lib/db';

interface Env {
  DB: any;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);
  const url = new URL(request.url);
  const status = url.searchParams.get('status');

  let sql = `
    SELECT a.*, j.title as job_title, j.employer as job_employer, j.location as job_location,
           j.work_arrangement as job_work_arrangement, j.canonical_url as job_url,
           s.score as job_score
    FROM applications a
    JOIN jobs j ON a.job_id = j.id
    LEFT JOIN job_scores s ON j.id = s.job_id
    WHERE 1=1
  `;
  const params: unknown[] = [];

  if (status) {
    sql += ' AND a.status = ?';
    params.push(status);
  }
  sql += ' ORDER BY a.updated_at DESC LIMIT 50';

  const applications = await db.query<any>(sql, params, 50);

  return new Response(JSON.stringify({ success: true, data: applications }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);

  try {
    const body = (await request.json()) as {
      job_id: string;
      application_route?: string;
      contact_email?: string;
      notes?: string;
    };

    if (!body.job_id) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'INVALID_INPUT', message: 'job_id is required' } }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const appId = `app_${body.job_id}`;
    const route = body.application_route || 'official form';

    await db.execute(
      `INSERT INTO applications (id, job_id, status, application_route, contact_email, notes, applied_at)
       VALUES (?, ?, 'applied', ?, ?, ?, DATETIME('now'))
       ON CONFLICT(job_id) DO UPDATE SET
         status = 'applied',
         applied_at = DATETIME('now'),
         notes = excluded.notes,
         updated_at = DATETIME('now')`,
      [appId, body.job_id, route, body.contact_email || null, body.notes || null]
    );

    await db.execute(`UPDATE jobs SET status = 'applied' WHERE id = ?`, [body.job_id]);
    await db.logAuditEvent('APPLICATION_CREATED', 'applications', appId, { jobId: body.job_id, route });

    return new Response(
      JSON.stringify({ success: true, data: { id: appId, status: 'applied', message: 'Application recorded' } }),
      { status: 201, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'CREATE_FAILED', message: (err as Error).message } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
