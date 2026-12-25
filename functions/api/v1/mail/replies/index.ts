import { D1Client } from '../../../../../src/lib/db';

interface Env {
  DB: any;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);
  const url = new URL(request.url);
  const state = url.searchParams.get('state');

  let sql = `
    SELECT r.*, j.title as job_title, j.employer as job_employer,
           ad.rendered_text as suggested_reply_text
    FROM employer_replies r
    LEFT JOIN applications a ON r.matched_application_id = a.id
    LEFT JOIN jobs j ON a.job_id = j.id
    LEFT JOIN application_drafts ad ON ad.job_id = j.id AND ad.document_type = 'suggested_reply'
    WHERE 1=1
  `;
  const params: unknown[] = [];

  if (state) {
    sql += ' AND r.reply_state = ?';
    params.push(state);
  }
  sql += ' ORDER BY r.received_at DESC LIMIT 50';

  const replies = await db.query<any>(sql, params, 50);

  return new Response(JSON.stringify({ success: true, data: replies }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
