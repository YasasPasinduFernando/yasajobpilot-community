import { D1Client } from '../../../../src/lib/db';
import { BridgeStatus } from '../../../../src/types/integration';

interface Env {
  DB: any;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env } = context;
  const db = new D1Client(env.DB);

  const row = await db.first<any>('SELECT value_json, updated_at FROM settings WHERE key = "bridge_status"');
  if (!row) {
    const offlineStatus: BridgeStatus = {
      status: 'offline',
      bridgeId: 'not_configured',
      errorMessage: 'Local YasaJobPilot Workstation Bridge has not connected yet. Run "node scripts/local-bridge.mjs" on your workstation.',
      integrations: {
        n8n: {
          configured: false,
          endpoint: 'http://127.0.0.1:5678',
          status: 'offline',
          errorMessage: 'Workstation Bridge offline. Cannot probe local n8n service.',
          setupInstructions: 'Start the workstation bridge with: node scripts/local-bridge.mjs',
        },
        openclaw: {
          configured: false,
          endpoint: 'http://127.0.0.1:9222',
          status: 'offline',
          activeTasksCount: 0,
          errorMessage: 'Workstation Bridge offline. Cannot probe local OpenClaw / Chrome CDP.',
          setupInstructions: 'Start Chrome with remote debugging: google-chrome --remote-debugging-port=9222',
        },
      },
    };
    return new Response(JSON.stringify({ success: true, data: offlineStatus }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let bridgeData: any = {};
  try {
    bridgeData = JSON.parse(row.value_json);
  } catch {
    // Malformed JSON fallback
  }

  // Check freshness (heartbeat must be received within last 90 seconds)
  const lastSeenMs = bridgeData.lastSeen ? new Date(bridgeData.lastSeen).getTime() : 0;
  const isFresh = Date.now() - lastSeenMs < 90 * 1000;
  const liveStatus: 'online' | 'offline' = isFresh ? 'online' : 'offline';

  const n8nStatus = bridgeData.integrations?.n8n || {
    configured: false,
    endpoint: 'http://127.0.0.1:5678',
    status: 'offline',
  };
  const openclawStatus = bridgeData.integrations?.openclaw || {
    configured: false,
    endpoint: 'http://127.0.0.1:9222',
    status: 'offline',
    activeTasksCount: 0,
  };

  if (!isFresh) {
    n8nStatus.status = 'offline';
    n8nStatus.errorMessage = `Workstation Bridge went offline (${Math.round((Date.now() - lastSeenMs) / 1000)}s ago). Local status unknown.`;
    openclawStatus.status = 'offline';
    openclawStatus.errorMessage = `Workstation Bridge went offline (${Math.round((Date.now() - lastSeenMs) / 1000)}s ago). Local status unknown.`;
  }

  const responseData: BridgeStatus = {
    status: liveStatus,
    bridgeId: bridgeData.bridgeId || 'brg_workstation',
    lastSeen: bridgeData.lastSeen,
    device: bridgeData.device,
    integrations: {
      n8n: n8nStatus,
      openclaw: openclawStatus,
    },
    errorMessage: isFresh
      ? undefined
      : `Bridge disconnected: last heartbeat was ${new Date(lastSeenMs).toLocaleString()} Asia/Colombo`,
  };

  return new Response(JSON.stringify({ success: true, data: responseData }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
