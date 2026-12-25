import { describe, it, expect } from 'vitest';
import { validateEvidenceClaims } from '../src/lib/evidence';
import { generateTailoredCV, generateCoverLetter, sanitizeHumanTone } from '../src/lib/documents';
import { Job, UserProfile, ProfileFact } from '../src/types';

describe('Career Evidence & Verification Lifecycle', () => {
  const profile: UserProfile = {
    id: 'usr_alex_001',
    display_name: 'Alex Perera',
    contact_email: 'alex.perera@example.com',
    location: 'Sample City / Colombo, Sri Lanka',
    target_roles: ['Software Engineer', 'Backend Java Developer'],
    work_preferences: { remote: true, hybrid: true },
    profile_version: 1,
  };

  const sampleFacts: ProfileFact[] = [
    {
      id: 'f_confirmed_java',
      category: 'technical_skill',
      claim_text: 'Java, Spring Boot, REST APIs, and Oracle SQL in enterprise digital banking',
      state: 'user-confirmed',
      confidence: 1.0,
      source_path: 'demo/profile/skills.json',
      source_locator: 'skills:backend',
      privacy_classification: 'public',
      can_use_in_cv: true,
    },
    {
      id: 'f_confirmed_openuikit',
      category: 'project',
      claim_text: 'Published OpenUIKit (v1.0.0 on Packagist) — open-source PHP UI framework with widget trees',
      state: 'user-confirmed',
      confidence: 1.0,
      source_path: 'demo/profile/projects.json',
      source_locator: 'id:openuikit',
      privacy_classification: 'public',
      can_use_in_cv: true,
    },
    {
      id: 'f_unverified_relocation',
      category: 'preference',
      claim_text: 'Open to relocation outside Sri Lanka for EU/UK teams',
      state: 'unverified',
      confidence: 0.7,
      source_path: 'demo/sample-project/Applications/Master_CV/CV_AUDIT_NOTES.md',
      source_locator: 'section:relocation',
      can_use_in_cv: false,
    },
    {
      id: 'f_rejected_bank_schema',
      category: 'domain_knowledge',
      claim_text: 'Proprietary core banking customer accounts and bank-internal credentials',
      state: 'rejected',
      confidence: 1.0,
      source_path: 'demo/sample-project/Applications/Master_CV/CV_AUDIT_NOTES.md',
      source_locator: 'table:truthfulness-decisions',
      privacy_classification: 'confidential-sanitized',
      can_use_in_cv: false,
    },
  ];

  const targetJob: Job = {
    id: 'job_enterprise_java',
    title: 'Senior Java Backend Engineer',
    employer: 'FinTech Global',
    work_arrangement: 'hybrid',
    employment_type: 'full-time',
    canonical_url: 'https://example.com/careers/java-engineer',
    fingerprint: 'fp_123',
    status: 'new',
    application_route: 'email',
    contact_email: 'jobs@fintechglobal.com',
  };

  it('validates evidence claims and segregates confirmed from unverified and rejected', () => {
    const claims = [
      'Java, Spring Boot, REST APIs, and Oracle SQL in enterprise digital banking',
      'Open to relocation outside Sri Lanka for EU/UK teams',
      'Proprietary core banking customer accounts and bank-internal credentials',
      'Ph.D. in Quantum Mechanics from MIT', // Completely unrecorded claim
    ];

    const result = validateEvidenceClaims(claims, sampleFacts);

    expect(result.valid).toBe(false);
    expect(result.confirmedClaims).toHaveLength(1);
    expect(result.confirmedClaims[0]).toContain('Java, Spring Boot');
    expect(result.unverifiedClaims).toHaveLength(2); // relocation + Ph.D.
    expect(result.rejectedClaims).toHaveLength(1); // bank schema
    expect(result.warnings.length).toBeGreaterThanOrEqual(3);
  });

  it('strictly excludes unverified and rejected facts from generated CVs', async () => {
    const cv = await generateTailoredCV(targetJob, profile, sampleFacts);

    // Confirmed facts must be present
    expect(cv.renderedText).toContain('Java, Spring Boot');
    expect(cv.renderedText).toContain('Published OpenUIKit');

    // Unverified and rejected claims must NEVER appear
    expect(cv.renderedText).not.toContain('Open to relocation outside Sri Lanka');
    expect(cv.renderedText).not.toContain('Proprietary core banking customer accounts');
    expect(cv.renderedText).not.toContain('Ph.D.');
  });

  it('strictly excludes unverified facts from cover letters', async () => {
    const cl = await generateCoverLetter(targetJob, profile, sampleFacts);

    expect(cl.renderedText).toContain('FinTech Global');
    expect(cl.renderedText).toContain('Senior Java Backend Engineer');
    expect(cl.renderedText).toContain('Java, Spring Boot');
    expect(cl.renderedText).not.toContain('Open to relocation');
    expect(cl.renderedText).not.toContain('Proprietary core banking');
  });

  it('enforces natural human tone without em dashes or generic AI clichés', () => {
    const textWithCliches =
      'My career is a testament to excellence—spearheading pivotal solutions—to delve into scalable distributed systems.';
    const sanitized = sanitizeHumanTone(textWithCliches);

    expect(sanitized).not.toContain('—');
    expect(sanitized).not.toContain('testament to');
    expect(sanitized).not.toContain('spearheading');
    expect(sanitized).not.toContain('pivotal');
    expect(sanitized).not.toContain('delve into');
  });
});
