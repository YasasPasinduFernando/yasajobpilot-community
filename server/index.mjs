#!/usr/bin/env node
/**
 * YasaJobPilot Community Edition — Self-Hosted Local-First Server
 * Uses Node.js built-in `http` and `node:sqlite` (zero extra runtime dependencies).
 *
 * Serves:
 *   - Built React SPA (`dist/`)
 *   - Local sandbox application portal (`/test-portal`)
 *   - Authenticated / local-loopback `/api/v1/*` endpoints backed by SQLite
 *   - Transparent audit / activity log + Global Pause / Emergency Stop
 *   - Safe SMTP testing (defaults to local Mailpit at 127.0.0.1:1025)
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const DEMO_DIR = path.join(ROOT, 'demo');
const DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || 'data');
const PORT = parseInt(process.env.PORT || '4173', 10);
const HOST = process.env.HOST || '127.0.0.1';
const SMTP_HOST = process.env.SMTP_HOST || '127.0.0.1';
const SMTP_PORT = parseInt(process.env.SMTP_PORT || '1025', 10);

fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = path.join(DATA_DIR, 'yasajobpilot.sqlite');
const db = new DatabaseSync(DB_PATH);

// Initialize minimal self-hosted schema
db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    employer TEXT NOT NULL,
    location TEXT,
    work_arrangement TEXT,
    employment_type TEXT,
    salary TEXT,
    skills_json TEXT,
    description TEXT,
    application_route TEXT,
    contact_email TEXT,
    application_url TEXT,
    canonical_url TEXT UNIQUE,
    fingerprint TEXT UNIQUE,
    status TEXT DEFAULT 'new',
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS approvals (
    id TEXT PRIMARY KEY,
    job_id TEXT,
    action_type TEXT NOT NULL,
    recipient TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    state TEXT DEFAULT 'pending',
    reason TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS activity_log (
    id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    summary TEXT NOT NULL,
    metadata_json TEXT,
    created_at TEXT NOT NULL
  );
`);

function logActivity(eventType, summary, metadata = {}) {
  db.prepare(
    'INSERT INTO activity_log (id, event_type, summary, metadata_json, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(`act_${crypto.randomUUID()}`, eventType, summary, JSON.stringify(metadata), new Date().toISOString());
}

const DEFAULT_POLICY = {
  mode: process.env.DEFAULT_AUTOMATION_MODE || 'approval_required',
  paused: false,
  emergencyStop: false,
  scheduledDiscoveryEnabled: false,
  discoveryFrequencyHours: 6,
  minMatchScoreForShortlist: 50,
  autoPrepareDocuments: true,
  minMatchScoreForDocuments: 60,
  minMatchScoreForAutoApply: 80,
  dailyApplicationLimit: parseInt(process.env.DAILY_APPLICATION_LIMIT || '5', 10),
  monthlyApplicationLimit: 50,
  requireHumanApprovalForEmail: true,
  requireHumanApprovalForForms: true,
  pauseOnCaptcha: true,
  pauseOnSensitiveQuestions: true,
  keepRepliesAsDraftOnly: true,
  autoApplyExplicitConsentConfirmed: false,
  enabledSources: ['mock-demo-feed', 'rss-public'],
  aiProvider: process.env.AI_PROVIDER || 'none',
};

function getPolicy() {
  const row = db.prepare('SELECT value_json, updated_at FROM settings WHERE key = ?').get('automation_policy');
  if (!row) return DEFAULT_POLICY;
  try {
    return { ...DEFAULT_POLICY, ...JSON.parse(row.value_json), updatedAt: row.updated_at };
  } catch {
    return DEFAULT_POLICY;
  }
}

function savePolicy(policy) {
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at'
  ).run('automation_policy', JSON.stringify(policy), now);
  return { ...policy, updatedAt: now };
}

/**
 * Minimal plain SMTP sender for local Mailpit / test inbox verification.
 * Does NOT support sending to external production relays without TLS configuration.
 */
function sendPlainSmtp({ host, port, from, to, subject, body }) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    socket.setTimeout(5000);
    let step = 0;
    let buf = '';
    const messageId = `<${Date.now()}.${crypto.randomUUID()}@yasajobpilot.local>`;
    const cmds = [
      `EHLO yasajobpilot.local\r\n`,
      `MAIL FROM:<${from}>\r\n`,
      `RCPT TO:<${to}>\r\n`,
      `DATA\r\n`,
      `From: ${from}\r\nTo: ${to}\r\nSubject: ${subject}\r\nMessage-ID: ${messageId}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${body}\r\n.\r\n`,
      `QUIT\r\n`,
    ];

    socket.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      if (!buf.endsWith('\r\n')) return;
      const lines = buf.trim().split('\r\n');
      const last = lines[lines.length - 1];
      if (!/^\d{3}\s/.test(last)) return; // wait for final multiline response
      const code = parseInt(last.slice(0, 3), 10);
      buf = '';
      if (code >= 400) {
        socket.end();
        return reject(new Error(`SMTP error ${last}`));
      }
      if (step < cmds.length) {
        socket.write(cmds[step++]);
      } else {
        socket.end();
        resolve({ accepted: true, messageId, lastResponse: last });
      }
    });
    socket.on('timeout', () => {
      socket.destroy();
      reject(new Error('SMTP connection timed out'));
    });
    socket.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 2 * 1024 * 1024) reject(new Error('Payload too large'));
    });
    req.on('end', () => resolve(data ? JSON.parse(data) : {}));
    req.on('error', reject);
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  const pathname = url.pathname;

  try {
    // Health
    if (pathname === '/api/v1/health') {
      return sendJson(res, 200, {
        status: 'ok',
        mode: 'self-hosted-local',
        database: 'sqlite',
        smtpTarget: `${SMTP_HOST}:${SMTP_PORT}`,
        timestamp: new Date().toISOString(),
      });
    }

    // Automation settings
    if (pathname === '/api/v1/automation/settings' && req.method === 'GET') {
      return sendJson(res, 200, { success: true, data: getPolicy() });
    }
    if (pathname === '/api/v1/automation/settings' && req.method === 'POST') {
      const body = await readBody(req);
      const current = getPolicy();
      if (body.mode === 'auto_apply' && !body.autoApplyExplicitConsentConfirmed && !current.autoApplyExplicitConsentConfirmed) {
        return sendJson(res, 400, {
          success: false,
          error: { code: 'CONSENT_REQUIRED', message: 'Explicit consent is required to enable Auto-Apply.' },
        });
      }
      const next = savePolicy({ ...current, ...body });
      logActivity('POLICY_UPDATED', `Updated automation policy (mode=${next.mode}, paused=${next.paused}, emergencyStop=${next.emergencyStop})`);
      return sendJson(res, 200, { success: true, data: next });
    }

    // Global Pause / Emergency Stop
    if (pathname === '/api/v1/automation/emergency-stop' && req.method === 'POST') {
      const body = await readBody(req);
      const next = savePolicy({ ...getPolicy(), emergencyStop: body.active !== false, paused: true });
      logActivity('EMERGENCY_STOP', next.emergencyStop ? 'Emergency stop activated' : 'Emergency stop cleared');
      return sendJson(res, 200, { success: true, data: next });
    }

    // Jobs list & mock discovery
    if (pathname === '/api/v1/jobs' && req.method === 'GET') {
      const rows = db.prepare('SELECT * FROM jobs ORDER BY created_at DESC LIMIT 100').all();
      return sendJson(res, 200, {
        success: true,
        data: rows.map((r) => ({ ...r, skills: JSON.parse(r.skills_json || '[]') })),
      });
    }
    if (pathname === '/api/v1/jobs/discover' && req.method === 'POST') {
      const policy = getPolicy();
      if (policy.emergencyStop || policy.paused) {
        return sendJson(res, 423, {
          success: false,
          error: { code: 'AUTOMATION_PAUSED', message: 'Discovery blocked while pause or emergency stop is active.' },
        });
      }
      const mockPath = path.join(DEMO_DIR, 'mock-vacancies.json');
      const items = JSON.parse(fs.readFileSync(mockPath, 'utf-8'));
      let imported = 0;
      let duplicates = 0;
      const now = new Date().toISOString();
      const insert = db.prepare(`
        INSERT OR IGNORE INTO jobs
        (id, title, employer, location, work_arrangement, employment_type, salary, skills_json, description, application_route, contact_email, application_url, canonical_url, fingerprint, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const j of items) {
        const result = insert.run(
          j.id, j.title, j.employer, j.location || null, j.work_arrangement || 'unknown',
          j.employment_type || 'full-time', j.salary || null, JSON.stringify(j.skills || []),
          j.description || '', j.application_route || 'official form', j.contact_email || null,
          j.application_url || null, j.canonical_url, j.fingerprint, j.status || 'new', now
        );
        if (result.changes > 0) imported++;
        else duplicates++;
      }
      logActivity('DISCOVERY_RUN', `Checked ${items.length} demo vacancies: ${imported} imported, ${duplicates} duplicates skipped.`);
      return sendJson(res, 200, {
        success: true,
        totalFound: items.length,
        totalImported: imported,
        totalUpdated: 0,
        totalDuplicatesSkipped: duplicates,
      });
    }

    // Activity Log
    if (pathname === '/api/v1/activity' && req.method === 'GET') {
      const rows = db.prepare('SELECT * FROM activity_log ORDER BY created_at DESC LIMIT 100').all();
      return sendJson(res, 200, { success: true, data: rows });
    }

    // Bridge / Integration truthful offline diagnostics
    if (pathname === '/api/v1/bridge/status') {
      return sendJson(res, 200, {
        success: true,
        data: { status: 'offline', mode: 'self-hosted-local', note: 'Optional workstation bridge is not running.' },
      });
    }
    if (pathname === '/api/v1/integrations/n8n/status') {
      return sendJson(res, 200, {
        configured: Boolean(process.env.N8N_WEBHOOK_URL),
        status: 'offline',
        endpoint: process.env.N8N_WEBHOOK_URL || 'http://127.0.0.1:5678',
      });
    }
    if (pathname === '/api/v1/integrations/openclaw/status') {
      return sendJson(res, 200, {
        configured: Boolean(process.env.OPENCLAW_CDP_URL),
        status: 'offline',
        endpoint: process.env.OPENCLAW_CDP_URL || 'http://127.0.0.1:9222',
        activeTasksCount: 0,
      });
    }
    if (pathname === '/api/v1/integrations/openclaw/task') {
      return sendJson(res, 200, { success: true, tasks: [] });
    }

    // Safe local test SMTP notification (Mailpit)
    if (pathname === '/api/v1/mail/test-notification' && req.method === 'POST') {
      const body = await readBody(req);
      const to = body.to || process.env.REPORT_TO_EMAIL || 'applicant@example.com';
      const result = await sendPlainSmtp({
        host: SMTP_HOST,
        port: SMTP_PORT,
        from: process.env.GMAIL_ADDRESS || 'yasajobpilot@local.test',
        to,
        subject: '[YasaJobPilot] Local Sandbox Test Notification',
        body: 'This message verified local SMTP delivery (e.g. Mailpit). No external employer was contacted.',
      });
      logActivity('MAIL_TEST_SENT', `Test email accepted by ${SMTP_HOST}:${SMTP_PORT} for ${to}`, { messageId: result.messageId });
      return sendJson(res, 200, { success: true, data: result });
    }

    // Mock Test Application Portal
    if (pathname === '/test-portal' || pathname === '/test-portal/') {
      const html = fs.readFileSync(path.join(DEMO_DIR, 'test-portal', 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html);
    }

    // Static SPA files
    let filePath = path.join(DIST_DIR, pathname === '/' ? 'index.html' : pathname);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(DIST_DIR, 'index.html');
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    return sendJson(res, 500, { success: false, error: { code: 'SERVER_ERROR', message: err.message } });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`YasaJobPilot Community Edition running at http://${HOST}:${PORT}`);
  console.log(`Local SQLite DB: ${DB_PATH}`);
  console.log(`Local Test Portal: http://${HOST}:${PORT}/test-portal`);
  console.log(`SMTP target: ${SMTP_HOST}:${SMTP_PORT}`);
});
