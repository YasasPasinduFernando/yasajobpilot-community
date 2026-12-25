import { D1Client } from '../../../../../src/lib/db';

interface Env {
  DB: any;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { params, env } = context;
  const db = new D1Client(env.DB);
  const jobId = params.id as string;

  const id = `shortlist_${crypto.randomUUID()}`;
  await db.execute(
    `INSERT OR IGNORE INTO shortlists (id, job_id) VALUES (?, ?)`,
    [id, jobId]
  );
  await db.execute(`UPDATE jobs SET status = 'shortlisted' WHERE id = ? AND status = 'new'`, [jobId]);
  await db.logAuditEvent('JOB_SHORTLISTED', 'jobs', jobId);

  return new Response(
    JSON.stringify({ success: true, data: { jobId, shortlisted: true } }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const { params, env } = context;
  const db = new D1Client(env.DB);
  const jobId = params.id as string;

  await db.execute('DELETE FROM shortlists WHERE job_id = ?', [jobId]);
  await db.execute(`UPDATE jobs SET status = 'new' WHERE id = ? AND status = 'shortlisted'`, [jobId]);
  await db.logAuditEvent('JOB_UNSHORTLISTED', 'jobs', jobId);

  return new Response(
    JSON.stringify({ success: true, data: { jobId, shortlisted: false } }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
