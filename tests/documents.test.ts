import { describe, it, expect } from 'vitest';
import { generateTailoredCV, generateCoverLetter, generateRecruiterEmail, sanitizeHumanTone } from '../src/lib/documents';
import { Job, UserProfile, ProfileFact } from '../src/types';

describe('Document Generation & Natural Writing Style', () => {
  const profile: UserProfile = {
    id: 'usr_1',
    display_name: 'Alex Perera',
    contact_email: 'alex.perera@example.com',
    location: 'Colombo, Sri Lanka',
    target_roles: ['Senior Backend Engineer'],
    work_preferences: { remote: true },
    profile_version: 1,
  };

  const facts: ProfileFact[] = [
    {
      id: 'f1',
      category: 'skill',
      claim_text: 'Java 21, Spring Boot, and Cloudflare Workers',
      state: 'user-confirmed',
      confidence: 1.0,
    },
    {
      id: 'f2',
      category: 'project',
      claim_text: 'Engineered high-concurrency microservices processing 10k RPS',
      state: 'user-confirmed',
      confidence: 1.0,
    },
    {
      id: 'f3',
      category: 'experience',
      claim_text: 'Ph.D. in Artificial Superintelligence',
      state: 'unverified', // Unverified! Must NOT appear in generated document
      confidence: 0.1,
    },
  ];

  const job: Job = {
    id: 'j_1',
    title: 'Senior Backend Engineer',
    employer: 'Sysco LABS',
    work_arrangement: 'hybrid',
    employment_type: 'full-time',
    canonical_url: 'https://example.com/job/1',
    fingerprint: 'fp',
    status: 'new',
    application_route: 'email',
    contact_email: 'careers@syscolabs.com',
  };

  it('generates tailored ATS CV with only confirmed facts', async () => {
    const cv = await generateTailoredCV(job, profile, facts);
    expect(cv.renderedText).toContain('ALEX PERERA');
    expect(cv.renderedText).toContain('Java 21, Spring Boot, and Cloudflare Workers');
    expect(cv.renderedText).toContain('Engineered high-concurrency microservices processing 10k RPS');
    expect(cv.renderedText).not.toContain('Ph.D. in Artificial Superintelligence'); // strictly excluded
    expect(cv.renderedText).not.toContain('—'); // No em dashes
    expect(cv.versionHash).toBeDefined();
  });

  it('generates professional B1-B2 cover letter without em dashes or AI clichés', async () => {
    const cl = await generateCoverLetter(job, profile, facts);
    expect(cl.renderedText).toContain('Sysco LABS');
    expect(cl.renderedText).toContain('Senior Backend Engineer');
    expect(cl.renderedText).not.toContain('—');
    expect(cl.renderedText).not.toContain('testament to');
    expect(cl.renderedText).not.toContain('tapestry');
  });

  it('generates recruiter email draft', () => {
    const email = generateRecruiterEmail(job, profile, facts);
    expect(email.recipient).toBe('careers@syscolabs.com');
    expect(email.subject).toContain('Senior Backend Engineer - Alex Perera');
    expect(email.body).toContain('https://portfolio.example.com');
  });

  it('sanitizes text removing em dashes and replacing generic clichés', () => {
    const input = 'My work is a testament to quality—demonstrating deep care—delve into the details.';
    const output = sanitizeHumanTone(input);
    expect(output).not.toContain('—');
    expect(output).not.toContain('testament to');
    expect(output).not.toContain('delve into');
  });
});
