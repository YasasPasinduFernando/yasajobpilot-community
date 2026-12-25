import { DailyReportData, EmployerReplyRecord, Job, UserProfile } from '../../types';

export function renderDailyReportEmail(data: DailyReportData): {
  subject: string;
  text: string;
  html: string;
} {
  const subject = `📊 [YasaJobPilot] Daily Jobs & System Health | ${data.reportDateColombo}`;

  const text = `
YasaJobPilot Daily Digest - ${data.reportDateColombo} (${data.reportTimeColombo})
Generated at: ${data.utcGeneratedAt} UTC
--------------------------------------------------

1. TODAY'S APPLICATION ACTIVITY
• Applications Accepted by SMTP Today: ${data.metrics.applicationsSmtpAcceptedToday}
• Applications in Draft / Pending Approval: ${data.metrics.applicationsDraftOrPendingToday}
${data.metrics.applicationsHeldForApproval !== undefined ? `• Applications Held for Approval: ${data.metrics.applicationsHeldForApproval}\n` : ''}${data.metrics.applicationsActuallySubmitted24h !== undefined ? `• Applications Actually Submitted (24h): ${data.metrics.applicationsActuallySubmitted24h}\n` : ''}${data.metrics.applicationsFailedOrUncertain24h !== undefined ? `• Submissions Failed / Uncertain (24h): ${data.metrics.applicationsFailedOrUncertain24h}\n` : ''}• New Jobs Discovered (Last 24h): ${data.metrics.jobsFound24h}
• Jobs Shortlisted (Last 24h): ${data.metrics.jobsShortlisted24h}
${data.metrics.documentsPrepared24h !== undefined ? `• Documents Prepared (Last 24h): ${data.metrics.documentsPrepared24h}\n` : ''}${data.metrics.duplicatesRemoved24h !== undefined ? `• Duplicate Vacancies Filtered: ${data.metrics.duplicatesRemoved24h}\n` : ''}
2. EMPLOYER REPLIES & PIPELINE
• Inbound Employer Replies (Last 24h): ${data.metrics.employerRepliesReceived24h}
• Replies Awaiting Your Response: ${data.metrics.repliesAwaitingResponse}
• Interviews Scheduled / Active: ${data.metrics.interviewsScheduled}

3. CUMULATIVE APPLICATION TOTALS
${Object.entries(data.metrics.cumulativeApplicationsByStatus)
  .map(([status, count]) => `• ${status}: ${count}`)
  .join('\n')}

4. SYSTEM & INTEGRATION HEALTH
• Pages API: ${data.health.pagesApi.toUpperCase()}
• Cloudflare D1 Database: ${data.health.d1Database.toUpperCase()}
• Scheduler / Cron Triggers: ${data.health.scheduler.toUpperCase()}
• Job Sources: ${data.health.sources.healthy}/${data.health.sources.total} Healthy (${data.health.sources.failing} failing)
• Gmail SMTP: ${data.health.smtp.toUpperCase()}
• Gmail IMAP: ${data.health.imap.toUpperCase()}
${data.metrics.integrationsSummary ? `• Local n8n: ${data.metrics.integrationsSummary.n8n}\n• Local OpenClaw: ${data.metrics.integrationsSummary.openclaw}` : ''}
${data.metrics.sourcesCheckedSummary && data.metrics.sourcesCheckedSummary.length > 0 ? `\nSOURCES CHECKED:\n${data.metrics.sourcesCheckedSummary.map((s) => `• ${s.sourceKey}: ${s.itemsFound} found (${s.status})`).join('\n')}\n` : ''}
${data.health.quotaWarnings.length > 0 ? `QUOTA & USAGE WARNINGS:\n${data.health.quotaWarnings.map((w) => `! ${w}`).join('\n')}\n` : ''}
Open your authenticated dashboard to review jobs and pending approvals.
`.trim();

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 650px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; color: #1e293b;">
      <div style="background: #0284c7; padding: 20px; color: #ffffff;">
        <h1 style="margin: 0; font-size: 18pt;">📊 YasaJobPilot Daily Digest</h1>
        <p style="margin: 4px 0 0 0; opacity: 0.9; font-size: 11pt;">${data.reportDateColombo} • ${data.reportTimeColombo} (Generated at ${data.utcGeneratedAt} UTC)</p>
      </div>

      <div style="padding: 24px;">
        <h2 style="font-size: 13pt; color: #0f172a; border-bottom: 2px solid #f1f5f9; padding-bottom: 6px; margin-top: 0;">1. Today's Application Activity</h2>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 20px;">
          <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 6px; padding: 12px;">
            <span style="font-size: 10pt; color: #166534; text-transform: uppercase; font-weight: bold;">Accepted by SMTP Today</span>
            <div style="font-size: 20pt; font-weight: bold; color: #15803d; margin-top: 4px;">${data.metrics.applicationsSmtpAcceptedToday}</div>
          </div>
          <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 6px; padding: 12px;">
            <span style="font-size: 10pt; color: #1e40af; text-transform: uppercase; font-weight: bold;">Drafts Pending Approval</span>
            <div style="font-size: 20pt; font-weight: bold; color: #1d4ed8; margin-top: 4px;">${data.metrics.applicationsDraftOrPendingToday}</div>
          </div>
        </div>

        <ul style="padding-left: 20px; line-height: 1.6; margin-bottom: 24px;">
          <li><strong>New Jobs Discovered (24h):</strong> ${data.metrics.jobsFound24h}</li>
          <li><strong>Jobs Shortlisted (24h):</strong> ${data.metrics.jobsShortlisted24h}</li>
          ${data.metrics.documentsPrepared24h !== undefined ? `<li><strong>Tailored Documents Prepared (24h):</strong> ${data.metrics.documentsPrepared24h}</li>` : ''}
          ${data.metrics.duplicatesRemoved24h !== undefined ? `<li><strong>Duplicate Vacancies Filtered (24h):</strong> ${data.metrics.duplicatesRemoved24h}</li>` : ''}
          ${data.metrics.applicationsHeldForApproval !== undefined ? `<li><strong>Applications Held for Approval:</strong> <span style="font-weight: bold; color: #d97706;">${data.metrics.applicationsHeldForApproval}</span></li>` : ''}
        </ul>

        <h2 style="font-size: 13pt; color: #0f172a; border-bottom: 2px solid #f1f5f9; padding-bottom: 6px;">2. Employer Replies & Pipeline</h2>
        <ul style="padding-left: 20px; line-height: 1.6; margin-bottom: 24px;">
          <li><strong>Inbound Replies (24h):</strong> ${data.metrics.employerRepliesReceived24h}</li>
          <li><strong>Replies Awaiting Your Response:</strong> <span style="color: ${data.metrics.repliesAwaitingResponse > 0 ? '#b91c1c' : '#15803d'}; font-weight: bold;">${data.metrics.repliesAwaitingResponse}</span></li>
          <li><strong>Interviews / Active Assessments:</strong> ${data.metrics.interviewsScheduled}</li>
        </ul>

        <h2 style="font-size: 13pt; color: #0f172a; border-bottom: 2px solid #f1f5f9; padding-bottom: 6px;">3. System & Integration Health</h2>
        <table style="width: 100%; border-collapse: collapse; font-size: 10pt; margin-bottom: 20px;">
          <tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 6px 0;">Pages API</td><td style="text-align: right; font-weight: bold; color: #15803d;">${data.health.pagesApi.toUpperCase()}</td></tr>
          <tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 6px 0;">Cloudflare D1 Database</td><td style="text-align: right; font-weight: bold; color: #15803d;">${data.health.d1Database.toUpperCase()}</td></tr>
          <tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 6px 0;">Scheduler / Cron</td><td style="text-align: right; font-weight: bold; color: #15803d;">${data.health.scheduler.toUpperCase()}</td></tr>
          <tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 6px 0;">Sources Health</td><td style="text-align: right; font-weight: bold;">${data.health.sources.healthy}/${data.health.sources.total} Healthy</td></tr>
          <tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 6px 0;">Gmail SMTP Transport</td><td style="text-align: right; font-weight: bold; color: #0369a1;">${data.health.smtp.toUpperCase()}</td></tr>
          <tr><td style="padding: 6px 0;">Gmail IMAP Inbox Sync</td><td style="text-align: right; font-weight: bold; color: #0369a1;">${data.health.imap.toUpperCase()}</td></tr>
        </table>

        ${data.health.quotaWarnings.length > 0 ? `
        <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 6px; padding: 12px; margin-bottom: 20px;">
          <strong style="color: #92400e; font-size: 10pt;">⚠️ Free-Tier Quota Warnings:</strong>
          <ul style="margin: 4px 0 0 0; padding-left: 20px; color: #78350f; font-size: 9.5pt;">
            ${data.health.quotaWarnings.map((w) => `<li>${w}</li>`).join('')}
          </ul>
        </div>` : ''}

        <p style="margin-top: 24px; font-size: 10pt; color: #64748b; text-align: center;">
          YasaJobPilot • Free-first personal job search assistant • Colombo, Sri Lanka
        </p>
      </div>
    </div>
  `.trim();

  return { subject, text, html };
}

export function renderEmployerReplyNotification(
  reply: EmployerReplyRecord,
  matchedJob?: Job
): {
  subject: string;
  text: string;
  html: string;
} {
  const companyLabel = matchedJob ? matchedJob.employer : reply.sender_domain;
  const jobLabel = matchedJob ? matchedJob.title : 'Unmatched Opportunity';

  const subject = matchedJob
    ? `📩 [YasaJobPilot] Employer reply: ${companyLabel} | ${jobLabel}`
    : `📩 [YasaJobPilot] Unmatched employer reply: ${reply.sender_domain}`;

  const text = `
Employer Reply Detected!
--------------------------------------------------
Sender: ${reply.sender}
Subject: ${reply.subject}
Received: ${reply.received_at}
Matched Job: ${jobLabel} (${companyLabel})
Match Reason: ${reply.match_reason || 'In-Reply-To header match'}

PREVIEW:
"${reply.preview_snippet || '(No snippet available)'}"

STATUS:
Suggested reply draft created in your dashboard.
Note: The suggested reply has NOT been sent. It requires your explicit review and approval in the Approval Queue before sending.
`.trim();

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #0284c7; padding: 16px; color: white;">
        <h2 style="margin: 0; font-size: 16pt;">📩 Employer Reply Received</h2>
        <p style="margin: 4px 0 0 0; opacity: 0.9;">${companyLabel} • ${jobLabel}</p>
      </div>
      <div style="padding: 20px; color: #1e293b; font-size: 11pt; line-height: 1.5;">
        <p style="margin: 0 0 12px 0;"><strong>From:</strong> ${reply.sender}<br/>
        <strong>Subject:</strong> ${reply.subject}<br/>
        <strong>Received:</strong> ${reply.received_at}</p>

        <div style="background: #f8fafc; border-left: 3px solid #0284c7; padding: 12px; margin: 16px 0; font-style: italic;">
          "${reply.preview_snippet || '(No snippet available)'}"
        </div>

        <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 6px; padding: 12px; margin: 16px 0;">
          <strong style="color: #1e40af;">Suggested Reply Draft Available:</strong>
          <p style="margin: 4px 0 0 0; font-size: 10pt; color: #1e3a8a;">
            A suggested reply draft is saved in your dashboard. <strong>It has not been sent.</strong> You must review and approve it explicitly in your Approval Queue.
          </p>
        </div>
      </div>
    </div>
  `.trim();

  return { subject, text, html };
}

export function renderSuggestedReplyDraft(
  reply: EmployerReplyRecord,
  profile: UserProfile,
  matchedJob?: Job
): string {
  const company = matchedJob ? matchedJob.employer : reply.sender_domain;
  const title = matchedJob ? matchedJob.title : 'the open role';

  return `Dear ${company} Team,

Thank you for your response regarding the ${title} opportunity.

I appreciate you getting in touch. I would be very glad to discuss how my background and technical experience fit your team's goals. Please let me know your preferred times for an introductory conversation, and I will be happy to accommodate.

Thank you again for your time and consideration.

Best regards,

${profile.display_name}
${profile.contact_email}
${profile.phone ? profile.phone + '\n' : ''}`.trim();
}
