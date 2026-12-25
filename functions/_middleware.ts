import { authenticateRequest } from '../src/lib/auth';

interface Env {
  DB: any;
  AUTH_SECRET?: string;
  BRIDGE_TOKEN?: string;
  ALLOWED_USER_EMAIL?: string;
  GMAIL_ADDRESS?: string;
  GMAIL_APP_PASSWORD?: string;
  REPORT_TO_EMAIL?: string;
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env, next } = context;
  const url = new URL(request.url);

  // Allow static assets and frontend SPA routes through
  if (!url.pathname.startsWith('/api/')) {
    const response = await next();
    return response;
  }

  // Public unauthenticated routes:
  // 1. Basic liveness check: /api/v1/health (without ?detailed=true)
  if (url.pathname === '/api/v1/health' && url.searchParams.get('detailed') !== 'true') {
    return await next();
  }

  // 2. Auth endpoints: /api/v1/auth/login and /api/v1/auth/session
  if (url.pathname === '/api/v1/auth/login' || url.pathname === '/api/v1/auth/session') {
    return await next();
  }

  // All other /api/v1/* routes require active authentication
  const auth = await authenticateRequest(request, env);
  if (!auth.authenticated) {
    return new Response(
      JSON.stringify({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required. Please sign in via Cloudflare Access or session credentials.',
        },
      }),
      {
        status: 401,
        headers: {
          'Content-Type': 'application/json',
          'X-Content-Type-Options': 'nosniff',
        },
      }
    );
  }

  // Attach verified user email to request headers for downstream handlers
  const modifiedHeaders = new Headers(request.headers);
  if (auth.userEmail) {
    modifiedHeaders.set('x-authenticated-user', auth.userEmail);
  }

  const response = await next();

  // Add security headers
  const finalHeaders = new Headers(response.headers);
  finalHeaders.set('X-Content-Type-Options', 'nosniff');
  finalHeaders.set('X-Frame-Options', 'DENY');
  finalHeaders.set('Referrer-Policy', 'strict-origin-when-cross-origin');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: finalHeaders,
  });
};
