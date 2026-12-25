import { D1Client } from '../../../../../src/lib/db';

interface Env {
  DB: any;
  N8N_WEBHOOK_URL?: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);

  try {
    const body = (await request.json()) as {
      taskType: string;
      jobId?: string;
      payload?: Record<string, unknown>;
    };

    const settingRow = await db.first<any>('SELECT value_json FROM settings WHERE key = "integration_n8n"');
    let endpoint = env.N8N_WEBHOOK_URL || 'http://127.0.0.1:5678/webhook/jobpilot';
    if (settingRow) {
      try {
        const parsed = JSON.parse(settingRow.value_json);
        if (parsed.webhookUrl) endpoint = parsed.webhookUrl;
        else if (parsed.endpoint) endpoint = `${parsed.endpoint.replace(/\/+$/, '')}/webhook/jobpilot`;
      } catch {
        // Fallback
      }
    }

    const taskId = `task_${crypto.randomUUID()}`;
    const idempotencyKey = `idemp_${crypto.randomUUID()}`;

    const webhookPayload = {
      schemaVersion: '1.0',
      taskId,
      taskType: body.taskType || 'job_discovery',
      jobId: body.jobId,
      dispatchedAt: new Date().toISOString(),
      idempotencyKey,
      payload: body.payload || {},
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);

    let dispatchSuccess = false;
    let responseText = '';

    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(webhookPayload),
        signal: controller.signal,
      });

      dispatchSuccess = resp.ok;
      responseText = await resp.text();
    } catch (err: any) {
      dispatchSuccess = false;
      responseText = `Failed to contact n8n webhook at ${endpoint}: ${err.message || 'Offline'}`;
    } finally {
      clearTimeout(timeout);
    }

    await db.logAuditEvent('N8N_WORKFLOW_TRIGGERED', 'integration', taskId, {
      taskType: body.taskType,
      endpoint,
      dispatchSuccess,
      response: responseText.slice(0, 300),
    });

    return new Response(
      JSON.stringify({
        success: dispatchSuccess,
        data: {
          taskId,
          idempotencyKey,
          endpoint,
          dispatchSuccess,
          response: responseText.slice(0, 500),
          message: dispatchSuccess
            ? 'n8n workflow triggered successfully.'
            : 'n8n service is currently offline or webhook URL is unreachable.',
        },
      }),
      { status: dispatchSuccess ? 200 : 502, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: { code: 'TRIGGER_FAILED', message: err.message || 'Failed to dispatch n8n trigger' },
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
