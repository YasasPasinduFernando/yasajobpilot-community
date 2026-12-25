import { D1Client } from '../../../../../../src/lib/db';

interface Env {
  DB: any;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { params, request, env } = context;
  const taskId = params.id as string;
  const db = new D1Client(env.DB);

  try {
    const payload = (await request.json().catch(() => ({}))) as any;
    const { outcome, approvalId, jobId, resultSummary, errorMessage, idempotencyKey } = payload;

    if (!outcome || !['success', 'failed', 'needs_input'].includes(outcome)) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'BAD_REQUEST', message: 'Valid outcome (success, failed, needs_input) is required' } }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const actionId = `act_${crypto.randomUUID()}`;
    const resultState = outcome === 'success' ? 'success' : outcome === 'failed' ? 'failed' : 'outcome-unknown';

    // Record action execution in external_actions table
    await db.execute(
      `INSERT INTO external_actions (id, approval_id, action_type, destination, payload_summary, result_state, error_message, idempotency_key, executed_at, created_at)
       VALUES (?, ?, 'bridge_execution', ?, ?, ?, ?, ?, DATETIME('now'), DATETIME('now'))`,
      [
        actionId,
        approvalId || null,
        payload.destination || 'workstation_bridge',
        resultSummary || 'Executed by local workstation bridge',
        resultState,
        errorMessage || null,
        idempotencyKey || `idem_${taskId}`,
      ]
    );

    if (outcome === 'success') {
      if (approvalId) {
        await db.execute(
          `UPDATE approvals SET state = 'executed', executed_at = DATETIME('now') WHERE id = ?`,
          [approvalId]
        );
      }
      if (jobId) {
        await db.execute(
          `UPDATE applications SET status = 'applied', applied_at = DATETIME('now'), updated_at = DATETIME('now') WHERE job_id = ?`,
          [jobId]
        );
      }
    }

    await db.logAuditEvent('BRIDGE_TASK_COMPLETED', 'external_actions', actionId, {
      taskId,
      outcome,
      approvalId,
      jobId,
    });

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          taskId,
          actionId,
          resultState,
          completedAt: new Date().toISOString(),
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
