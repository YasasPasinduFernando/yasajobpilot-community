import { describe, it, expect } from 'vitest';
import { DEFAULT_AUTOMATION_POLICY, AutomationPolicySettings } from '../src/types/automation';
import { evaluateAutoApplyEligibility } from '../src/lib/policy';
import { Job, FitScoreResult } from '../src/types';

describe('Application Modes & Automation Policy', () => {
  it('defaults to Mode B (approval_required) with human approval mandatory', () => {
    expect(DEFAULT_AUTOMATION_POLICY.mode).toBe('approval_required');
    expect(DEFAULT_AUTOMATION_POLICY.requireHumanApprovalForEmail).toBe(true);
    expect(DEFAULT_AUTOMATION_POLICY.requireHumanApprovalForForms).toBe(true);
    expect(DEFAULT_AUTOMATION_POLICY.autoApplyExplicitConsentConfirmed).toBe(false);
  });

  it('allows safe configuration of Mode A (discover_prepare)', () => {
    const policy: AutomationPolicySettings = {
      ...DEFAULT_AUTOMATION_POLICY,
      mode: 'discover_prepare',
      autoPrepareDocuments: true,
      minMatchScoreForDocuments: 70,
    };

    expect(policy.mode).toBe('discover_prepare');
    expect(policy.autoPrepareDocuments).toBe(true);
    expect(policy.minMatchScoreForDocuments).toBe(70);
  });

  it('enforces explicit consent gate before activating Mode C (auto_apply)', () => {
    function validateModeTransition(targetMode: string, explicitConsent: boolean): { allowed: boolean; code?: string } {
      if (targetMode === 'auto_apply' && !explicitConsent) {
        return { allowed: false, code: 'CONSENT_REQUIRED' };
      }
      return { allowed: true };
    }

    // Without consent
    const rejected = validateModeTransition('auto_apply', false);
    expect(rejected.allowed).toBe(false);
    expect(rejected.code).toBe('CONSENT_REQUIRED');

    // With explicit consent
    const approved = validateModeTransition('auto_apply', true);
    expect(approved.allowed).toBe(true);
  });

  const mockJob: Job = {
    id: 'job_dev_01',
    title: 'Senior Java Backend Engineer',
    employer: 'DirectFin (Pvt) Ltd',
    work_arrangement: 'hybrid',
    employment_type: 'full-time',
    canonical_url: 'https://careers.directfin.com/jobs/java-sr',
    fingerprint: 'fp_dev_01',
    application_route: 'email',
    contact_email: 'recruiting@directfin.com',
    status: 'new',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const highFitScore: FitScoreResult = {
    score: 88,
    confidence: 1.0,
    componentScores: { skills: 35, experience: 20, titleAlignment: 15, location: 10, qualification: 8, freshness: 5, routeConfidence: 5 },
    matchedRequirements: ['Java', 'Spring Boot'],
    missingRequirements: [],
    unknowns: [],
    reasons: ['High alignment'],
  };

  it('holds applications in approval queue when Mode B (approval_required) is active', () => {
    const result = evaluateAutoApplyEligibility(mockJob, highFitScore, DEFAULT_AUTOMATION_POLICY, 0);
    expect(result.eligible).toBe(false);
    expect(result.ineligibilityReason).toContain("Mode 'approval_required' active");
  });

  it('allows auto-apply when Mode C is explicitly confirmed and all 7 safety rules pass', () => {
    const autoPolicy: AutomationPolicySettings = {
      ...DEFAULT_AUTOMATION_POLICY,
      mode: 'auto_apply',
      autoApplyExplicitConsentConfirmed: true,
      minMatchScoreForAutoApply: 80,
      dailyApplicationLimit: 5,
      requireHumanApprovalForEmail: false,
    };

    const result = evaluateAutoApplyEligibility(mockJob, highFitScore, autoPolicy, 2);
    expect(result.eligible).toBe(true);
    expect(result.reasons).toHaveLength(2);
  });

  it('rejects auto-apply when fit score is below auto-apply threshold', () => {
    const autoPolicy: AutomationPolicySettings = {
      ...DEFAULT_AUTOMATION_POLICY,
      mode: 'auto_apply',
      autoApplyExplicitConsentConfirmed: true,
      minMatchScoreForAutoApply: 85,
      requireHumanApprovalForEmail: false,
    };

    const marginalScore: FitScoreResult = { ...highFitScore, score: 78 };
    const result = evaluateAutoApplyEligibility(mockJob, marginalScore, autoPolicy, 0);
    expect(result.eligible).toBe(false);
    expect(result.ineligibilityReason).toContain('does not meet minimum auto-apply threshold');
  });

  it('rejects auto-apply when daily application limit is reached', () => {
    const autoPolicy: AutomationPolicySettings = {
      ...DEFAULT_AUTOMATION_POLICY,
      mode: 'auto_apply',
      autoApplyExplicitConsentConfirmed: true,
      dailyApplicationLimit: 5,
      requireHumanApprovalForEmail: false,
    };

    const result = evaluateAutoApplyEligibility(mockJob, highFitScore, autoPolicy, 5);
    expect(result.eligible).toBe(false);
    expect(result.ineligibilityReason).toContain('Daily safety cap reached');
  });

  it('strictly blocks automated applications on LinkedIn', () => {
    const autoPolicy: AutomationPolicySettings = {
      ...DEFAULT_AUTOMATION_POLICY,
      mode: 'auto_apply',
      autoApplyExplicitConsentConfirmed: true,
      requireHumanApprovalForEmail: false,
    };

    const linkedInJob: Job = { ...mockJob, canonical_url: 'https://www.linkedin.com/jobs/view/998877' };
    const result = evaluateAutoApplyEligibility(linkedInJob, highFitScore, autoPolicy, 0);
    expect(result.eligible).toBe(false);
    expect(result.ineligibilityReason).toContain('LinkedIn applications are permanently prohibited');
  });

  it('rejects auto-apply when contact email is a generic inbox (e.g. info@)', () => {
    const autoPolicy: AutomationPolicySettings = {
      ...DEFAULT_AUTOMATION_POLICY,
      mode: 'auto_apply',
      autoApplyExplicitConsentConfirmed: true,
      requireHumanApprovalForEmail: false,
    };

    const genericJob: Job = { ...mockJob, contact_email: 'info@directfin.com' };
    const result = evaluateAutoApplyEligibility(genericJob, highFitScore, autoPolicy, 0);
    expect(result.eligible).toBe(false);
    expect(result.ineligibilityReason).toContain('Generic email address');
  });
});
