/**
 * Server-Side Authentication & Session Verification for YasaJobPilot
 * Supports Cloudflare Access headers and secure HttpOnly cookie sessions.
 */

const SESSION_COOKIE_NAME = 'jobpilot_session';
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days

async function getHmacKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function createSessionToken(email: string, secret: string): Promise<string> {
  const timestamp = Date.now().toString();
  const payload = `${email}:${timestamp}`;
  const key = await getHmacKey(secret);
  const enc = new TextEncoder();
  const signature = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  const sigHex = Array.from(new Uint8Array(signature)).map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${payload}:${sigHex}`;
}

export async function verifySessionToken(token: string, secret: string): Promise<{ valid: boolean; email?: string }> {
  const parts = token.split(':');
  if (parts.length !== 3) return { valid: false };

  const [email, timestampStr, sigHex] = parts;
  const timestamp = parseInt(timestampStr, 10);
  if (isNaN(timestamp)) return { valid: false };

  // Expiration check (7 days)
  if (Date.now() - timestamp > SESSION_MAX_AGE_SECONDS * 1000) {
    return { valid: false };
  }

  const payload = `${email}:${timestampStr}`;
  const key = await getHmacKey(secret);
  const enc = new TextEncoder();

  // Convert sigHex back to Uint8Array
  const match = sigHex.match(/.{1,2}/g);
  if (!match) return { valid: false };
  const sigBytes = new Uint8Array(match.map((byte) => parseInt(byte, 16)));

  const valid = await crypto.subtle.verify('HMAC', key, sigBytes, enc.encode(payload));
  return { valid, email: valid ? email : undefined };
}

export function parseCookies(cookieHeader: string | null): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const [name, val] = pair.split('=');
    if (name && val) {
      cookies[name.trim()] = decodeURIComponent(val.trim());
    }
  }
  return cookies;
}

export function buildSetCookieHeader(token: string, isProduction: boolean = true): string {
  const flags = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  ];
  if (isProduction) {
    flags.push('Secure');
  }
  return flags.join('; ');
}

export function buildClearCookieHeader(): string {
  return `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

export async function authenticateRequest(
  request: Request,
  env: { AUTH_SECRET?: string; BRIDGE_TOKEN?: string; ALLOWED_USER_EMAIL?: string }
): Promise<{ authenticated: boolean; userEmail?: string; method: 'cloudflare_access' | 'session_cookie' | 'bearer_token' | 'none' }> {
  const allowedEmail = env.ALLOWED_USER_EMAIL?.toLowerCase().trim();

  // 1. Primary: Cloudflare Access Identity
  const cfAccessEmail = request.headers.get('cf-access-authenticated-user-email');
  const cfAccessJwt = request.headers.get('cf-access-jwt-assertion');

  if (cfAccessEmail && cfAccessJwt) {
    const email = cfAccessEmail.toLowerCase().trim();
    if (!allowedEmail || email === allowedEmail) {
      return { authenticated: true, userEmail: email, method: 'cloudflare_access' };
    }
  }

  // 2. Bearer Token / Bridge Device Token Authentication
  const authHeader = request.headers.get('authorization');
  const bridgeHeader = request.headers.get('x-bridge-token');
  const secret = env.AUTH_SECRET || 'dev_secret_fallback_do_not_use_in_prod';
  const bridgeToken = env.BRIDGE_TOKEN || secret;

  let providedToken: string | null = null;
  if (bridgeHeader) {
    providedToken = bridgeHeader.trim();
  } else if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    providedToken = authHeader.slice(7).trim();
  }

  if (providedToken && (providedToken === bridgeToken || providedToken === secret)) {
    return { authenticated: true, userEmail: 'local-bridge@workstation', method: 'bearer_token' };
  }

  // 3. Fallback: Secure HttpOnly Session Cookie
  const cookieHeader = request.headers.get('cookie');
  const cookies = parseCookies(cookieHeader);
  const sessionToken = cookies[SESSION_COOKIE_NAME];

  if (sessionToken) {
    const { valid, email } = await verifySessionToken(sessionToken, secret);
    if (valid && email) {
      if (!allowedEmail || email.toLowerCase() === allowedEmail) {
        return { authenticated: true, userEmail: email, method: 'session_cookie' };
      }
    }
  }

  return { authenticated: false, method: 'none' };
}
