import { D1Client } from '../../../../src/lib/db';
import { normalizeUrl, generateJobFingerprint } from '../../../../src/lib/normalization';
import { calculateFitScore } from '../../../../src/lib/scoring';
import { Job, UserProfile, ProfileFact } from '../../../../src/types';

interface Env {
  DB: any;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);

  try {
    const body = (await request.json()) as {
      url: string;
      title?: string;
      employer?: string;
      location?: string;
      description?: string;
      skills?: string[];
      application_route?: string;
      contact_email?: string;
    };

    if (!body.url) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'MISSING_URL', message: 'Vacancy URL is required' } }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const canonicalUrl = normalizeUrl(body.url);

    // Check duplicate by canonical URL
    const existingJob = await db.first<any>('SELECT id, title, employer FROM jobs WHERE canonical_url = ?', [canonicalUrl]);
    if (existingJob) {
      return new Response(
        JSON.stringify({
          success: false,
          error: {
            code: 'DUPLICATE_JOB',
            message: `This vacancy has already been imported as "${existingJob.title}" at ${existingJob.employer}.`,
            existingJobId: existingJob.id,
          },
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Attempt bounded fetch to extract title/meta tags if not provided
    let title = body.title;
    let employer = body.employer;
    let description = body.description || '';
    let contactEmail = body.contact_email;

    if (!title || !employer) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4000);
        const resp = await fetch(canonicalUrl, { signal: controller.signal });
        clearTimeout(timeout);
        if (resp.ok) {
          const html = await resp.text();
          const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
          if (titleMatch && !title) {
            const rawTitle = titleMatch[1].split(/[|-]/)[0].trim();
            title = rawTitle || 'Software Engineer';
          }
          // Check for mailto
          const mailtoMatch = html.match(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i);
          if (mailtoMatch && !contactEmail) {
            contactEmail = mailtoMatch[1];
          }
        }
      } catch {
        // Fallback to defaults
      }
    }

    title = title || 'Software Engineer';
    employer = employer || 'Technology Company';
    const location = body.location || 'Colombo, Sri Lanka';
    const skills = body.skills || ['Java', 'TypeScript', 'Cloud'];
    const route = body.application_route || (contactEmail ? 'email' : 'official form');

    const fingerprint = await generateJobFingerprint({
      employer,
      title,
      location,
      description,
    });

    const jobId = `job_${crypto.randomUUID()}`;
    const newJob: Job = {
      id: jobId,
      title,
      employer,
      location,
      work_arrangement: 'hybrid',
      employment_type: 'full-time',
      description,
      skills,
      application_route: route as any,
      contact_email: contactEmail,
      canonical_url: canonicalUrl,
      fingerprint,
      status: 'new',
    };

    // Insert job
    await db.execute(
      `INSERT INTO jobs (id, title, employer, location, work_arrangement, employment_type, description, skills, application_route, contact_email, canonical_url, fingerprint, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newJob.id,
        newJob.title,
        newJob.employer,
        newJob.location,
        newJob.work_arrangement,
        newJob.employment_type,
        newJob.description,
        JSON.stringify(newJob.skills),
        newJob.application_route,
        newJob.contact_email || null,
        newJob.canonical_url,
        newJob.fingerprint,
        newJob.status,
      ]
    );

    // Fetch user profile and confirmed facts to calculate fit score
    const profileRow = await db.first<any>('SELECT * FROM user_profile LIMIT 1');
    const facts = await db.query<ProfileFact>('SELECT * FROM profile_facts WHERE state = "user-confirmed"');

    const profile: UserProfile = profileRow
      ? {
          ...profileRow,
          target_roles: typeof profileRow.target_roles === 'string' ? JSON.parse(profileRow.target_roles) : profileRow.target_roles || [],
          work_preferences: typeof profileRow.work_preferences === 'string' ? JSON.parse(profileRow.work_preferences) : profileRow.work_preferences || {},
        }
      : {
          id: 'usr_default',
          display_name: 'Candidate',
          contact_email: 'candidate@example.com',
          target_roles: ['Software Engineer'],
          work_preferences: { remote: true, hybrid: true },
          profile_version: 1,
        };

    const fitScore = calculateFitScore(newJob, profile, facts);

    // Save score
    const scoreId = `score_${crypto.randomUUID()}`;
    await db.execute(
      `INSERT INTO job_scores (id, job_id, profile_version, score, confidence, component_scores, matched_requirements, missing_requirements, unknowns, reasons)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        scoreId,
        jobId,
        profile.profile_version || 1,
        fitScore.score,
        fitScore.confidence,
        JSON.stringify(fitScore.componentScores),
        JSON.stringify(fitScore.matchedRequirements),
        JSON.stringify(fitScore.missingRequirements),
        JSON.stringify(fitScore.unknowns),
        JSON.stringify(fitScore.reasons),
      ]
    );

    await db.logAuditEvent('JOB_IMPORTED', 'jobs', jobId, { canonicalUrl, score: fitScore.score });

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          job: newJob,
          score: fitScore,
          message: 'Job successfully imported and scored.',
        },
      }),
      { status: 201, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'IMPORT_FAILED', message: (err as Error).message } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
