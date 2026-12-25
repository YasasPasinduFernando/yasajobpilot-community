import { describe, it, expect } from 'vitest';
import {
  renderDailyReportEmail,
  renderEmployerReplyNotification,
  renderSuggestedReplyDraft,
} from '../src/lib/mail/templates';
import { DailyReportData, EmployerReplyRecord, Job, UserProfile } from '../src/types';

describe('Branded Email Templates & Notification Logic', () => {
  const reportData: DailyReportData = {
    reportDateColombo: '2026-10-28',
    reportTimeColombo: '07:00 Asia/Colombo',
    utcGeneratedAt: '2026-10-28T01:30:00Z',
    metrics: {
      jobsFound24h: 14,
      jobsShortlisted24h: 3,
      applicationsSmtpAcceptedToday: 2,
      applicationsDraftOrPendingToday: 1,
      cumulativeApplicationsByStatus: {
        applied: 12,
        interview: 2,
        rejected: 3,
      },
      employerRepliesReceived24h: 1,
      repliesAwaitingResponse: 1,
      interviewsScheduled: 1,
    },
    health: {
      pagesApi: 'healthy',
      d1Database: 'healthy',
      scheduler: 'healthy',
      sources: { total: 4, healthy: 4, failing: 0 },
      smtp: 'verified',
      imap: 'verified',
      quotaWarnings: [],
    },
  };

  it('renders daily report email with required branded subject and metric separation', () => {
    const rendered = renderDailyReportEmail(reportData);
    expect(rendered.subject).toBe('📊 [YasaJobPilot] Daily Jobs & System Health | 2026-10-28');
    expect(rendered.text).toContain('Applications Accepted by SMTP Today: 2');
    expect(rendered.text).toContain('Applications in Draft / Pending Approval: 1');
    expect(rendered.html).toContain('Accepted by SMTP Today');
    expect(rendered.html).toContain('Drafts Pending Approval');
    expect(rendered.text).not.toContain('—'); // No em dashes
  });

  it('renders employer reply notification clearly stating suggested reply is unsent', () => {
    const reply: EmployerReplyRecord = {
      id: 'rep_1',
      message_id: 'msg_123',
      sender: 'recruiter@wso2.com',
      sender_domain: 'wso2.com',
      subject: 'Interview Invitation for Senior Software Engineer',
      received_at: '2026-10-28T14:00:00Z',
      matched_application_id: 'app_1',
      match_confidence: 0.95,
      preview_snippet: 'We would love to invite you to an initial technical screen next week.',
      reply_state: 'suggested_draft',
      notification_status: 'pending',
    };

    const matchedJob: Job = {
      id: 'j_1',
      title: 'Senior Software Engineer',
      employer: 'WSO2',
      work_arrangement: 'hybrid',
      employment_type: 'full-time',
      canonical_url: 'https://wso2.com/careers/1',
      fingerprint: 'fp',
      status: 'applied',
      application_route: 'email',
    };

    const rendered = renderEmployerReplyNotification(reply, matchedJob);
    expect(rendered.subject).toBe('📩 [YasaJobPilot] Employer reply: WSO2 | Senior Software Engineer');
    expect(rendered.text).toContain('Suggested reply draft created in your dashboard');
    expect(rendered.text).toContain('NOT been sent');
    expect(rendered.html).toContain('Suggested Reply Draft Available');
  });

  it('renders natural B1-B2 suggested reply draft without robotic phrasing', () => {
    const reply: EmployerReplyRecord = {
      id: 'rep_2',
      message_id: 'msg_456',
      sender: 'hr@virtusa.com',
      sender_domain: 'virtusa.com',
      subject: 'Update on application',
      received_at: '2026-10-28T10:00:00Z',
      match_confidence: 0.8,
      reply_state: 'unread',
      notification_status: 'pending',
    };

    const profile: UserProfile = {
      id: 'usr_1',
      display_name: 'Alex Perera',
      contact_email: 'alex.perera@example.com',
      target_roles: [],
      work_preferences: {},
      profile_version: 1,
    };

    const draft = renderSuggestedReplyDraft(reply, profile);
    expect(draft).toContain('Dear virtusa.com Team');
    expect(draft).toContain('Alex Perera');
    expect(draft).not.toContain('—');
  });
});
