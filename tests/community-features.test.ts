import { describe, it, expect } from 'vitest';
import { parseCvText } from '../src/lib/cv-parser';
import { classifyRecruiterEmail } from '../src/lib/mail/classifier';
import { evaluateAutoApplyEligibility, detectSensitiveQuestions, detectCaptchaInContent } from '../src/lib/policy';
import { generateWithAiProvider } from '../src/lib/ai-provider';
import { DEFAULT_AUTOMATION_POLICY } from '../src/types/automation';
import { Job, FitScoreResult } from '../src/types';

const sampleJob: Job = {
  id: 'job_comm_01',
  title: 'Java Backend Developer',
  employer: 'Northstar Systems',
  work_arrangement: 'remote',
  employment_type: 'full-time',
  description: 'Build REST APIs with Java, Spring Boot, and PostgreSQL.',
  canonical_url: 'https://careers.example.com/jobs/java-backend-01',
  fingerprint: 'fp_comm_01',
  application_route: 'email',
  contact_email: 'talent@example.com',
  status: 'new',
};

const strongFit: FitScoreResult = {
  score: 88,
  confidence: 0.9,
  componentScores: { skills: 32, experience: 18, titleAlignment: 15, location: 10, qualification: 8, freshness: 5, routeConfidence: 5 },
  matchedRequirements: ['Java', 'Spring Boot'],
  missingRequirements: [],
  unknowns: [],
  reasons: ['Strong backend match'],
};

describe('Community Edition Core Features & Safety Guards', () => {
  it('parses CV text deterministically and marks all extracted facts unverified', () => {
    const cv = `Maya Fernando
Java Backend Developer
Email: maya@example.com
Location: Remote
5 years of experience building microservices.

Experience
- Developed REST APIs with Java, Spring Boot, and PostgreSQL
- Deployed containers with Docker and GitHub Actions

Education
- BSc Computer Science, Sample University`;

    const parsed = parseCvText(cv, 'maya.txt');
    expect(parsed.candidateName).toBe('Maya Fernando');
    expect(parsed.email).toBe('maya@example.com');
    expect(parsed.yearsOfExperience).toBe(5);
    expect(parsed.skills).toEqual(expect.arrayContaining(['Java', 'Spring Boot', 'PostgreSQL', 'Docker', 'REST API']));
    expect(parsed.facts.length).toBeGreaterThan(0);
    expect(parsed.facts.every((f) => f.state === 'unverified')).toBe(true);
  });

  it('classifies recruiter emails accurately and always marks suggested replies draft-only', () => {
    const interview = classifyRecruiterEmail(
      'Interview Invitation - Backend Engineer',
      'Would you be free for a 30-minute introductory call this week?',
      'Maya'
    );
    expect(interview.category).toBe('interview_request');
    expect(interview.requiresAction).toBe(true);
    expect(interview.draftOnly).toBe(true);

    const rejection = classifyRecruiterEmail(
      'Update on your application',
      'Unfortunately we are not moving forward with your application at this time.',
      'Maya'
    );
    expect(rejection.category).toBe('rejection');
    expect(rejection.requiresAction).toBe(false);
    expect(rejection.draftOnly).toBe(true);

    const offer = classifyRecruiterEmail(
      'Formal Offer Letter',
      'We are pleased to offer you the Software Engineer position.',
      'Maya'
    );
    expect(offer.category).toBe('offer');
    expect(offer.draftOnly).toBe(true);

    const assessment = classifyRecruiterEmail(
      'Technical Test Instructions',
      'Please complete the take-home coding challenge by Friday.',
      'Maya'
    );
    expect(assessment.category).toBe('assessment');
    expect(assessment.draftOnly).toBe(true);
  });

  it('enforces global pause, emergency stop, CAPTCHA, and sensitive question guardrails', () => {
    const autoPolicy = {
      ...DEFAULT_AUTOMATION_POLICY,
      mode: 'auto_apply' as const,
      autoApplyExplicitConsentConfirmed: true,
      requireHumanApprovalForEmail: false,
      requireHumanApprovalForForms: false,
    };

    // Baseline passes
    expect(evaluateAutoApplyEligibility(sampleJob, strongFit, autoPolicy, 0).eligible).toBe(true);

    // Emergency stop halts immediately
    const stopped = evaluateAutoApplyEligibility(sampleJob, strongFit, { ...autoPolicy, emergencyStop: true }, 0);
    expect(stopped.eligible).toBe(false);
    expect(stopped.safetyFlags).toContain('emergency_stop');

    // Global pause halts immediately
    const paused = evaluateAutoApplyEligibility(sampleJob, strongFit, { ...autoPolicy, paused: true, pauseReason: 'Reviewing queue' }, 0);
    expect(paused.eligible).toBe(false);
    expect(paused.safetyFlags).toContain('global_pause');

    // CAPTCHA pauses for manual completion
    const captchaJob: Job = { ...sampleJob, description: 'Complete the reCAPTCHA challenge before submitting.' };
    expect(detectCaptchaInContent(captchaJob.description || '')).toBe(true);
    const captchaRes = evaluateAutoApplyEligibility(captchaJob, strongFit, autoPolicy, 0);
    expect(captchaRes.eligible).toBe(false);
    expect(captchaRes.requiresManualReview).toBe(true);

    // Sensitive questions pause for review
    const sensitiveJob: Job = { ...sampleJob, description: 'Please specify your visa sponsorship and expected salary.' };
    expect(detectSensitiveQuestions(sensitiveJob.description || '')).toEqual(
      expect.arrayContaining(['work_authorization', 'salary_expectation'])
    );
    const sensitiveRes = evaluateAutoApplyEligibility(sensitiveJob, strongFit, autoPolicy, 0);
    expect(sensitiveRes.eligible).toBe(false);
    expect(sensitiveRes.requiresManualReview).toBe(true);
  });

  it('uses deterministic local fallback when AI provider is none', async () => {
    const res = await generateWithAiProvider(
      { provider: 'none' },
      'System prompt',
      'User prompt',
      'Deterministic template body'
    );
    expect(res.provider).toBe('none');
    expect(res.usedFallback).toBe(false);
    expect(res.text).toBe('Deterministic template body');
  });
});
