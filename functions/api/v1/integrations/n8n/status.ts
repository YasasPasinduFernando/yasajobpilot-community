import { D1Client } from '../../../../../src/lib/db';
import { N8nIntegrationStatus } from '../../../../../src/types/integration';

interface Env {
  DB: any;
  N8N_WEBHOOK_URL?: string;
  N8N_API_KEY?: string;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env } = context;
  const db = new D1Client(env.DB);

  // Read status reported by the workstation agent bridge
  const bridgeRow = await db.first<any>('SELECT value_json FROM settings WHERE key = "bridge_status"');
  let bridgeData: any = null;
  if (bridgeRow) {
    try {
      bridgeData = JSON.parse(bridgeRow.value_json);
    } catch {
      // Fallback
    }
  }

  const lastSeenMs = bridgeData?.lastSeen ? new Date(bridgeData.lastSeen).getTime() : 0;
  const isBridgeFresh = Date.now() - lastSeenMs < 90 * 1000;

  let responseData: N8nIntegrationStatus;

  if (isBridgeFresh && bridgeData?.integrations?.n8n) {
    const bridgeN8n = bridgeData.integrations.n8n;
    responseData = {
      configured: Boolean(bridgeN8n.endpoint || env.N8N_WEBHOOK_URL),
      endpoint: bridgeN8n.endpoint || 'http://127.0.0.1:5678',
      status: bridgeN8n.status || 'offline',
      latencyMs: bridgeN8n.latencyMs,
      version: bridgeN8n.version,
      lastTestedAt: bridgeData.lastSeen,
      errorMessage: bridgeN8n.errorMessage,
      setupInstructions:
        'To run n8n locally on your workstation: Run "npx n8n" or "docker run -d --name n8n -p 5678:5678 n8nio/n8n". Keep port 5678 bound to loopback; the local bridge connects privately.',
    };
  } else {
    responseData = {
      configured: false,
      endpoint: 'http://127.0.0.1:5678',
      status: 'offline',
      lastTestedAt: bridgeData?.lastSeen || undefined,
      errorMessage: isBridgeFresh
        ? 'n8n integration not detected on workstation.'
        : 'Workstation Bridge offline. Run "node scripts/local-bridge.mjs" on your workstation to report local service status.',
      setupInstructions:
        '1. Start n8n locally on your workstation: "npx n8n"\n2. Start the bridge: "node scripts/local-bridge.mjs". Never expose n8n to the public internet.',
    };
  }

  return new Response(JSON.stringify({ success: true, data: responseData }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
