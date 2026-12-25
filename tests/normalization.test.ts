import { describe, it, expect } from 'vitest';
import { normalizeUrl, normalizeTitle, normalizeCompany, generateJobFingerprint } from '../src/lib/normalization';

describe('Normalization Utilities', () => {
  it('strips tracking query params and trailing slashes from URLs', () => {
    const raw = 'https://jobs.example.com/careers/software-engineer/?utm_source=linkedin&utm_medium=feed&ref=123#apply';
    const normalized = normalizeUrl(raw);
    expect(normalized).toBe('https://jobs.example.com/careers/software-engineer');
  });

  it('normalizes titles by trimming punctuation and whitespace', () => {
    expect(normalizeTitle(' Senior Java Developer (Backend) 🔥 ')).toBe('senior java developer backend');
  });

  it('normalizes company names by removing corporate suffixes', () => {
    expect(normalizeCompany('Acme Technologies Pvt Ltd.')).toBe('acme');
    expect(normalizeCompany('Globex Corporation LLC')).toBe('globex');
  });

  it('generates consistent fingerprints for identical jobs', async () => {
    const jobA = {
      employer: 'WSO2 Lanka (Pvt) Ltd',
      title: 'Senior Software Engineer - Backend',
      location: 'Colombo, Sri Lanka',
      description: 'We are seeking an experienced Java engineer for our cloud identity team.',
    };
    const jobB = {
      employer: 'WSO2',
      title: 'Senior Software Engineer (Backend)',
      location: 'Colombo, Sri Lanka',
      description: 'We are seeking an experienced Java engineer for our cloud identity team. Great benefits.',
    };

    const fpA = await generateJobFingerprint(jobA);
    const fpB = await generateJobFingerprint(jobB);
    expect(fpA).toBe(fpB);
  });
});
