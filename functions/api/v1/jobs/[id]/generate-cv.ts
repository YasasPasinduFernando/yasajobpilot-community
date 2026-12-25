import { D1Client } from '../../../../../src/lib/db';
import { generateTailoredCV } from '../../../../../src/lib/documents';
import { UserProfile, ProfileFact, Job } from '../../../../../src/types';

interface Env {
  DB: any;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { params, env } = context;
  const db = new D1Client(env.DB);
  const jobId = params.id as string;

  const job = await db.first<Job>('SELECT * FROM jobs WHERE id = ?', [jobId]);
  if (!job) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'NOT_FOUND', message: 'Job not found' } }),
      { status: 404, headers: { 'Content-Type': 'application/json' } }
    );
  }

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
        target_roles: [],
        work_preferences: {},
        profile_version: 1,
      };

  const doc = await generateTailoredCV(job, profile, facts);

  // Store in application_drafts
  const draftId = `draft_${crypto.randomUUID()}`;
  await db.execute(
    `INSERT INTO application_drafts (id, job_id, document_type, content_json, rendered_text, version_hash, state)
     VALUES (?, ?, 'cv', ?, ?, ?, 'draft')`,
    [draftId, jobId, JSON.stringify({ facts: doc.usedFacts }), doc.renderedText, doc.versionHash]
  );

  return new Response(JSON.stringify({ success: true, data: { draftId, ...doc } }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
