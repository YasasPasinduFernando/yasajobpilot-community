import { D1Client } from '../../../../src/lib/db';
import { AutomationPolicySettings, DEFAULT_AUTOMATION_POLICY } from '../../../../src/types/automation';

interface Env {
  DB: any;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env } = context;
  const db = new D1Client(env.DB);

  const row = await db.first<any>('SELECT value_json, updated_at FROM settings WHERE key = "automation_policy"');
  let policy: AutomationPolicySettings = DEFAULT_AUTOMATION_POLICY;

  if (row) {
    try {
      policy = { ...DEFAULT_AUTOMATION_POLICY, ...JSON.parse(row.value_json), updatedAt: row.updated_at };
    } catch {
      policy = DEFAULT_AUTOMATION_POLICY;
    }
  }

  return new Response(JSON.stringify({ success: true, data: policy }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);

  try {
    const body = (await request.json()) as Partial<AutomationPolicySettings>;

    // Fetch existing
    const row = await db.first<any>('SELECT value_json FROM settings WHERE key = "automation_policy"');
    let current: AutomationPolicySettings = DEFAULT_AUTOMATION_POLICY;
    if (row) {
      try {
        current = { ...DEFAULT_AUTOMATION_POLICY, ...JSON.parse(row.value_json) };
      } catch {
        // fallback
      }
    }

    // Safety Gate: Auto-Apply Mode requires explicit confirmation
    if (body.mode === 'auto_apply' && !body.autoApplyExplicitConsentConfirmed && !current.autoApplyExplicitConsentConfirmed) {
      return new Response(
        JSON.stringify({
          success: false,
          error: {
            code: 'CONSENT_REQUIRED',
            message: 'Switching to Auto-Apply mode requires explicit confirmation of the automation policy and safety guardrails.',
          },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const updated: AutomationPolicySettings = {
      ...current,
      ...body,
      updatedAt: new Date().toISOString(),
    };

    await db.execute(
      `INSERT INTO settings (key, value_json, updated_at)
       VALUES ('automation_policy', ?, DATETIME('now'))
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = DATETIME('now')`,
      [JSON.stringify(updated)]
    );

    await db.logAuditEvent('AUTOMATION_POLICY_UPDATED', 'settings', 'automation_policy', {
      mode: updated.mode,
      scheduledDiscoveryEnabled: updated.scheduledDiscoveryEnabled,
      dailyApplicationLimit: updated.dailyApplicationLimit,
    });

    return new Response(JSON.stringify({ success: true, data: updated }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: { code: 'SAVE_FAILED', message: err.message || 'Failed to save automation policy' },
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
