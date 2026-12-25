import { D1Client } from '../../../../src/lib/db';
import { ProfileFact } from '../../../../src/types';

interface Env {
  DB: any;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);
  const url = new URL(request.url);
  const category = url.searchParams.get('category');
  const state = url.searchParams.get('state');

  let sql = 'SELECT * FROM profile_facts WHERE 1=1';
  const params: unknown[] = [];

  if (category) {
    sql += ' AND category = ?';
    params.push(category);
  }
  if (state) {
    sql += ' AND state = ?';
    params.push(state);
  }
  sql += ' ORDER BY created_at DESC LIMIT 50';

  const facts = await db.query<ProfileFact>(sql, params, 50);

  return new Response(JSON.stringify({ success: true, data: facts }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);

  try {
    const body = (await request.json()) as Partial<ProfileFact>;
    if (!body.claim_text || !body.category) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'INVALID_INPUT', message: 'claim_text and category are required' } }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const id = `fact_${crypto.randomUUID()}`;
    const state = body.state || 'user-confirmed';
    const confidence = body.confidence !== undefined ? body.confidence : 1.0;

    await db.execute(
      `INSERT INTO profile_facts (id, category, claim_text, evidence_url, evidence_snippet, state, confidence, user_notes, last_reviewed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, DATETIME('now'))`,
      [
        id,
        body.category,
        body.claim_text.trim(),
        body.evidence_url || null,
        body.evidence_snippet || null,
        state,
        confidence,
        body.user_notes || null,
      ]
    );

    await db.logAuditEvent('FACT_CREATED', 'profile_facts', id, { category: body.category, state });

    return new Response(
      JSON.stringify({ success: true, data: { id, state, message: 'Fact created successfully' } }),
      { status: 201, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'INSERT_FAILED', message: (err as Error).message } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);
  const url = new URL(request.url);
  const id = url.searchParams.get('id');

  if (!id) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'MISSING_ID', message: 'Query parameter id is required' } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    const body = (await request.json()) as { state?: string; user_notes?: string };
    const updates: string[] = [];
    const params: unknown[] = [];

    if (body.state) {
      if (!['unverified', 'user-confirmed', 'rejected'].includes(body.state)) {
        return new Response(
          JSON.stringify({ success: false, error: { code: 'INVALID_STATE', message: 'Invalid state' } }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      updates.push('state = ?');
      params.push(body.state);
      updates.push("last_reviewed_at = DATETIME('now')");
    }

    if (body.user_notes !== undefined) {
      updates.push('user_notes = ?');
      params.push(body.user_notes);
    }

    if (updates.length === 0) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'NO_UPDATES', message: 'No fields provided to update' } }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    updates.push("updated_at = DATETIME('now')");
    params.push(id);

    await db.execute(`UPDATE profile_facts SET ${updates.join(', ')} WHERE id = ?`, params);
    await db.logAuditEvent('FACT_UPDATED', 'profile_facts', id, body);

    return new Response(
      JSON.stringify({ success: true, data: { id, message: 'Fact updated successfully' } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'UPDATE_FAILED', message: (err as Error).message } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);
  const url = new URL(request.url);
  const id = url.searchParams.get('id');

  if (!id) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'MISSING_ID', message: 'Query parameter id is required' } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  await db.execute('DELETE FROM profile_facts WHERE id = ?', [id]);
  await db.logAuditEvent('FACT_DELETED', 'profile_facts', id);

  return new Response(
    JSON.stringify({ success: true, data: { id, message: 'Fact deleted' } }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
