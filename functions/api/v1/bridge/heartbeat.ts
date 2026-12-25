import { D1Client } from '../../../../src/lib/db';

interface Env {
  DB: any;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);

  try {
    const payload = (await request.json()) as any;
    if (!payload || !payload.bridgeId) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'BAD_REQUEST', message: 'Missing bridgeId in heartbeat payload' } }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const bridgeData = {
      bridgeId: payload.bridgeId,
      status: 'online',
      lastSeen: new Date().toISOString(),
      device: payload.device || { platform: 'unknown', hostname: 'workstation', nodeVersion: 'unknown' },
      integrations: {
        n8n: payload.integrations?.n8n || { configured: false, endpoint: 'http://127.0.0.1:5678', status: 'offline' },
        openclaw: payload.integrations?.openclaw || { configured: false, endpoint: 'http://127.0.0.1:9222', status: 'offline', activeTasksCount: 0 },
      },
    };

    // Store in D1 settings
    await db.execute(
      `INSERT INTO settings (key, value_json, updated_at)
       VALUES ('bridge_status', ?, DATETIME('now'))
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = DATETIME('now')`,
      [JSON.stringify(bridgeData)]
    );

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          bridgeId: bridgeData.bridgeId,
          status: 'online',
          acknowledgedAt: bridgeData.lastSeen,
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
