import { describe, it, expect } from 'vitest';
import { validateEvidenceClaims } from '../src/lib/evidence';
import { ProfileFact } from '../src/types';

describe('Evidence Claims Gating Engine', () => {
  const profileFacts: ProfileFact[] = [
    {
      id: 'f1',
      category: 'skill',
      claim_text: 'Java 21 & Spring Boot 3',
      state: 'user-confirmed',
      confidence: 1.0,
    },
    {
      id: 'f2',
      category: 'project',
      claim_text: 'Built high-throughput payment gateway handling high-throughput',
      state: 'user-confirmed',
      confidence: 1.0,
    },
    {
      id: 'f3',
      category: 'certification',
      claim_text: 'AWS Certified Solutions Architect',
      state: 'unverified', // unverified!
      confidence: 0.6,
    },
    {
      id: 'f4',
      category: 'experience',
      claim_text: 'Managed team of 20 engineers',
      state: 'rejected', // rejected by user!
      confidence: 0.0,
    },
  ];

  it('approves claims that are fully backed by user-confirmed facts', () => {
    const claims = ['Java 21 & Spring Boot 3', 'Built high-throughput payment gateway handling high-throughput'];
    const result = validateEvidenceClaims(claims, profileFacts);
    expect(result.valid).toBe(true);
    expect(result.confirmedClaims.length).toBe(2);
    expect(result.unverifiedClaims.length).toBe(0);
    expect(result.rejectedClaims.length).toBe(0);
  });

  it('rejects claims that are unverified or explicitly rejected', () => {
    const claims = [
      'Java 21 & Spring Boot 3',
      'AWS Certified Solutions Architect', // unverified
      'Managed team of 20 engineers',       // rejected
      'Invented quantum computing language'  // non-existent
    ];
    const result = validateEvidenceClaims(claims, profileFacts);
    expect(result.valid).toBe(false);
    expect(result.unverifiedClaims).toContain('AWS Certified Solutions Architect');
    expect(result.unverifiedClaims).toContain('Invented quantum computing language');
    expect(result.rejectedClaims).toContain('Managed team of 20 engineers');
    expect(result.warnings.length).toBe(3);
  });
});
