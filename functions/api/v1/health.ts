interface Env {
  DB: any;
  GMAIL_ADDRESS?: string;
  GMAIL_APP_PASSWORD?: string;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const detailed = url.searchParams.get('detailed') === 'true';

  if (!detailed) {
    // Minimal public liveness response
    return new Response(
      JSON.stringify({
        status: 'ok',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // Deep diagnostic status (auth validated by _middleware)
  let d1Status: 'healthy' | 'degraded' | 'failed' = 'healthy';
  let d1LatencyMs = 0;
  const start = Date.now();

  try {
    if (env.DB) {
      await env.DB.prepare('SELECT 1').first();
      d1LatencyMs = Date.now() - start;
    } else {
      d1Status = 'degraded';
    }
  } catch {
    d1Status = 'failed';
  }

  const isSmtpConfigured = Boolean(env.GMAIL_ADDRESS && env.GMAIL_APP_PASSWORD);

  return new Response(
    JSON.stringify({
      success: true,
      data: {
        timestamp: new Date().toISOString(),
        pagesApi: 'healthy',
        d1Database: d1Status,
        d1LatencyMs,
        mail: {
          smtp: isSmtpConfigured ? 'configured' : 'unconfigured',
          imap: isSmtpConfigured ? 'configured' : 'unconfigured',
        },
        scheduler: 'healthy',
        freeTierStatus: {
          guardrailActive: true,
          queryBoundingLimit: 50,
        },
      },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
