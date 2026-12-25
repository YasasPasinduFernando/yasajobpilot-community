import { describe, it, expect } from 'vitest';
import {
  createSessionToken,
  verifySessionToken,
  authenticateRequest,
  buildSetCookieHeader,
} from '../src/lib/auth';

describe('API Authorization & Session Cookie Security', () => {
  const secret = 'test_super_secret_32_characters_long_key!';
  const userEmail = 'alex.perera@example.com';

  it('creates and verifies a valid HMAC-signed session token', async () => {
    const token = await createSessionToken(userEmail, secret);
    const result = await verifySessionToken(token, secret);
    expect(result.valid).toBe(true);
    expect(result.email).toBe(userEmail);
  });

  it('rejects tampered session tokens', async () => {
    const token = await createSessionToken(userEmail, secret);
    const tampered = token.slice(0, -4) + 'abcd';
    const result = await verifySessionToken(tampered, secret);
    expect(result.valid).toBe(false);
  });

  it('authenticates request via Cloudflare Access JWT & email headers', async () => {
    const req = new Request('https://yasajobpilot.app/api/v1/jobs', {
      headers: {
        'cf-access-authenticated-user-email': userEmail,
        'cf-access-jwt-assertion': 'mock.jwt.assertion',
      },
    });

    const auth = await authenticateRequest(req, {
      AUTH_SECRET: secret,
      ALLOWED_USER_EMAIL: userEmail,
    });

    expect(auth.authenticated).toBe(true);
    expect(auth.userEmail).toBe(userEmail);
    expect(auth.method).toBe('cloudflare_access');
  });

  it('authenticates request via secure HttpOnly session cookie', async () => {
    const token = await createSessionToken(userEmail, secret);
    const cookieHeader = `jobpilot_session=${token}; other=value`;

    const req = new Request('https://yasajobpilot.app/api/v1/jobs', {
      headers: {
        cookie: cookieHeader,
      },
    });

    const auth = await authenticateRequest(req, {
      AUTH_SECRET: secret,
      ALLOWED_USER_EMAIL: userEmail,
    });

    expect(auth.authenticated).toBe(true);
    expect(auth.userEmail).toBe(userEmail);
    expect(auth.method).toBe('session_cookie');
  });

  it('rejects unauthenticated requests without credentials', async () => {
    const req = new Request('https://yasajobpilot.app/api/v1/profile');
    const auth = await authenticateRequest(req, {
      AUTH_SECRET: secret,
      ALLOWED_USER_EMAIL: userEmail,
    });

    expect(auth.authenticated).toBe(false);
    expect(auth.method).toBe('none');
  });

  it('authenticates workstation bridge via Bearer or X-Bridge-Token header', async () => {
    const bridgeToken = 'bridge_secure_token_12345';
    const req = new Request('https://yasajobpilot.app/api/v1/bridge/tasks/poll', {
      headers: {
        'x-bridge-token': bridgeToken,
      },
    });

    const auth = await authenticateRequest(req, {
      AUTH_SECRET: secret,
      BRIDGE_TOKEN: bridgeToken,
    });

    expect(auth.authenticated).toBe(true);
    expect(auth.method).toBe('bearer_token');
    expect(auth.userEmail).toBe('local-bridge@workstation');
  });

  it('rejects workstation bridge with invalid token', async () => {
    const req = new Request('https://yasajobpilot.app/api/v1/bridge/tasks/poll', {
      headers: {
        'authorization': 'Bearer wrong_token',
      },
    });

    const auth = await authenticateRequest(req, {
      AUTH_SECRET: secret,
      BRIDGE_TOKEN: 'correct_token',
    });

    expect(auth.authenticated).toBe(false);
    expect(auth.method).toBe('none');
  });

  it('builds standard HttpOnly SameSite cookie string', () => {
    const header = buildSetCookieHeader('test_token', true);
    expect(header).toContain('HttpOnly');
    expect(header).toContain('SameSite=Lax');
    expect(header).toContain('Secure');
    expect(header).toContain('jobpilot_session=');
  });
});
