import { D1Client } from '../../../../../src/lib/db';
import { buildMockDailyReportData } from '../../../../../src/lib/reports';

interface Env {
  DB: any;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env } = context;
  const db = new D1Client(env.DB);

  const row = await db.first<any>('SELECT * FROM daily_reports ORDER BY created_at DESC LIMIT 1');

  if (row) {
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          id: row.id,
          reportDateColombo: row.report_date_colombo,
          utcGeneratedAt: row.utc_generated_at,
          metrics: JSON.parse(row.metrics_json),
          health: JSON.parse(row.health_json),
          status: row.status,
          notificationMessageId: row.notification_message_id,
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // Synthesize initial mock report if no report run yet
  const initialData = buildMockDailyReportData();
  return new Response(
    JSON.stringify({ success: true, data: initialData }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
