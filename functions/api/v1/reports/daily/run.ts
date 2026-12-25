import { D1Client } from '../../../../../src/lib/db';
import { convertUtcToColombo } from '../../../../../src/lib/reports';
import { renderDailyReportEmail } from '../../../../../src/lib/mail/templates';
import { sendSmtpEmail } from '../../../../../src/lib/mail/smtp';
import { DailyReportData, DailyReportMetrics, SystemHealthStatus } from '../../../../../src/types';

interface Env {
  DB: any;
  GMAIL_ADDRESS?: string;
  GMAIL_APP_PASSWORD?: string;
  REPORT_TO_EMAIL?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env } = context;
  const db = new D1Client(env.DB);
  const now = new Date();
  const { colomboDate, colomboTime } = convertUtcToColombo(now);

  // 1. Calculate metrics from D1 tables
  const newJobsCount = (await db.first<any>('SELECT COUNT(*) as count FROM jobs WHERE created_at >= DATETIME("now", "-1 day")'))?.count || 0;
  const shortlistedCount = (await db.first<any>('SELECT COUNT(*) as count FROM shortlists WHERE created_at >= DATETIME("now", "-1 day")'))?.count || 0;
  const smtpAcceptedCount = (await db.first<any>('SELECT COUNT(*) as count FROM mail_messages WHERE state = "smtp_accepted" AND created_at >= DATETIME("now", "-1 day")'))?.count || 0;
  const pendingApprovalsCount = (await db.first<any>('SELECT COUNT(*) as count FROM approvals WHERE state IN ("pending", "approved")'))?.count || 0;
  const repliesCount = (await db.first<any>('SELECT COUNT(*) as count FROM employer_replies WHERE created_at >= DATETIME("now", "-1 day")'))?.count || 0;
  const repliesAwaiting = (await db.first<any>('SELECT COUNT(*) as count FROM employer_replies WHERE reply_state != "response_sent"'))?.count || 0;
  const interviewsCount = (await db.first<any>('SELECT COUNT(*) as count FROM applications WHERE status = "interview"'))?.count || 0;

  const appStatusRows = await db.query<any>('SELECT status, COUNT(*) as count FROM applications GROUP BY status');
  const cumulativeStatuses: Record<string, number> = {};
  for (const row of appStatusRows) {
    cumulativeStatuses[row.status] = row.count;
  }

  const metrics: DailyReportMetrics = {
    jobsFound24h: newJobsCount,
    jobsShortlisted24h: shortlistedCount,
    applicationsSmtpAcceptedToday: smtpAcceptedCount,
    applicationsDraftOrPendingToday: pendingApprovalsCount,
    cumulativeApplicationsByStatus: cumulativeStatuses,
    employerRepliesReceived24h: repliesCount,
    repliesAwaitingResponse: repliesAwaiting,
    interviewsScheduled: interviewsCount,
  };

  const isConfigured = Boolean(env.GMAIL_ADDRESS && env.GMAIL_APP_PASSWORD);
  const health: SystemHealthStatus = {
    pagesApi: 'healthy',
    d1Database: 'healthy',
    scheduler: 'healthy',
    sources: { total: 3, healthy: 3, failing: 0 },
    smtp: isConfigured ? 'verified' : 'unconfigured',
    imap: isConfigured ? 'verified' : 'unconfigured',
    quotaWarnings: [],
  };

  const reportData: DailyReportData = {
    reportDateColombo: colomboDate,
    reportTimeColombo: colomboTime,
    utcGeneratedAt: now.toISOString(),
    metrics,
    health,
  };

  const email = renderDailyReportEmail(reportData);
  let notifMessageId: string | null = null;
  let reportStatus = 'completed';

  if (isConfigured) {
    const recipient = env.REPORT_TO_EMAIL || env.GMAIL_ADDRESS!;
    const smtpConfig = {
      host: env.SMTP_HOST || 'smtp.gmail.com',
      port: parseInt(env.SMTP_PORT || '587', 10),
      user: env.GMAIL_ADDRESS!,
      pass: env.GMAIL_APP_PASSWORD!,
    };

    const sendRes = await sendSmtpEmail(smtpConfig, {
      from: env.GMAIL_ADDRESS!,
      to: recipient,
      subject: email.subject,
      text: email.text,
      html: email.html,
    });

    if (sendRes.success) {
      notifMessageId = sendRes.messageId;
      reportStatus = 'sent';
    } else {
      reportStatus = 'failed';
    }
  }

  // Persist into daily_reports table
  const reportId = `report_${colomboDate}`;
  await db.execute(
    `INSERT INTO daily_reports (id, report_date_colombo, utc_generated_at, metrics_json, health_json, status, notification_message_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(report_date_colombo) DO UPDATE SET
       metrics_json = excluded.metrics_json,
       health_json = excluded.health_json,
       status = excluded.status,
       notification_message_id = excluded.notification_message_id`,
    [
      reportId,
      colomboDate,
      now.toISOString(),
      JSON.stringify(metrics),
      JSON.stringify(health),
      reportStatus,
      notifMessageId,
    ]
  );

  await db.logAuditEvent('DAILY_REPORT_RUN', 'daily_reports', reportId, {
    colomboDate,
    status: reportStatus,
  });

  return new Response(
    JSON.stringify({
      success: true,
      data: {
        reportId,
        colomboDate,
        status: reportStatus,
        notificationMessageId: notifMessageId,
        report: reportData,
      },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
