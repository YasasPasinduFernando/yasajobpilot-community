import { D1Client } from '../../../../src/lib/db';

interface Env {
  DB: any;
}

const DEFAULT_SOURCES = [
  {
    id: 'src_manual',
    key: 'manual-url',
    label: 'Manual Job URL Importer',
    base_url: '',
    source_type: 'manual',
    enabled: 1,
    access_policy_note: 'Direct user-entered vacancy URLs.',
  },
  {
    id: 'src_rss_remote',
    key: 'rss-remoteok',
    label: 'RemoteOK Tech Feed',
    base_url: 'https://remoteok.com/remote-engineer-jobs.rss',
    source_type: 'rss',
    enabled: 1,
    access_policy_note: 'Public RSS feed with attribution.',
  },
  {
    id: 'src_sri_lanka_tech',
    key: 'lk-tech-jobs',
    label: 'Sri Lanka Tech Careers Portal',
    base_url: 'https://topjobs.lk',
    source_type: 'public-page',
    enabled: 1,
    access_policy_note: 'Permitted public listings. Respects robots.txt and rate limits.',
  },
];

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env } = context;
  const db = new D1Client(env.DB);

  let sources = await db.query<any>('SELECT * FROM job_sources ORDER BY created_at ASC');

  if (sources.length === 0) {
    for (const src of DEFAULT_SOURCES) {
      await db.execute(
        `INSERT INTO job_sources (id, key, label, base_url, source_type, enabled, access_policy_note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [src.id, src.key, src.label, src.base_url, src.source_type, src.enabled, src.access_policy_note]
      );
    }
    sources = await db.query<any>('SELECT * FROM job_sources ORDER BY created_at ASC');
  }

  return new Response(JSON.stringify({ success: true, data: sources }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);
  const url = new URL(request.url);
  const id = url.searchParams.get('id');

  if (!id) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'MISSING_ID', message: 'Source id is required' } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    const body = (await request.json()) as { enabled?: boolean | number };
    const enabledVal = body.enabled ? 1 : 0;

    await db.execute(
      `UPDATE job_sources SET enabled = ?, updated_at = DATETIME('now') WHERE id = ?`,
      [enabledVal, id]
    );

    return new Response(
      JSON.stringify({ success: true, data: { id, enabled: enabledVal } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'UPDATE_FAILED', message: (err as Error).message } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
