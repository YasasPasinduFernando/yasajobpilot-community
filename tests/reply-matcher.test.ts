import { describe, it, expect } from 'vitest';
import {
  correlateReplyToApplication,
  extractDomainFromEmail,
  ReplyMatchCandidate,
} from '../src/lib/mail/reply-matcher';
import { InboundMessage } from '../src/types';

describe('Employer Reply Matcher & Correlation Logic', () => {
  it('extracts domain from email addresses', () => {
    expect(extractDomainFromEmail('John Doe <recruiter@syscolabs.com>')).toBe('syscolabs.com');
    expect(extractDomainFromEmail('jobs@wso2.com')).toBe('wso2.com');
  });

  const candidates: ReplyMatchCandidate[] = [
    {
      application: {
        id: 'app_1',
        job_id: 'job_1',
        status: 'applied',
        application_route: 'email',
        contact_email: 'jobs@syscolabs.com',
      },
      job: {
        id: 'job_1',
        title: 'Senior Java Backend Engineer',
        employer: 'Sysco LABS',
        canonical_url: 'https://careers.syscolabs.com/jobs/1',
        fingerprint: 'fp1',
        status: 'applied',
        application_route: 'email',
        work_arrangement: 'hybrid',
        employment_type: 'full-time',
      },
      outboundMessageIds: ['<12345.abc@yasajobpilot.app>'],
    },
    {
      application: {
        id: 'app_2',
        job_id: 'job_2',
        status: 'applied',
        application_route: 'email',
        contact_email: 'careers@virtusa.com',
      },
      job: {
        id: 'job_2',
        title: 'Cloud Architect',
        employer: 'Virtusa',
        canonical_url: 'https://virtusa.com/jobs/2',
        fingerprint: 'fp2',
        status: 'applied',
        application_route: 'email',
        work_arrangement: 'remote',
        employment_type: 'full-time',
      },
      outboundMessageIds: ['<67890.def@yasajobpilot.app>'],
    },
  ];

  it('matches reply with confidence 1.0 using In-Reply-To header', () => {
    const inbound: InboundMessage = {
      uid: 101,
      messageId: '<inbound-1@mail.syscolabs.com>',
      inReplyTo: '<12345.abc@yasajobpilot.app>',
      from: 'hiring@syscolabs.com',
      to: 'candidate@gmail.com',
      subject: 'Re: Application: Senior Java Backend Engineer - Alex Perera',
      date: new Date().toISOString(),
      snippet: 'We received your application and would like to chat.',
    };

    const result = correlateReplyToApplication(inbound, candidates);
    expect(result.confidence).toBe(1.0);
    expect(result.matchedCandidate?.application.id).toBe('app_1');
    expect(result.matchReason).toContain('Direct RFC In-Reply-To');
  });

  it('matches reply via subject thread when In-Reply-To header is missing', () => {
    const inbound: InboundMessage = {
      uid: 102,
      messageId: '<inbound-2@mail.virtusa.com>',
      from: 'talent@virtusa.com',
      to: 'candidate@gmail.com',
      subject: 'Next steps for Cloud Architect at Virtusa',
      date: new Date().toISOString(),
      snippet: 'Thank you for applying.',
    };

    const result = correlateReplyToApplication(inbound, candidates);
    expect(result.confidence).toBeGreaterThanOrEqual(0.8);
    expect(result.matchedCandidate?.application.id).toBe('app_2');
    expect(result.matchReason).toContain('Subject contains');
  });

  it('routes ambiguous or unknown replies to unmatched queue with confidence 0', () => {
    const randomInbound: InboundMessage = {
      uid: 103,
      messageId: '<newsletter@medium.com>',
      from: 'digest@medium.com',
      to: 'candidate@gmail.com',
      subject: 'Top stories for you today',
      date: new Date().toISOString(),
      snippet: 'Check out today articles.',
    };

    const result = correlateReplyToApplication(randomInbound, candidates);
    expect(result.confidence).toBe(0.0);
    expect(result.matchedCandidate).toBeUndefined();
    expect(result.matchReason).toContain('Unmatched: no reliable correlation found');
  });
});
