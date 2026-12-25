import { D1Client } from '../../../../src/lib/db';

interface Env {
  DB: any;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);
  const url = new URL(request.url);

  const search = url.searchParams.get('search');
  const status = url.searchParams.get('status');
  const remoteOnly = url.searchParams.get('remote') === 'true';
  const minScore = parseInt(url.searchParams.get('minScore') || '0', 10);
  const limit = Math.min(50, parseInt(url.searchParams.get('limit') || '25', 10));

  let sql = `
    SELECT j.*, s.score, s.confidence, s.component_scores, s.matched_requirements, s.reasons,
           sh.id as shortlist_id
    FROM jobs j
    LEFT JOIN job_scores s ON j.id = s.job_id
    LEFT JOIN shortlists sh ON j.id = sh.job_id
    WHERE 1=1
  `;
  const params: unknown[] = [];

  if (search) {
    sql += ` AND (j.title LIKE ? OR j.employer LIKE ? OR j.description LIKE ?)`;
    const searchPattern = `%${search}%`;
    params.push(searchPattern, searchPattern, searchPattern);
  }

  if (status) {
    sql += ` AND j.status = ?`;
    params.push(status);
  }

  if (remoteOnly) {
    sql += ` AND j.work_arrangement = 'remote'`;
  }

  if (minScore > 0) {
    sql += ` AND s.score >= ?`;
    params.push(minScore);
  }

  sql += ` ORDER BY j.created_at DESC LIMIT ?`;
  params.push(limit);

  let jobs = await db.query<any>(sql, params, limit);

  // Parse JSON fields
  jobs = jobs.map((j) => ({
    ...j,
    skills: typeof j.skills === 'string' ? JSON.parse(j.skills) : j.skills || [],
    component_scores: typeof j.component_scores === 'string' ? JSON.parse(j.component_scores) : null,
    matched_requirements: typeof j.matched_requirements === 'string' ? JSON.parse(j.matched_requirements) : [],
    reasons: typeof j.reasons === 'string' ? JSON.parse(j.reasons) : [],
    isShortlisted: Boolean(j.shortlist_id),
  }));

  return new Response(JSON.stringify({ success: true, data: jobs }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
