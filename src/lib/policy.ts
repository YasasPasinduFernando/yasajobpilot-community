import { AutomationPolicySettings } from '../types/automation';
import { Job, FitScoreResult } from '../types';

export interface EligibilityResult {
  eligible: boolean;
  reasons: string[];
  ineligibilityReason?: string;
  requiresManualReview?: boolean;
  safetyFlags?: string[];
}

const SENSITIVE_QUESTION_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: 'work_authorization', pattern: /\b(work authorization|visa sponsorship|legally authorized|right to work|citizenship)\b/i },
  { label: 'salary_expectation', pattern: /\b(expected salary|current salary|compensation expectation|salary requirement)\b/i },
  { label: 'criminal_background', pattern: /\b(criminal|felony|convicted|background check)\b/i },
  { label: 'demographic_eeo', pattern: /\b(gender|race|ethnicity|veteran status|disability status|marital status|date of birth)\b/i },
  { label: 'legal_declaration', pattern: /\b(certify|declare under penalty|non-compete|security clearance)\b/i },
];

const CAPTCHA_PATTERNS = /\b(recaptcha|hcaptcha|turnstile|captcha|verify you are human|i am not a robot|cloudflare challenge)\b/i;

export function detectSensitiveQuestions(text: string): string[] {
  if (!text) return [];
  return SENSITIVE_QUESTION_PATTERNS.filter((entry) => entry.pattern.test(text)).map((entry) => entry.label);
}

export function detectCaptchaInContent(htmlOrText: string): boolean {
  if (!htmlOrText) return false;
  return CAPTCHA_PATTERNS.test(htmlOrText);
}

/**
 * Deterministically evaluates whether a discovered vacancy and prepared application
 * are eligible for automatic dispatch under Mode C (Auto-Apply), or must be held
 * in the human approval queue.
 */
export function evaluateAutoApplyEligibility(
  job: Job,
  fitScore: FitScoreResult,
  policy: AutomationPolicySettings,
  dailySubmittedCount: number = 0
): EligibilityResult {
  const reasons: string[] = [];
  const safetyFlags: string[] = [];

  // Rule 0: Global Pause & Emergency Stop (highest priority)
  if (policy.emergencyStop) {
    return {
      eligible: false,
      reasons,
      safetyFlags: ['emergency_stop'],
      ineligibilityReason: 'Emergency stop is active. All automated actions are halted until manually reset.',
    };
  }
  if (policy.paused) {
    return {
      eligible: false,
      reasons,
      safetyFlags: ['global_pause'],
      ineligibilityReason: policy.pauseReason
        ? `Automation is paused: ${policy.pauseReason}`
        : 'Global automation pause is active.',
    };
  }

  // Rule 1: Application Mode Check (Approval-Required is the strict default)
  if (policy.mode !== 'auto_apply') {
    return {
      eligible: false,
      reasons,
      ineligibilityReason: `Mode '${policy.mode}' active. Mode C (Auto-Apply) is not enabled; explicit human approval is required.`,
    };
  }

  // Rule 2: Explicit User Consent Confirmation
  if (!policy.autoApplyExplicitConsentConfirmed) {
    return {
      eligible: false,
      reasons,
      ineligibilityReason: 'User has not confirmed explicit consent for automated application dispatch.',
    };
  }

  // Rule 3: Minimum Fit Score for Auto-Apply
  const minScore = policy.minMatchScoreForAutoApply || 80;
  if (fitScore.score < minScore) {
    return {
      eligible: false,
      reasons,
      ineligibilityReason: `Fit score (${fitScore.score}%) does not meet minimum auto-apply threshold (${minScore}%).`,
    };
  }
  reasons.push(`Fit score ${fitScore.score}% meets auto-apply threshold >= ${minScore}%`);

  // Rule 4: Daily Application Safety Cap
  if (dailySubmittedCount >= policy.dailyApplicationLimit) {
    return {
      eligible: false,
      reasons,
      ineligibilityReason: `Daily safety cap reached (${dailySubmittedCount}/${policy.dailyApplicationLimit} applications in last 24h).`,
    };
  }
  reasons.push(`Within daily submission cap (${dailySubmittedCount}/${policy.dailyApplicationLimit})`);

  // Rule 5: Prohibited Platforms (e.g. LinkedIn strictly blocked)
  const normUrl = (job.canonical_url || job.application_url || '').toLowerCase();
  if (normUrl.includes('linkedin.com')) {
    return {
      eligible: false,
      reasons,
      safetyFlags: ['prohibited_platform'],
      ineligibilityReason: 'Automated LinkedIn applications are permanently prohibited by safety policy.',
    };
  }

  // Rule 6: Prohibited / Excluded Job Check
  if (fitScore.excluded) {
    return {
      eligible: false,
      reasons,
      ineligibilityReason: fitScore.exclusionReason || 'Job excluded by non-negotiable preference constraint.',
    };
  }

  // Rule 6b: CAPTCHA & Sensitive Question Guardrails
  const desc = job.description || '';
  if (policy.pauseOnCaptcha && detectCaptchaInContent(desc)) {
    return {
      eligible: false,
      reasons,
      requiresManualReview: true,
      safetyFlags: ['captcha_detected'],
      ineligibilityReason: 'CAPTCHA challenge detected; paused for manual completion by applicant.',
    };
  }
  const sensitiveFlags = policy.pauseOnSensitiveQuestions ? detectSensitiveQuestions(desc) : [];
  if (sensitiveFlags.length > 0) {
    return {
      eligible: false,
      reasons,
      requiresManualReview: true,
      safetyFlags: sensitiveFlags,
      ineligibilityReason: `Sensitive application question(s) detected (${sensitiveFlags.join(', ')}); manual review required.`,
    };
  }

  // Rule 7: Route Specific Guardrails
  if (job.application_route === 'email') {
    if (!job.contact_email || !job.contact_email.includes('@')) {
      return {
        eligible: false,
        reasons,
        ineligibilityReason: 'Direct recruiter email address is missing or invalid.',
      };
    }
    const localPart = job.contact_email.split('@')[0].toLowerCase();
    if (['info', 'support', 'help', 'contact', 'admin', 'noreply', 'no-reply'].includes(localPart)) {
      return {
        eligible: false,
        reasons,
        requiresManualReview: true,
        safetyFlags: ['generic_email'],
        ineligibilityReason: `Generic email address (${job.contact_email}) requires human verification before sending.`,
      };
    }
    if (policy.requireHumanApprovalForEmail) {
      return {
        eligible: false,
        reasons,
        ineligibilityReason: 'Policy setting "requireHumanApprovalForEmail" is enabled.',
      };
    }
  } else {
    if (policy.requireHumanApprovalForForms) {
      return {
        eligible: false,
        reasons,
        ineligibilityReason: 'Policy setting "requireHumanApprovalForForms" is enabled. Forms require pre-submission review.',
      };
    }
  }

  return {
    eligible: true,
    reasons,
    safetyFlags,
  };
}
