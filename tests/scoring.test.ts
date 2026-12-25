import { describe, it, expect } from 'vitest';
import { calculateFitScore, matchSkill } from '../src/lib/scoring';
import { Job, UserProfile, ProfileFact } from '../src/types';

describe('Deterministic Scoring Engine', () => {
  it('correctly matches skill aliases', () => {
    expect(matchSkill('React', 'reactjs')).toBe(true);
    expect(matchSkill('PostgreSQL', 'postgres')).toBe(true);
    expect(matchSkill('Node', 'nodejs')).toBe(true);
    expect(matchSkill('Java', 'Python')).toBe(false);
  });

  const mockProfile: UserProfile = {
    id: 'usr_1',
    display_name: 'Alex Perera',
    contact_email: 'alex.perera@example.com',
    location: 'Colombo, Sri Lanka',
    target_roles: ['Senior Java Engineer', 'Backend Developer'],
    work_preferences: {
      remote: true,
      hybrid: true,
      onsite: false,
    },
    profile_version: 1,
  };

  const mockFacts: ProfileFact[] = [
    {
      id: 'f1',
      category: 'skill',
      claim_text: 'Java',
      state: 'user-confirmed',
      confidence: 1.0,
    },
    {
      id: 'f2',
      category: 'skill',
      claim_text: 'Spring Boot',
      state: 'user-confirmed',
      confidence: 1.0,
    },
    {
      id: 'f3',
      category: 'skill',
      claim_text: 'PostgreSQL',
      state: 'user-confirmed',
      confidence: 1.0,
    },
    {
      id: 'f4',
      category: 'skill',
      claim_text: 'Kubernetes',
      state: 'unverified', // Unverified! Must not count
      confidence: 0.5,
    },
  ];

  it('computes a high fit score when skills and roles match', () => {
    const job: Job = {
      id: 'job_1',
      title: 'Senior Java Backend Engineer',
      employer: 'Sysco LABS',
      location: 'Colombo, Sri Lanka',
      work_arrangement: 'hybrid',
      employment_type: 'full-time',
      skills: ['Java', 'Spring Boot', 'PostgreSQL'],
      seniority: 'senior',
      date_posted: new Date().toISOString(),
      application_route: 'email',
      contact_email: 'jobs@syscolabs.com',
      canonical_url: 'https://careers.syscolabs.com/jobs/1',
      fingerprint: 'fp123',
      status: 'new',
    };

    const result = calculateFitScore(job, mockProfile, mockFacts);
    expect(result.score).toBeGreaterThanOrEqual(85);
    expect(result.componentScores.skills).toBe(35); // 100% matched verified skills
    expect(result.componentScores.titleAlignment).toBe(15);
    expect(result.matchedRequirements).toContain('Verified skill: Java');
    expect(result.matchedRequirements).toContain('Verified skill: Spring Boot');
  });

  it('excludes jobs that violate non-negotiable remote constraints', () => {
    const onsiteForeignJob: Job = {
      id: 'job_2',
      title: 'Java Developer',
      employer: 'London Tech',
      location: 'London, UK',
      work_arrangement: 'onsite',
      employment_type: 'full-time',
      skills: ['Java'],
      application_route: 'official form',
      canonical_url: 'https://london.tech/jobs/2',
      fingerprint: 'fp456',
      status: 'new',
    };

    const result = calculateFitScore(onsiteForeignJob, mockProfile, mockFacts);
    expect(result.excluded).toBe(true);
    expect(result.score).toBe(0);
    expect(result.exclusionReason).toContain('strictly onsite');
  });
});
