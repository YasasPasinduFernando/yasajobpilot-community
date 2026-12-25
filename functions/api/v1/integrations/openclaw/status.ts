import { D1Client } from '../../../../../src/lib/db';
import { OpenClawIntegrationStatus } from '../../../../../src/types/integration';

interface Env {
  DB: any;
  OPENCLAW_ENDPOINT?: string;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env } = context;
  const db = new D1Client(env.DB);

  // Count active pending tasks in settings
  const tasksRow = await db.first<any>('SELECT value_json FROM settings WHERE key = "openclaw_tasks"');
  let activeTasksCount = 0;
  if (tasksRow) {
    try {
      const tasks = JSON.parse(tasksRow.value_json);
      activeTasksCount = tasks.filter((t: any) =>
        ['Queued', 'Running', 'Awaiting Human Input', 'Ready to Submit'].includes(t.state)
      ).length;
    } catch {
      // Ignore
    }
  }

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

  let responseData: OpenClawIntegrationStatus;

  if (isBridgeFresh && bridgeData?.integrations?.openclaw) {
    const bridgeOpenclaw = bridgeData.integrations.openclaw;
    responseData = {
      configured: Boolean(bridgeOpenclaw.endpoint || env.OPENCLAW_ENDPOINT),
      endpoint: bridgeOpenclaw.endpoint || 'http://127.0.0.1:9222',
      status: bridgeOpenclaw.status || 'offline',
      browserType: bridgeOpenclaw.browserType,
      activeTasksCount,
      lastTestedAt: bridgeData.lastSeen,
      errorMessage: bridgeOpenclaw.errorMessage,
      setupInstructions:
        'To run OpenClaw locally on your workstation: Launch Chrome with remote debugging on loopback:\n"google-chrome --remote-debugging-port=9222 --remote-debugging-address=127.0.0.1"\nThe local workstation bridge communicates over loopback.',
    };
  } else {
    responseData = {
      configured: false,
      endpoint: 'http://127.0.0.1:9222',
      status: 'offline',
      activeTasksCount,
      lastTestedAt: bridgeData?.lastSeen || undefined,
      errorMessage: isBridgeFresh
        ? 'OpenClaw / Chrome CDP runner not detected on workstation.'
        : 'Workstation Bridge offline. Run "node scripts/local-bridge.mjs" on your workstation to report local browser runner status.',
      setupInstructions:
        '1. Launch Chrome with CDP on loopback: "google-chrome --remote-debugging-port=9222"\n2. Start the workstation bridge: "node scripts/local-bridge.mjs". Never expose CDP port to the internet.',
    };
  }

  return new Response(JSON.stringify({ success: true, data: responseData }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
