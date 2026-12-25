import { D1Client } from '../../../../src/lib/db';
import { JobDiscoveryEngine } from '../../../../src/lib/discovery/engine';

interface Env {
  DB: any;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);

  try {
    let body: any = {};
    try {
      body = await request.json();
    } catch {
      // Empty or no body is permitted
    }

    const engine = new JobDiscoveryEngine();
    const results = await engine.runDiscovery(db, {
      sourceKeys: body.sourceKeys,
      limitPerSource: body.limitPerSource || 15,
      autoPrepareDocuments: body.autoPrepareDocuments ?? true,
      minScoreForDocs: body.minScoreForDocs || 60,
    });

    const totalImported = results.reduce((acc, r) => acc + r.itemsImported, 0);
    const totalUpdated = results.reduce((acc, r) => acc + r.itemsUpdated, 0);
    const totalFound = results.reduce((acc, r) => acc + r.itemsFound, 0);

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          results,
          totalFound,
          totalImported,
          totalUpdated,
          message: `Job discovery completed: ${totalImported} new vacancies imported, ${totalUpdated} updated.`,
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: { code: 'DISCOVERY_FAILED', message: err.message || 'Discovery engine execution failed' },
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env } = context;
  const db = new D1Client(env.DB);

  const sources = await db.query<any>('SELECT * FROM job_sources ORDER BY created_at ASC');
  const recentRuns = await db.query<any>('SELECT * FROM job_runs ORDER BY started_at DESC LIMIT 10');

  return new Response(
    JSON.stringify({
      success: true,
      data: {
        sources,
        recentRuns,
      },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
