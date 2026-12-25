import { D1Client } from '../../../../src/lib/db';

interface Env {
  DB: any;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { params, env } = context;
  const db = new D1Client(env.DB);
  const jobId = params.id as string;

  const job = await db.first<any>(
    `SELECT j.*, s.score, s.confidence, s.component_scores, s.matched_requirements, s.missing_requirements, s.unknowns, s.reasons,
            sh.id as shortlist_id
     FROM jobs j
     LEFT JOIN job_scores s ON j.id = s.job_id
     LEFT JOIN shortlists sh ON j.id = sh.job_id
     WHERE j.id = ?`,
    [jobId]
  );

  if (!job) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'NOT_FOUND', message: 'Job vacancy not found' } }),
      { status: 404, headers: { 'Content-Type': 'application/json' } }
    );
  }

  job.skills = typeof job.skills === 'string' ? JSON.parse(job.skills) : job.skills || [];
  job.component_scores = typeof job.component_scores === 'string' ? JSON.parse(job.component_scores) : null;
  job.matched_requirements = typeof job.matched_requirements === 'string' ? JSON.parse(job.matched_requirements) : [];
  job.missing_requirements = typeof job.missing_requirements === 'string' ? JSON.parse(job.missing_requirements) : [];
  job.unknowns = typeof job.unknowns === 'string' ? JSON.parse(job.unknowns) : [];
  job.reasons = typeof job.reasons === 'string' ? JSON.parse(job.reasons) : [];
  job.isShortlisted = Boolean(job.shortlist_id);

  return new Response(JSON.stringify({ success: true, data: job }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
