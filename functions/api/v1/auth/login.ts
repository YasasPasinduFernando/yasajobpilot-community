import { createSessionToken, buildSetCookieHeader } from '../../../../src/lib/auth';

interface Env {
  AUTH_SECRET?: string;
  APP_PASSPHRASE?: string;
  ALLOWED_USER_EMAIL?: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;

  try {
    const body = (await request.json()) as { secret?: string; email?: string };
    const authSecret = env.APP_PASSPHRASE || env.AUTH_SECRET || 'dev_secret_fallback_do_not_use_in_prod';
    const allowedEmail = (env.ALLOWED_USER_EMAIL || 'user@example.com').toLowerCase().trim();

    // Verify passphrase / secret
    if (!body.secret || body.secret !== authSecret) {
      return new Response(
        JSON.stringify({ success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid authentication secret.' } }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const email = (body.email || allowedEmail).toLowerCase().trim();
    const token = await createSessionToken(email, authSecret);
    const cookieHeader = buildSetCookieHeader(token, true);

    return new Response(
      JSON.stringify({ success: true, data: { email, message: 'Authenticated successfully' } }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': cookieHeader,
        },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'BAD_REQUEST', message: (err as Error).message } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
