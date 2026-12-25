import { D1Client } from '../../../../../src/lib/db';

interface Env {
  DB: any;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { params, env, request } = context;
  const db = new D1Client(env.DB);
  const approvalId = params.id as string;
  const approver = request.headers.get('x-authenticated-user') || 'user';

  const approval = await db.first<any>('SELECT * FROM approvals WHERE id = ?', [approvalId]);
  if (!approval) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'NOT_FOUND', message: 'Approval record not found' } }),
      { status: 404, headers: { 'Content-Type': 'application/json' } }
    );
  }

  if (approval.state === 'executed') {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'ALREADY_EXECUTED', message: 'Action has already been executed' } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  await db.execute(
    `UPDATE approvals SET state = 'approved', approver = ?, decided_at = DATETIME('now') WHERE id = ?`,
    [approver, approvalId]
  );

  await db.logAuditEvent('APPROVAL_GRANTED', 'approvals', approvalId, { approver });

  return new Response(
    JSON.stringify({ success: true, data: { id: approvalId, state: 'approved' } }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
