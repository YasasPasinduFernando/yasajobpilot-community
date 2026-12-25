import { describe, it, expect, vi } from 'vitest';
import { ITProAdapter } from '../src/lib/discovery/adapters/itpro';
import { TopJobsAdapter } from '../src/lib/discovery/adapters/topjobs';
import { RssFeedAdapter } from '../src/lib/discovery/adapters/rss';
import { IkmanJobsAdapter } from '../src/lib/discovery/adapters/ikman';
import { JobDiscoveryEngine } from '../src/lib/discovery/engine';
import { D1Client } from '../src/lib/db';

describe('Job Discovery Adapters & Engine', () => {
  it('parses ITPro.lk HTML job cards accurately', () => {
    const adapter = new ITProAdapter();
    const mockHtml = `
      <article class="job-card" id="1001">
        <a href="https://itpro.lk/job/1001" class="jcl">
          <h3 class="jc-title">Senior Java Engineer (Spring Boot)</h3>
          <span class="jc-company">Dialog Enterprise</span>
          <span class="la">Colombo</span>
          <time datetime="2026-10-28T12:00:00Z">28 Oct</time>
        </a>
      </article>
      <article class="job-card" id="1002">
        <a href="https://itpro.lk/job/1002" class="jcl">
          <h3 class="jc-title">Full Stack TypeScript Developer (Remote)</h3>
          <span class="jc-company">Sysco LABS</span>
          <span class="la">Remote</span>
        </a>
      </article>
    `;

    const results = adapter.parseHtml(mockHtml, 10);
    expect(results).toHaveLength(2);

    expect(results[0].externalId).toBe('1001');
    expect(results[0].title).toBe('Senior Java Engineer (Spring Boot)');
    expect(results[0].employer).toBe('Dialog Enterprise');
    expect(results[0].location).toContain('Colombo');
    expect(results[0].skills).toContain('Java');
    expect(results[0].skills).toContain('Spring Boot');

    expect(results[1].workArrangement).toBe('remote');
    expect(results[1].skills).toContain('TypeScript');
  });

  it('parses TopJobs.lk popup listing links accurately', () => {
    const adapter = new TopJobsAdapter();
    const mockHtml = `
      <span class="job-link">
        <a href="JavaScript:openSizeWindow('employer/JobAdvertismentServlet?ac=123&ec=456&jc=TJ999', 800, 600)">
          Senior Software Engineer - Java
          <h5>Virtusa (Pvt) Ltd</h5>
        </a>
      </span>
    `;

    const results = adapter.parseHtml(mockHtml, 5);
    expect(results).toHaveLength(1);
    expect(results[0].externalId).toBe('TJ999');
    expect(results[0].title).toBe('Senior Software Engineer - Java');
    expect(results[0].employer).toBe('Virtusa (Pvt) Ltd');
    expect(results[0].url).toContain('employer/JobAdvertismentServlet');
    expect(results[0].skills).toContain('Java');
  });

  it('parses ikman.lk JSON-LD item lists accurately', () => {
    const adapter = new IkmanJobsAdapter();
    const mockHtml = `
      <html>
        <head>
          <script data-testid='serp_listing_schema' type="application/ld+json">
          {
            "@context": "https://schema.org/",
            "@type": "ItemList",
            "itemListElement": [
              {
                "@type": "ListItem",
                "name": "Software Engineer (Java/Spring Boot)",
                "url": "https://ikman.lk/en/ad/software-engineer-colombo-10"
              },
              {
                "@type": "ListItem",
                "name": "Full Stack Developer",
                "url": "https://ikman.lk/en/ad/full-stack-developer-kandy-5"
              }
            ]
          }
          </script>
        </head>
      </html>
    `;

    const results = adapter.parseHtml(mockHtml, 5);
    expect(results).toHaveLength(2);
    expect(results[0].title).toBe('Software Engineer (Java/Spring Boot)');
    expect(results[0].location).toBe('Colombo, Sri Lanka');
    expect(results[0].skills).toContain('Java');
    expect(results[0].skills).toContain('Spring Boot');
    expect(results[1].location).toBe('Kandy, Sri Lanka');
  });

  it('parses RSS 2.0 XML vacancy feeds accurately', () => {
    const adapter = new RssFeedAdapter('test-rss', 'Test RSS', 'https://example.com/rss');
    const mockXml = `
      <?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0">
        <channel>
          <title>Remote Jobs</title>
          <item>
            <title><![CDATA[Stripe: Backend Staff Engineer]]></title>
            <link>https://example.com/jobs/stripe-backend</link>
            <description><![CDATA[We are looking for a staff engineer skilled in Java, Docker, and distributed systems.]]></description>
            <pubDate>Mon, 27 Oct 2026 14:00:00 GMT</pubDate>
          </item>
        </channel>
      </rss>
    `;

    const results = adapter.parseXml(mockXml, 5);
    expect(results).toHaveLength(1);
    expect(results[0].employer).toBe('Stripe');
    expect(results[0].title).toBe('Backend Staff Engineer');
    expect(results[0].skills).toContain('Java');
    expect(results[0].skills).toContain('Docker');
  });

  it('orchestrates complete 10-stage pipeline: discovery, matching, documents, applications, and approvals', async () => {
    const engine = new JobDiscoveryEngine();

    // Mock an adapter returning an email-based vacancy
    const mockAdapter = {
      key: 'mock-source',
      label: 'Mock Tech Jobs',
      baseUrl: 'https://mock.example.com',
      fetchVacancies: vi.fn().mockResolvedValue([
        {
          externalId: 'ext_1',
          sourceKey: 'mock-source',
          title: 'Senior Java Backend Engineer',
          employer: 'Enterprise Bank',
          location: 'Colombo, Sri Lanka',
          workArrangement: 'hybrid',
          employmentType: 'full-time',
          url: 'https://mock.example.com/jobs/1',
          contactEmail: 'careers@enterprisebank.lk',
          description: 'Looking for a Senior Java Developer with Spring Boot, REST APIs, and Oracle SQL experience.',
          skills: ['Java', 'Spring Boot', 'REST APIs', 'SQL'],
          applicationRoute: 'email',
        },
      ]),
    };

    engine.registerAdapter(mockAdapter as any);

    // Track D1 insertions
    const insertedJobs: any[] = [];
    const insertedDrafts: any[] = [];
    const insertedScores: any[] = [];
    const insertedApplications: any[] = [];
    const insertedApprovals: any[] = [];
    const insertedAttachments: any[] = [];

    const mockD1 = {
      prepare: (sql: string) => ({
        bind: (...args: any[]) => ({
          first: async () => {
            if (sql.includes('SELECT * FROM user_profile')) return null;
            if (sql.includes('SELECT value_json FROM settings')) return null;
            if (sql.includes('SELECT id, canonical_url')) return null; // No duplicate
            if (sql.includes('SELECT id FROM application_drafts')) return null;
            return null;
          },
          all: async () => {
            if (sql.includes('SELECT * FROM profile_facts')) {
              return {
                results: [
                  {
                    id: 'f1',
                    category: 'technical_skill',
                    claim_text: 'Java',
                    state: 'user-confirmed',
                    confidence: 1.0,
                  },
                  {
                    id: 'f2',
                    category: 'technical_skill',
                    claim_text: 'Spring Boot',
                    state: 'user-confirmed',
                    confidence: 1.0,
                  },
                  {
                    id: 'f3',
                    category: 'technical_skill',
                    claim_text: 'REST APIs',
                    state: 'user-confirmed',
                    confidence: 1.0,
                  },
                  {
                    id: 'f4',
                    category: 'technical_skill',
                    claim_text: 'SQL',
                    state: 'user-confirmed',
                    confidence: 1.0,
                  },
                  {
                    id: 'f5',
                    category: 'experience',
                    claim_text: 'Develop enterprise digital banking backend in Java and Spring Boot',
                    state: 'user-confirmed',
                    confidence: 1.0,
                  },
                ],
              };
            }
            if (sql.includes('SELECT * FROM job_sources')) {
              return {
                results: [
                  { id: 'src_mock', key: 'mock-source', label: 'Mock Tech Jobs', enabled: 1 },
                ],
              };
            }
            return { results: [] };
          },
          run: async () => {
            if (sql.includes('INSERT INTO jobs')) insertedJobs.push(args);
            if (sql.includes('INSERT INTO job_scores')) insertedScores.push(args);
            if (sql.includes('INSERT INTO application_drafts')) insertedDrafts.push(args);
            if (sql.includes('INSERT INTO applications')) insertedApplications.push(args);
            if (sql.includes('INSERT INTO approvals')) insertedApprovals.push(args);
            if (sql.includes('INSERT INTO approval_attachments')) insertedAttachments.push(args);
            return { results: [], success: true };
          },
        }),
      }),
      batch: async () => [],
      exec: async () => ({ count: 0, duration: 0 }),
    };

    const db = new D1Client(mockD1 as any);
    const results = await engine.runDiscovery(db, { sourceKeys: ['mock-source'] });

    expect(results).toHaveLength(1);
    expect(results[0].itemsFound).toBe(1);
    expect(results[0].itemsImported).toBe(1);

    // Stage 2: Stored in D1
    expect(insertedJobs.length).toBe(1);

    // Stage 4 & 5: Match score calculated & persisted
    expect(insertedScores.length).toBe(1);

    // Stage 6: Tailored CV + Cover Letter + Recruiter Email generated
    expect(insertedDrafts.length).toBe(3); // 1 CV + 1 Cover Letter + 1 Recruiter Email

    // Stage 7: Job-specific application record created
    expect(insertedApplications.length).toBe(1);

    // Stage 8 & 9: Approval queued for email dispatch
    expect(insertedApprovals.length).toBe(1);

    // Attachment hashes stored with zero binaries
    expect(insertedAttachments.length).toBe(2);
  });
});
