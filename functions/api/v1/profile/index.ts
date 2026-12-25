import { D1Client } from '../../../../src/lib/db';
import { UserProfile } from '../../../../src/types';

interface Env {
  DB: any;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env } = context;
  const db = new D1Client(env.DB);

  let profile = await db.first<any>('SELECT * FROM user_profile LIMIT 1');

  if (!profile) {
    // Initialize default profile
    const id = 'usr_default';
    const defaultProfile: UserProfile = {
      id,
      display_name: 'Alex Perera',
      contact_email: 'alex.perera@example.com',
      location: 'Colombo, Sri Lanka',
      portfolio_url: 'https://portfolio.example.com',
      github_url: 'https://github.com/alex',
      target_roles: ['Senior Java Engineer', 'Backend Software Engineer', 'Full Stack Developer'],
      work_preferences: {
        remote: true,
        hybrid: true,
        onsite: false,
      },
      profile_version: 1,
    };

    await db.execute(
      `INSERT INTO user_profile (id, display_name, contact_email, location, portfolio_url, github_url, target_roles, work_preferences, profile_version)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        defaultProfile.display_name,
        defaultProfile.contact_email,
        defaultProfile.location,
        defaultProfile.portfolio_url,
        defaultProfile.github_url,
        JSON.stringify(defaultProfile.target_roles),
        JSON.stringify(defaultProfile.work_preferences),
        1,
      ]
    );

    profile = defaultProfile;
  } else {
    profile.target_roles = typeof profile.target_roles === 'string' ? JSON.parse(profile.target_roles) : profile.target_roles || [];
    profile.work_preferences = typeof profile.work_preferences === 'string' ? JSON.parse(profile.work_preferences) : profile.work_preferences || {};
  }

  return new Response(JSON.stringify({ success: true, data: profile }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};

export const onRequestPut: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const db = new D1Client(env.DB);

  try {
    const body = (await request.json()) as Partial<UserProfile>;
    const current = await db.first<any>('SELECT * FROM user_profile LIMIT 1');
    const id = current ? current.id : 'usr_default';
    const nextVersion = (current?.profile_version || 0) + 1;

    const targetRoles = JSON.stringify(body.target_roles || []);
    const workPrefs = JSON.stringify(body.work_preferences || {});

    await db.execute(
      `INSERT INTO user_profile (id, display_name, contact_email, phone, location, portfolio_url, linkedin_url, github_url, target_roles, work_preferences, profile_version, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, DATETIME('now'))
       ON CONFLICT(id) DO UPDATE SET
         display_name = excluded.display_name,
         contact_email = excluded.contact_email,
         phone = excluded.phone,
         location = excluded.location,
         portfolio_url = excluded.portfolio_url,
         linkedin_url = excluded.linkedin_url,
         github_url = excluded.github_url,
         target_roles = excluded.target_roles,
         work_preferences = excluded.work_preferences,
         profile_version = excluded.profile_version,
         updated_at = DATETIME('now')`,
      [
        id,
        body.display_name || 'Candidate',
        body.contact_email || '',
        body.phone || null,
        body.location || '',
        body.portfolio_url || null,
        body.linkedin_url || null,
        body.github_url || null,
        targetRoles,
        workPrefs,
        nextVersion,
      ]
    );

    await db.logAuditEvent('PROFILE_UPDATE', 'user_profile', id, { newVersion: nextVersion });

    return new Response(
      JSON.stringify({ success: true, data: { message: 'Profile updated', version: nextVersion } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'UPDATE_FAILED', message: (err as Error).message } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
