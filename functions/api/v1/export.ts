import { D1Client } from '../../../src/lib/db';

interface Env {
  DB: any;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);
  const url = new URL(request.url);
  const format = url.searchParams.get('format') || 'json';

  const profile = await db.first('SELECT * FROM user_profile LIMIT 1');
  const facts = await db.query('SELECT * FROM profile_facts LIMIT 50');
  const jobs = await db.query('SELECT * FROM jobs LIMIT 50');
  const applications = await db.query('SELECT * FROM applications LIMIT 50');
  const audits = await db.query('SELECT * FROM audit_events ORDER BY created_at DESC LIMIT 50');

  const exportData = {
    exportedAt: new Date().toISOString(),
    profile,
    facts,
    jobs,
    applications,
    recentAuditEvents: audits,
  };

  if (format === 'csv') {
    // Generate simple CSV for jobs
    const headers = ['id', 'title', 'employer', 'location', 'work_arrangement', 'application_route', 'status', 'created_at'];
    const rows = (jobs as any[]).map((j) => [
      j.id,
      `"${(j.title || '').replace(/"/g, '""')}"`,
      `"${(j.employer || '').replace(/"/g, '""')}"`,
      `"${(j.location || '').replace(/"/g, '""')}"`,
      j.work_arrangement,
      j.application_route,
      j.status,
      j.created_at,
    ].join(','));

    const csv = [headers.join(','), ...rows].join('\r\n');
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': 'attachment; filename="yasajobpilot_jobs.csv"',
      },
    });
  }

  return new Response(JSON.stringify(exportData, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': 'attachment; filename="yasajobpilot_export.json"',
    },
  });
};

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);

  try {
    const body = (await request.json()) as { confirmed: boolean };
    if (!body.confirmed) {
      return new Response(
        JSON.stringify({
          success: false,
          error: { code: 'CONFIRMATION_REQUIRED', message: 'Full account reset requires confirmed: true' },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Reset user data while preserving schema and essential tables
    await db.execute('DELETE FROM profile_facts');
    await db.execute('DELETE FROM jobs');
    await db.execute('DELETE FROM shortlists');
    await db.execute('DELETE FROM application_drafts');
    await db.execute('DELETE FROM approvals');
    await db.execute('DELETE FROM approval_attachments');
    await db.execute('DELETE FROM applications');
    await db.execute('DELETE FROM employer_replies');
    await db.execute('DELETE FROM mail_messages');

    await db.logAuditEvent('DATA_RESET', 'system', 'all', { confirmed: true });

    return new Response(
      JSON.stringify({ success: true, data: { message: 'All personal search data reset successfully.' } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'RESET_FAILED', message: (err as Error).message } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
