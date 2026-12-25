import { authenticateRequest } from '../../../../src/lib/auth';

interface Env {
  AUTH_SECRET?: string;
  ALLOWED_USER_EMAIL?: string;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const auth = await authenticateRequest(request, env);

  if (!auth.authenticated) {
    return new Response(
      JSON.stringify({ success: false, data: { authenticated: false } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }

  return new Response(
    JSON.stringify({
      success: true,
      data: {
        authenticated: true,
        email: auth.userEmail,
        method: auth.method,
      },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
