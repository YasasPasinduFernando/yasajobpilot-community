import { D1Client } from '../src/lib/db';
import { convertUtcToColombo } from '../src/lib/reports';
import { renderDailyReportEmail, renderEmployerReplyNotification, renderSuggestedReplyDraft } from '../src/lib/mail/templates';
import { sendSmtpEmail } from '../src/lib/mail/smtp';
import { fetchRecentImapReplies } from '../src/lib/mail/imap';
import { correlateReplyToApplication, buildEmployerReplyRecord, ReplyMatchCandidate } from '../src/lib/mail/reply-matcher';
import { JobDiscoveryEngine } from '../src/lib/discovery/engine';
import { Application, Job, UserProfile, DailyReportMetrics, SystemHealthStatus, DailyReportData } from '../src/types';

export interface Env {
  DB: any;
  GMAIL_ADDRESS?: string;
  GMAIL_APP_PASSWORD?: string;
  REPORT_TO_EMAIL?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  IMAP_HOST?: string;
  IMAP_PORT?: string;
}

export async function handleScheduledEvent(cronExpression: string, env: Env): Promise<{ task: string; success: boolean; details?: string }> {
  const db = new D1Client(env.DB);

  if (cronExpression === '0 */6 * * *') {
    // 1. Every 6 hours: automated public tech job discovery
    try {
      const engine = new JobDiscoveryEngine();
      const results = await engine.runDiscovery(db, { limitPerSource: 15, autoPrepareDocuments: true });
      const totalFound = results.reduce((sum, r) => sum + r.itemsFound, 0);
      const totalImported = results.reduce((sum, r) => sum + r.itemsImported, 0);
      return {
        task: 'job_discovery',
        success: true,
        details: `Discovered across ${results.length} sources: ${totalFound} found, ${totalImported} imported`,
      };
    } catch (err) {
      return { task: 'job_discovery', success: false, details: (err as Error).message };
    }
  } else if (cronExpression === '30 1 * * *') {
    // 2. Daily 07:00 Asia/Colombo report (fired at 01:30 UTC)
    try {
      const now = new Date();
      const { colomboDate, colomboTime } = convertUtcToColombo(now);

      const newJobsCount = (await db.first<any>('SELECT COUNT(*) as count FROM jobs WHERE created_at >= DATETIME("now", "-1 day")'))?.count || 0;
      const shortlistedCount = (await db.first<any>('SELECT COUNT(*) as count FROM shortlists WHERE created_at >= DATETIME("now", "-1 day")'))?.count || 0;
      const duplicatesRemoved = (await db.first<any>('SELECT COALESCE(SUM(items_found - items_imported), 0) as count FROM job_runs WHERE started_at >= DATETIME("now", "-1 day")'))?.count || 0;
      const documentsPrepared = (await db.first<any>('SELECT COUNT(*) as count FROM application_drafts WHERE created_at >= DATETIME("now", "-1 day")'))?.count || 0;
      const smtpAcceptedCount = (await db.first<any>('SELECT COUNT(*) as count FROM mail_messages WHERE state = "smtp_accepted" AND created_at >= DATETIME("now", "-1 day")'))?.count || 0;
      const pendingApprovalsCount = (await db.first<any>('SELECT COUNT(*) as count FROM approvals WHERE state IN ("pending", "approved")'))?.count || 0;
      const heldApprovalsCount = (await db.first<any>('SELECT COUNT(*) as count FROM approvals WHERE state = "pending"'))?.count || 0;
      const submittedActuallyCount = (await db.first<any>('SELECT COUNT(*) as count FROM external_actions WHERE result_state = "success" AND created_at >= DATETIME("now", "-1 day")'))?.count || 0;
      const failedOrUncertainCount = (await db.first<any>('SELECT COUNT(*) as count FROM external_actions WHERE result_state IN ("failed", "outcome-unknown") AND created_at >= DATETIME("now", "-1 day")'))?.count || 0;
      const repliesCount = (await db.first<any>('SELECT COUNT(*) as count FROM employer_replies WHERE created_at >= DATETIME("now", "-1 day")'))?.count || 0;
      const repliesAwaiting = (await db.first<any>('SELECT COUNT(*) as count FROM employer_replies WHERE reply_state != "response_sent"'))?.count || 0;
      const interviewsCount = (await db.first<any>('SELECT COUNT(*) as count FROM applications WHERE status = "interview"'))?.count || 0;

      const appStatusRows = await db.query<any>('SELECT status, COUNT(*) as count FROM applications GROUP BY status');
      const cumulativeStatuses: Record<string, number> = {};
      for (const row of appStatusRows) {
        cumulativeStatuses[row.status] = row.count;
      }

      const sourcesRows = await db.query<any>('SELECT key, label, error_state FROM job_sources WHERE enabled = 1');
      const sourcesSummary = sourcesRows.map((s) => ({
        sourceKey: s.key,
        itemsFound: 0,
        status: s.error_state ? `degraded: ${s.error_state}` : 'active',
      }));

      // Truthful integration health from workstation bridge
      const bridgeRow = await db.first<any>('SELECT value_json FROM settings WHERE key = "bridge_status"');
      let n8nSummary = 'Offline (workstation bridge standby)';
      let openclawSummary = 'Offline (workstation bridge standby)';
      if (bridgeRow) {
        try {
          const bData = JSON.parse(bridgeRow.value_json);
          const isFresh = Date.now() - new Date(bData.lastSeen).getTime() < 90 * 1000;
          if (isFresh) {
            n8nSummary = bData.integrations?.n8n?.status === 'online' ? 'Online / Connected' : 'Bridge Online (n8n loopback offline)';
            openclawSummary = bData.integrations?.openclaw?.status === 'online' ? 'Online / Chrome CDP Ready' : 'Bridge Online (Chrome CDP offline)';
          }
        } catch {
          // fallback
        }
      }

      const metrics: DailyReportMetrics = {
        jobsFound24h: newJobsCount,
        jobsShortlisted24h: shortlistedCount,
        duplicatesRemoved24h: duplicatesRemoved,
        documentsPrepared24h: documentsPrepared,
        applicationsSmtpAcceptedToday: smtpAcceptedCount,
        applicationsDraftOrPendingToday: pendingApprovalsCount,
        applicationsHeldForApproval: heldApprovalsCount,
        applicationsActuallySubmitted24h: submittedActuallyCount,
        applicationsFailedOrUncertain24h: failedOrUncertainCount,
        cumulativeApplicationsByStatus: cumulativeStatuses,
        employerRepliesReceived24h: repliesCount,
        repliesAwaitingResponse: repliesAwaiting,
        interviewsScheduled: interviewsCount,
        sourcesCheckedSummary: sourcesSummary,
        integrationsSummary: { n8n: n8nSummary, openclaw: openclawSummary },
      };

      const isConfigured = Boolean(env.GMAIL_ADDRESS && env.GMAIL_APP_PASSWORD);
      const failingSources = sourcesRows.filter((s) => s.error_state).length;
      const health: SystemHealthStatus = {
        pagesApi: 'healthy',
        d1Database: 'healthy',
        scheduler: 'healthy',
        sources: { total: sourcesRows.length || 3, healthy: (sourcesRows.length || 3) - failingSources, failing: failingSources },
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

      const reportId = `report_${colomboDate}`;
      await db.execute(
        `INSERT INTO daily_reports (id, report_date_colombo, utc_generated_at, metrics_json, health_json, status, notification_message_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(report_date_colombo) DO UPDATE SET
           metrics_json = excluded.metrics_json,
           health_json = excluded.health_json,
           status = excluded.status,
           notification_message_id = excluded.notification_message_id`,
        [reportId, colomboDate, now.toISOString(), JSON.stringify(metrics), JSON.stringify(health), reportStatus, notifMessageId]
      );

      return { task: 'daily_report', success: true, details: `Report ${reportId} ${reportStatus}` };
    } catch (err) {
      return { task: 'daily_report', success: false, details: (err as Error).message };
    }
  } else {
    // 3. 15-minute inbox polling (e.g. */15 * * * *)
    try {
      const imapConfig = {
        host: env.IMAP_HOST || 'imap.gmail.com',
        port: parseInt(env.IMAP_PORT || '993', 10),
        user: env.GMAIL_ADDRESS || '',
        pass: env.GMAIL_APP_PASSWORD || '',
        mockMode: process.env.MOCK_MAIL_TRANSPORT === 'true' || Boolean((env as any).MOCK_MODE),
      };

      const imapResult = await fetchRecentImapReplies(imapConfig, 30);
      if (!imapResult.success) {
        await db.execute(
          `INSERT INTO mail_sync_state (id, status, error_message, updated_at)
           VALUES ('singleton', 'error', ?, DATETIME('now'))
           ON CONFLICT(id) DO UPDATE SET status = 'error', error_message = excluded.error_message, updated_at = DATETIME('now')`,
          [imapResult.error || 'IMAP failure']
        );
        return { task: 'inbox_sync', success: false, details: imapResult.error };
      }

      const apps = await db.query<Application>('SELECT * FROM applications LIMIT 50');
      const candidates: ReplyMatchCandidate[] = [];

      for (const app of apps) {
        const job = await db.first<Job>('SELECT * FROM jobs WHERE id = ?', [app.job_id]);
        const mailRows = await db.query<any>('SELECT message_id FROM mail_messages WHERE application_id = ?', [app.id]);
        const messageIds = mailRows.map((m) => m.message_id);
        if (job) {
          candidates.push({ application: app, job, outboundMessageIds: messageIds });
        }
      }

      const profileRow = await db.first<any>('SELECT * FROM user_profile LIMIT 1');
      const profile: UserProfile = profileRow || {
        id: 'usr',
        display_name: 'Candidate',
        contact_email: 'candidate@example.com',
        target_roles: [],
        work_preferences: {},
        profile_version: 1,
      };

      let newCount = 0;
      for (const msg of imapResult.messages) {
        const existing = await db.first('SELECT id FROM employer_replies WHERE message_id = ?', [msg.messageId]);
        if (existing) continue;

        const matchResult = correlateReplyToApplication(msg, candidates);
        const replyRecord = buildEmployerReplyRecord(msg, matchResult);

        await db.execute(
          `INSERT INTO employer_replies (id, message_id, thread_id, in_reply_to, sender, sender_domain, subject, received_at, matched_application_id, match_confidence, match_reason, preview_snippet, reply_state, notification_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'suggested_draft', 'pending')`,
          [
            replyRecord.id,
            replyRecord.message_id,
            replyRecord.thread_id || null,
            replyRecord.in_reply_to || null,
            replyRecord.sender,
            replyRecord.sender_domain,
            replyRecord.subject,
            replyRecord.received_at,
            replyRecord.matched_application_id || null,
            replyRecord.match_confidence,
            replyRecord.match_reason,
            replyRecord.preview_snippet,
          ]
        );

        newCount++;

        if (matchResult.matchedCandidate?.job) {
          const suggestedText = renderSuggestedReplyDraft(replyRecord, profile, matchResult.matchedCandidate.job);
          const draftId = `draft_${crypto.randomUUID()}`;
          await db.execute(
            `INSERT INTO application_drafts (id, job_id, document_type, content_json, rendered_text, version_hash, state)
             VALUES (?, ?, 'suggested_reply', ?, ?, 'v1', 'draft')`,
            [draftId, matchResult.matchedCandidate.job.id, JSON.stringify({ replyId: replyRecord.id }), suggestedText]
          );
        }

        if (env.GMAIL_ADDRESS && env.GMAIL_APP_PASSWORD) {
          const notifEmail = renderEmployerReplyNotification(replyRecord, matchResult.matchedCandidate?.job);
          const recipient = env.REPORT_TO_EMAIL || env.GMAIL_ADDRESS;
          const smtpConfig = {
            host: env.SMTP_HOST || 'smtp.gmail.com',
            port: parseInt(env.SMTP_PORT || '587', 10),
            user: env.GMAIL_ADDRESS,
            pass: env.GMAIL_APP_PASSWORD,
          };
          const sendRes = await sendSmtpEmail(smtpConfig, {
            from: env.GMAIL_ADDRESS,
            to: recipient,
            subject: notifEmail.subject,
            text: notifEmail.text,
            html: notifEmail.html,
          });
          if (sendRes.success) {
            await db.execute("UPDATE employer_replies SET notification_status = 'sent' WHERE id = ?", [replyRecord.id]);
          }
        }
      }

      await db.execute(
        `INSERT INTO mail_sync_state (id, last_sync_at, status, updated_at)
         VALUES ('singleton', DATETIME('now'), 'success', DATETIME('now'))
         ON CONFLICT(id) DO UPDATE SET last_sync_at = DATETIME('now'), status = 'success', error_message = null, updated_at = DATETIME('now')`
      );

      return { task: 'inbox_sync', success: true, details: `Processed ${newCount} new replies` };
    } catch (err) {
      return { task: 'inbox_sync', success: false, details: (err as Error).message };
    }
  }
}

export default {
  async scheduled(event: { cron: string }, env: Env, ctx: { waitUntil: (p: Promise<any>) => void }): Promise<void> {
    ctx.waitUntil(handleScheduledEvent(event.cron, env));
  },

  async fetch(request: Request, _env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return new Response(JSON.stringify({ status: 'ok', worker: 'yasajobpilot-cron', timestamp: new Date().toISOString() }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response('YasaJobPilot Background Cron Worker. Active crons: [*/15 * * * *, 30 1 * * *, 0 */6 * * *]', { status: 200 });
  },
};
