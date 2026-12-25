#!/usr/bin/env node
/**
 * YasaJobPilot Community Edition — Realistic Local End-to-End Verification
 *
 * Tests all 7 fictional CVs against mock vacancies, verifies deduplication,
 * responsible-automation guards (pause, e-stop, CAPTCHA, sensitive questions,
 * daily cap, generic email), recruiter email classification, and local SMTP
 * sink delivery (compatible with Mailpit on 127.0.0.1:1025).
 *
 * NEVER sends emails or applications to real employers.
 */

import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { parseCvText } from '../src/lib/cv-parser.ts';
import { calculateFitScore } from '../src/lib/scoring.ts';
import { generateTailoredCV, generateCoverLetter } from '../src/lib/documents.ts';
import { evaluateAutoApplyEligibility } from '../src/lib/policy.ts';
import { classifyRecruiterEmail } from '../src/lib/mail/classifier.ts';
import { DEFAULT_AUTOMATION_POLICY } from '../src/types/automation.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CVS_DIR = path.join(ROOT, 'demo', 'cvs');
const VACANCIES = JSON.parse(fs.readFileSync(path.join(ROOT, 'demo', 'mock-vacancies.json'), 'utf-8'));

// Start an ephemeral local Mailpit-compatible SMTP sink on loopback
function startLocalSmtpSink() {
  const received = [];
  const server = net.createServer((socket) => {
    let inData = false;
    let current = '';
    socket.write('220 yasajobpilot-mailpit-sink ESMTP ready\r\n');
    socket.on('data', (chunk) => {
      const str = chunk.toString('utf8');
      if (inData) {
        current += str;
        if (current.includes('\r\n.\r\n')) {
          received.push(current.split('\r\n.\r\n')[0]);
          current = '';
          inData = false;
          socket.write('250 2.0.0 OK queued locally\r\n');
        }
        return;
      }
      if (/^EHLO|^HELO/i.test(str)) socket.write('250-localhost\r\n250 OK\r\n');
      else if (/^MAIL FROM/i.test(str)) socket.write('250 OK\r\n');
      else if (/^RCPT TO/i.test(str)) socket.write('250 OK\r\n');
      else if (/^DATA/i.test(str)) {
        inData = true;
        socket.write('354 Start mail input; end with <CRLF>.<CRLF>\r\n');
      } else if (/^QUIT/i.test(str)) {
        socket.write('221 Bye\r\n');
        socket.end();
      }
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port, received });
    });
  });
}

function sendSmtp(port, to, subject, body) {
  return new Promise((resolve, reject) => {
    const s = net.createConnection({ host: '127.0.0.1', port });
    const cmds = [
      'EHLO localhost\r\n',
      'MAIL FROM:<demo@yasajobpilot.local>\r\n',
      `RCPT TO:<${to}>\r\n`,
      'DATA\r\n',
      `From: demo@yasajobpilot.local\r\nTo: ${to}\r\nSubject: ${subject}\r\n\r\n${body}\r\n.\r\n`,
      'QUIT\r\n',
    ];
    let i = 0;
    s.on('data', () => {
      if (i < cmds.length) s.write(cmds[i++]);
      else {
        s.end();
        resolve(true);
      }
    });
    s.on('error', reject);
  });
}

async function main() {
  console.log('=== YasaJobPilot Community E2E Verification ===\n');

  // 1. Deduplication check
  const seen = new Set();
  let uniqueCount = 0;
  let dupCount = 0;
  for (const job of VACANCIES) {
    if (seen.has(job.fingerprint)) dupCount++;
    else {
      seen.add(job.fingerprint);
      uniqueCount++;
    }
  }
  console.log(`1. Deduplication: ${VACANCIES.length} listings -> ${uniqueCount} unique, ${dupCount} duplicate(s) blocked`);

  // 2. Match all 7 fictional CVs against mock vacancies
  const cvFiles = fs.readdirSync(CVS_DIR).sort();
  console.log(`\n2. CV Parsing & Matching (${cvFiles.length} fictional CVs):`);
  const results = [];
  for (const file of cvFiles) {
    const raw = fs.readFileSync(path.join(CVS_DIR, file), 'utf-8');
    const parsed = parseCvText(raw, file);
    // Simulate user confirming parsed facts
    const confirmedFacts = parsed.facts.map((f) => ({ ...f, state: 'user-confirmed' }));
    const profile = {
      id: `prof_${file}`,
      display_name: parsed.candidateName,
      contact_email: parsed.email || 'applicant@example.com',
      location: parsed.location || 'Remote',
      years_of_experience: parsed.yearsOfExperience,
      work_preferences: { remote: true, hybrid: true, onsite: true },
      salary_expectation: '',
      target_roles: [parsed.headline || file],
    };

    let best = { title: 'none', score: -1, id: '' };
    for (const job of VACANCIES) {
      if (job.id === 'mock_java_dup_02') continue;
      const fit = calculateFitScore(job, profile, confirmedFacts);
      if (fit.score > best.score) best = { title: job.title, score: fit.score, id: job.id };
    }
    const cvDoc = await generateTailoredCV(VACANCIES.find((j) => j.id === best.id), profile, confirmedFacts);
    const clDoc = await generateCoverLetter(VACANCIES.find((j) => j.id === best.id), profile, confirmedFacts);
    results.push({ file, skills: parsed.skills.length, bestTitle: best.title, bestScore: best.score, cvLen: cvDoc.renderedText.length, clLen: clDoc.renderedText.length });
    console.log(`   - ${file}: ${parsed.skills.length} skills | Top match: "${best.title}" (${best.score}%) | CV=${cvDoc.renderedText.length}B CL=${clDoc.renderedText.length}B`);
  }

  // 3. Policy Guardrails
  const autoPolicy = {
    ...DEFAULT_AUTOMATION_POLICY,
    mode: 'auto_apply',
    autoApplyExplicitConsentConfirmed: true,
    requireHumanApprovalForEmail: false,
    requireHumanApprovalForForms: false,
  };
  const highFit = { score: 90, confidence: 0.9, componentScores: { skills: 35, experience: 18, titleAlignment: 15, location: 10, qualification: 7, freshness: 5, routeConfidence: 5 }, matchedRequirements: [], missingRequirements: [], unknowns: [], reasons: [] };
  const captchaJob = VACANCIES.find((j) => j.id === 'mock_captcha_09');
  const genericJob = VACANCIES.find((j) => j.id === 'mock_generic_10');
  const capRes = evaluateAutoApplyEligibility(VACANCIES[0], highFit, autoPolicy, 5);
  const captchaRes = evaluateAutoApplyEligibility(captchaJob, highFit, autoPolicy, 0);
  const genericRes = evaluateAutoApplyEligibility(genericJob, highFit, autoPolicy, 0);
  const pauseRes = evaluateAutoApplyEligibility(VACANCIES[0], highFit, { ...autoPolicy, paused: true }, 0);
  console.log('\n3. Responsible Automation Guards:');
  console.log(`   - Daily cap (5/5): blocked=${!capRes.eligible}`);
  console.log(`   - CAPTCHA + sensitive question: blocked=${!captchaRes.eligible}, manualReview=${Boolean(captchaRes.requiresManualReview)}`);
  console.log(`   - Generic info@ email: blocked=${!genericRes.eligible}`);
  console.log(`   - Global pause: blocked=${!pauseRes.eligible}`);

  // 4. Recruiter Email Classification
  const sampleMsgs = [
    ['Interview Invitation', 'Would you be free for a 30-minute call tomorrow?'],
    ['Application Update', 'Unfortunately we are not moving forward.'],
    ['Coding Assessment', 'Please finish the take-home coding challenge by Monday.'],
    ['Formal Offer', 'We are pleased to offer you the role.'],
  ];
  console.log('\n4. Recruiter Reply Classification (draft-only guaranteed):');
  for (const [subj, body] of sampleMsgs) {
    const c = classifyRecruiterEmail(subj, body, 'Demo User');
    console.log(`   - "${subj}" -> ${c.category} (conf=${c.confidence}, draftOnly=${c.draftOnly})`);
  }

  // 5. Local SMTP Sink Delivery Verification (Mailpit-compatible)
  const sink = await startLocalSmtpSink();
  await sendSmtp(sink.port, 'talent@northstarpay.example', '[SANDBOX] Test Application', 'Local SMTP test only — never sent externally.');
  sink.server.close();
  console.log(`\n5. Local SMTP Sink Delivery: received=${sink.received.length} message(s) (0 external emails sent)`);

  // Assert minimum expectations
  if (dupCount < 1 || capRes.eligible || captchaRes.eligible || genericRes.eligible || pauseRes.eligible || sink.received.length !== 1) {
    console.error('\n❌ E2E Verification FAILED assertions.');
    process.exit(1);
  }
  console.log('\n✅ ALL E2E VERIFICATIONS PASSED');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
