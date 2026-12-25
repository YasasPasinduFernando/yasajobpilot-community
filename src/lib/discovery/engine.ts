import { D1Client } from '../db';
import { normalizeUrl, generateJobFingerprint } from '../normalization';
import { calculateFitScore } from '../scoring';
import { generateTailoredCV, generateCoverLetter, generateRecruiterEmail } from '../documents';
import { computeApprovalHash, computeSha256 } from '../approvals';
import { generateSimplePdf } from '../pdf';
import { evaluateAutoApplyEligibility } from '../policy';
import { DiscoveryRunResult, SourceAdapter } from './types';
import { ITProAdapter } from './adapters/itpro';
import { TopJobsAdapter } from './adapters/topjobs';
import { RssFeedAdapter } from './adapters/rss';
import { IkmanJobsAdapter } from './adapters/ikman';
import { Job, UserProfile, ProfileFact } from '../../types';
import { AutomationPolicySettings, DEFAULT_AUTOMATION_POLICY } from '../../types/automation';

export class JobDiscoveryEngine {
  private adapters: Map<string, SourceAdapter> = new Map();

  constructor() {
    this.registerAdapter(new ITProAdapter());
    this.registerAdapter(new TopJobsAdapter());
    this.registerAdapter(new IkmanJobsAdapter());
    this.registerAdapter(
      new RssFeedAdapter(
        'rss-weworkremotely',
        'We Work Remotely Backend RSS',
        'https://weworkremotely.com/categories/remote-back-end-programming-jobs.rss'
      )
    );
  }

  registerAdapter(adapter: SourceAdapter) {
    this.adapters.set(adapter.key, adapter);
  }

  getAdapter(key: string): SourceAdapter | undefined {
    return this.adapters.get(key);
  }

  getAllAdapters(): SourceAdapter[] {
    return Array.from(this.adapters.values());
  }

  async runDiscovery(
    db: D1Client,
    options: {
      sourceKeys?: string[];
      limitPerSource?: number;
      profile?: UserProfile;
      facts?: ProfileFact[];
      autoPrepareDocuments?: boolean;
      minScoreForDocs?: number;
    } = {}
  ): Promise<DiscoveryRunResult[]> {
    // 0. Load Automation Policy
    let policy: AutomationPolicySettings = DEFAULT_AUTOMATION_POLICY;
    const policyRow = await db.first<any>('SELECT value_json FROM settings WHERE key = "automation_policy"');
    if (policyRow) {
      try {
        policy = { ...DEFAULT_AUTOMATION_POLICY, ...JSON.parse(policyRow.value_json) };
      } catch {
        // Fallback to default
      }
    }

    const limitPerSource = options.limitPerSource || 15;
    const autoPrepare = options.autoPrepareDocuments ?? policy.autoPrepareDocuments ?? true;
    const minScore = options.minScoreForDocs || policy.minMatchScoreForDocuments || 60;
    const minShortlistScore = policy.minMatchScoreForShortlist || 50;

    // Load active profile and facts if not supplied
    let profile = options.profile;
    if (!profile) {
      const profileRow = await db.first<any>('SELECT * FROM user_profile LIMIT 1');
      if (profileRow) {
        profile = {
          ...profileRow,
          target_roles: typeof profileRow.target_roles === 'string' ? JSON.parse(profileRow.target_roles) : profileRow.target_roles || [],
          work_preferences: typeof profileRow.work_preferences === 'string' ? JSON.parse(profileRow.work_preferences) : profileRow.work_preferences || {},
        };
      }
    }
    const candidateProfile: UserProfile = profile || {
      id: 'usr_alex_001',
      display_name: 'Alex Perera',
      contact_email: 'alex.perera@example.com',
      phone: '+00 000 000 0000',
      target_roles: ['Senior Java Software Engineer', 'Backend Java Developer', 'Enterprise Digital Banking Engineer'],
      work_preferences: { remote: true, hybrid: true },
      profile_version: 1,
    };

    let facts = options.facts;
    if (!facts || facts.length === 0) {
      facts = await db.query<ProfileFact>('SELECT * FROM profile_facts WHERE state = "user-confirmed"', [], 100);
    }

    // Determine sources to run
    let activeSources = await db.query<any>('SELECT * FROM job_sources WHERE enabled = 1');
    if (activeSources.length === 0) {
      // Seed default sources into D1
      for (const adapter of this.getAllAdapters()) {
        const id = `src_${adapter.key.replace(/[^a-zA-Z0-9]/g, '_')}`;
        await db.execute(
          `INSERT INTO job_sources (id, key, label, base_url, source_type, enabled, access_policy_note)
           VALUES (?, ?, ?, ?, 'scraper', 1, 'Permitted public tech listings.')
           ON CONFLICT(key) DO NOTHING`,
          [id, adapter.key, adapter.label, adapter.baseUrl]
        );
      }
      activeSources = await db.query<any>('SELECT * FROM job_sources WHERE enabled = 1');
    }

    const results: DiscoveryRunResult[] = [];

    for (const sourceRow of activeSources) {
      if (options.sourceKeys && !options.sourceKeys.includes(sourceRow.key)) {
        continue;
      }

      const adapter = this.adapters.get(sourceRow.key);
      if (!adapter) continue;

      const runId = `run_${crypto.randomUUID()}`;
      await db.execute(
        `INSERT INTO job_runs (id, source_id, status, started_at)
         VALUES (?, ?, 'running', DATETIME('now'))`,
        [runId, sourceRow.id]
      );

      let itemsFound = 0;
      let itemsImported = 0;
      let itemsUpdated = 0;
      let duplicatesSkipped = 0;
      let errorSummary: string | undefined;

      try {
        const vacancies = await adapter.fetchVacancies(limitPerSource);
        itemsFound = vacancies.length;

        for (const v of vacancies) {
          const canonicalUrl = normalizeUrl(v.url);
          const fingerprint = await generateJobFingerprint({
            employer: v.employer,
            title: v.title,
            location: v.location,
            description: v.description,
          });

          // Check for existing vacancy
          const existingJob = await db.first<any>(
            'SELECT id, canonical_url, fingerprint, status FROM jobs WHERE canonical_url = ? OR fingerprint = ?',
            [canonicalUrl, fingerprint]
          );

          let currentJobId: string;
          let jobRecord: Job;

          if (existingJob) {
            currentJobId = existingJob.id;
            itemsUpdated++;
            duplicatesSkipped++;
            await db.execute(
              `UPDATE jobs SET updated_at = DATETIME('now') WHERE id = ?`,
              [currentJobId]
            );

            // Fetch current job record for re-scoring with newly confirmed facts
            const fetched = await db.first<any>('SELECT * FROM jobs WHERE id = ?', [currentJobId]);
            jobRecord = {
              ...fetched,
              skills: typeof fetched.skills === 'string' ? JSON.parse(fetched.skills) : fetched.skills || [],
            };
          } else {
            currentJobId = `job_${crypto.randomUUID()}`;
            itemsImported++;

            jobRecord = {
              id: currentJobId,
              title: v.title,
              employer: v.employer,
              location: v.location || 'Colombo, Sri Lanka',
              work_arrangement: v.workArrangement,
              employment_type: v.employmentType,
              description: v.description,
              skills: v.skills,
              application_route: v.applicationRoute,
              application_url: v.url,
              contact_email: v.contactEmail,
              canonical_url: canonicalUrl,
              fingerprint,
              status: 'new',
              date_posted: v.datePosted || new Date().toISOString(),
              created_at: new Date().toISOString(),
            };

            await db.execute(
              `INSERT INTO jobs (id, title, employer, location, work_arrangement, employment_type, description, skills, application_route, application_url, contact_email, canonical_url, fingerprint, status, date_posted, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, DATETIME('now'), DATETIME('now'))`,
              [
                jobRecord.id,
                jobRecord.title,
                jobRecord.employer,
                jobRecord.location,
                jobRecord.work_arrangement,
                jobRecord.employment_type,
                jobRecord.description,
                JSON.stringify(jobRecord.skills),
                jobRecord.application_route,
                jobRecord.application_url,
                jobRecord.contact_email || null,
                jobRecord.canonical_url,
                jobRecord.fingerprint,
                jobRecord.status,
                jobRecord.date_posted,
              ]
            );
          }

          // Stage 4 & 5: Compute and record Fit Score using verified career facts
          const fitScore = calculateFitScore(jobRecord, candidateProfile, facts);
          await db.execute(
            `INSERT INTO job_scores (id, job_id, profile_version, score, confidence, component_scores, matched_requirements, missing_requirements, unknowns, reasons, computed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, DATETIME('now'))
             ON CONFLICT(job_id) DO UPDATE SET score = excluded.score, confidence = excluded.confidence, component_scores = excluded.component_scores, matched_requirements = excluded.matched_requirements, missing_requirements = excluded.missing_requirements, reasons = excluded.reasons, computed_at = DATETIME('now')`,
            [
              `score_${crypto.randomUUID()}`,
              jobRecord.id,
              candidateProfile.profile_version || 1,
              fitScore.score,
              fitScore.confidence,
              JSON.stringify(fitScore.componentScores),
              JSON.stringify(fitScore.matchedRequirements),
              JSON.stringify(fitScore.missingRequirements),
              JSON.stringify(fitScore.unknowns),
              JSON.stringify(fitScore.reasons),
            ]
          );

          // Stage 7: Auto-Shortlist & Application Record
          if (fitScore.score >= minShortlistScore) {
            await db.execute(
              `INSERT INTO shortlists (id, job_id, notes, created_at)
               VALUES (?, ?, 'Auto-shortlisted by Discovery Engine', DATETIME('now'))
               ON CONFLICT(job_id) DO NOTHING`,
              [`sl_${crypto.randomUUID()}`, jobRecord.id]
            );

            const appId = `app_${jobRecord.id}`;
            const route = jobRecord.contact_email ? 'email' : 'official form';
            await db.execute(
              `INSERT INTO applications (id, job_id, status, application_route, contact_email, notes, created_at, updated_at)
               VALUES (?, ?, 'draft', ?, ?, 'Auto-discovered vacancy', DATETIME('now'), DATETIME('now'))
               ON CONFLICT(job_id) DO NOTHING`,
              [appId, jobRecord.id, route, jobRecord.contact_email || null]
            );
          }

          // Stage 6, 8, 9: Document Generation & Application Preparation
          if (autoPrepare && fitScore.score >= minScore) {
            const existingDraft = await db.first<any>(
              'SELECT id FROM application_drafts WHERE job_id = ? AND document_type = "cv" LIMIT 1',
              [jobRecord.id]
            );

            if (!existingDraft) {
              const cvDoc = await generateTailoredCV(jobRecord, candidateProfile, facts);
              const clDoc = await generateCoverLetter(jobRecord, candidateProfile, facts);

              const cvId = `draft_${crypto.randomUUID()}`;
              await db.execute(
                `INSERT INTO application_drafts (id, job_id, document_type, content_json, rendered_text, version_hash, state, created_at, updated_at)
                 VALUES (?, ?, 'cv', ?, ?, ?, 'draft', DATETIME('now'), DATETIME('now'))`,
                [cvId, jobRecord.id, JSON.stringify(cvDoc), cvDoc.renderedText, cvDoc.versionHash]
              );

              const clId = `draft_${crypto.randomUUID()}`;
              await db.execute(
                `INSERT INTO application_drafts (id, job_id, document_type, content_json, rendered_text, version_hash, state, created_at, updated_at)
                 VALUES (?, ?, 'cover_letter', ?, ?, ?, 'draft', DATETIME('now'), DATETIME('now'))`,
                [clId, jobRecord.id, JSON.stringify(clDoc), clDoc.renderedText, clDoc.versionHash]
              );

              // Evaluate application mode and auto-apply eligibility
              const dailyCountRow = await db.first<any>(
                'SELECT COUNT(*) as count FROM external_actions WHERE result_state = "success" AND created_at >= DATETIME("now", "-1 day")'
              );
              const dailySubmittedCount = dailyCountRow?.count || 0;
              const autoEligibility = evaluateAutoApplyEligibility(jobRecord, fitScore, policy, dailySubmittedCount);
              const approvalState = autoEligibility.eligible ? 'approved' : 'pending';
              const approvalReason = autoEligibility.eligible
                ? `Auto-approved by Mode C policy (fit score ${fitScore.score}%)`
                : (autoEligibility.ineligibilityReason || 'Mode B: Explicit approval required');
              const appStatus = autoEligibility.eligible ? 'pending_dispatch' : 'pending_approval';

              // Stage 8 & 9: Determine route & prepare submission / approval
              if (jobRecord.contact_email) {
                // Route: Email
                const emailDraft = generateRecruiterEmail(jobRecord, candidateProfile, facts);
                const emailDraftId = `draft_${crypto.randomUUID()}`;
                await db.execute(
                  `INSERT INTO application_drafts (id, job_id, document_type, content_json, rendered_text, version_hash, state, created_at, updated_at)
                   VALUES (?, ?, 'recruiter_email', ?, ?, 'v1', 'draft', DATETIME('now'), DATETIME('now'))`,
                  [emailDraftId, jobRecord.id, JSON.stringify(emailDraft), emailDraft.body]
                );

                const cvPdfBytes = generateSimplePdf(cvDoc.title, cvDoc.renderedText);
                const clPdfBytes = generateSimplePdf(clDoc.title, clDoc.renderedText);
                const cvSha256 = await computeSha256(cvPdfBytes);
                const clSha256 = await computeSha256(clPdfBytes);
                const attachmentHashes = [cvSha256, clSha256];

                const contentHash = await computeApprovalHash({
                  actionType: 'send_email',
                  targetId: jobRecord.id,
                  recipient: jobRecord.contact_email,
                  subject: emailDraft.subject,
                  body: emailDraft.body,
                  attachmentHashes,
                });

                const approvalId = `appr_${crypto.randomUUID()}`;
                await db.execute(
                  `INSERT INTO approvals (id, action_type, target_id, target_url, recipient, subject, body, attachment_hashes, content_hash, state, reason, created_at)
                   VALUES (?, 'send_email', ?, ?, ?, ?, ?, ?, ?, ?, ?, DATETIME('now'))
                   ON CONFLICT(id) DO NOTHING`,
                  [
                    approvalId,
                    jobRecord.id,
                    jobRecord.application_url || null,
                    jobRecord.contact_email,
                    emailDraft.subject,
                    emailDraft.body,
                    JSON.stringify(attachmentHashes),
                    contentHash,
                    approvalState,
                    approvalReason,
                  ]
                );

                // Privacy Guard: Store attachment metadata and SHA-256 hash only.
                // Document binaries remain strictly on local workstation/client and are NEVER persisted in D1.
                await db.execute(
                  `INSERT INTO approval_attachments (id, approval_id, filename, mime_type, file_size, sha256_hash, file_bytes, created_at)
                   VALUES (?, ?, 'Tailored_CV_Alex_Perera.pdf', 'application/pdf', ?, ?, NULL, DATETIME('now'))`,
                  [`att_${crypto.randomUUID()}`, approvalId, cvPdfBytes.length, cvSha256]
                );

                await db.execute(
                  `INSERT INTO approval_attachments (id, approval_id, filename, mime_type, file_size, sha256_hash, file_bytes, created_at)
                   VALUES (?, ?, 'Cover_Letter_Alex_Perera.pdf', 'application/pdf', ?, ?, NULL, DATETIME('now'))`,
                  [`att_${crypto.randomUUID()}`, approvalId, clPdfBytes.length, clSha256]
                );

                await db.execute(
                  `UPDATE applications SET status = ? WHERE job_id = ?`,
                  [appStatus, jobRecord.id]
                );
              } else if (jobRecord.application_url) {
                // Route: Online / Portal Form
                const cvPdfBytes = generateSimplePdf(cvDoc.title, cvDoc.renderedText);
                const clPdfBytes = generateSimplePdf(clDoc.title, clDoc.renderedText);
                const cvSha256 = await computeSha256(cvPdfBytes);
                const clSha256 = await computeSha256(clPdfBytes);
                const attachmentHashes = [cvSha256, clSha256];

                const formSubject = `Submit Form Application: ${jobRecord.title} at ${jobRecord.employer}`;
                const formBody = `Assistive form application prepared for ${jobRecord.title} at ${jobRecord.employer}.\nPortal: ${jobRecord.application_url}\nCandidate: ${candidateProfile.display_name} (${candidateProfile.contact_email})\nGenerated CV: Tailored_CV_Alex_Perera.pdf (${cvSha256.slice(0, 8)})\nCover Letter: Cover_Letter_Alex_Perera.pdf (${clSha256.slice(0, 8)})`;

                const contentHash = await computeApprovalHash({
                  actionType: 'submit_form',
                  targetId: jobRecord.id,
                  recipient: jobRecord.employer,
                  subject: formSubject,
                  body: formBody,
                  attachmentHashes,
                });

                const approvalId = `appr_${crypto.randomUUID()}`;
                await db.execute(
                  `INSERT INTO approvals (id, action_type, target_id, target_url, recipient, subject, body, attachment_hashes, content_hash, state, reason, created_at)
                   VALUES (?, 'submit_form', ?, ?, ?, ?, ?, ?, ?, ?, ?, DATETIME('now'))
                   ON CONFLICT(id) DO NOTHING`,
                  [
                    approvalId,
                    jobRecord.id,
                    jobRecord.application_url,
                    jobRecord.employer,
                    formSubject,
                    formBody,
                    JSON.stringify(attachmentHashes),
                    contentHash,
                    approvalState,
                    approvalReason,
                  ]
                );

                // Privacy Guard: Store attachment metadata and SHA-256 hash only. Zero binaries in D1.
                await db.execute(
                  `INSERT INTO approval_attachments (id, approval_id, filename, mime_type, file_size, sha256_hash, file_bytes, created_at)
                   VALUES (?, ?, 'Tailored_CV_Alex_Perera.pdf', 'application/pdf', ?, ?, NULL, DATETIME('now'))`,
                  [`att_${crypto.randomUUID()}`, approvalId, cvPdfBytes.length, cvSha256]
                );

                await db.execute(
                  `INSERT INTO approval_attachments (id, approval_id, filename, mime_type, file_size, sha256_hash, file_bytes, created_at)
                   VALUES (?, ?, 'Cover_Letter_Alex_Perera.pdf', 'application/pdf', ?, ?, NULL, DATETIME('now'))`,
                  [`att_${crypto.randomUUID()}`, approvalId, clPdfBytes.length, clSha256]
                );

                await db.execute(
                  `UPDATE applications SET status = ? WHERE job_id = ?`,
                  [appStatus, jobRecord.id]
                );

                // Record OpenClaw browser task in settings for assistive filling
                const tasksRow = await db.first<any>('SELECT value_json FROM settings WHERE key = "openclaw_tasks"');
                let tasks: any[] = [];
                if (tasksRow) {
                  try {
                    tasks = JSON.parse(tasksRow.value_json);
                  } catch {
                    // Fallback
                  }
                }
                const taskId = `task_${crypto.randomUUID()}`;
                tasks.unshift({
                  id: taskId,
                  jobId: jobRecord.id,
                  jobUrl: jobRecord.application_url,
                  taskType: 'assist_form_fill',
                  state: 'Awaiting Human Input',
                  candidateName: candidateProfile.display_name,
                  candidateEmail: candidateProfile.contact_email,
                  candidatePhone: candidateProfile.phone,
                  fieldsFilled: ['Full Name', 'Email Address', 'Contact Phone', 'CV Attachment'],
                  fieldsRequiringUserInput: ['Work Authorization Declaration', 'Custom Declarations'],
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                });

                await db.execute(
                  `INSERT INTO settings (key, value_json, updated_at)
                   VALUES ('openclaw_tasks', ?, DATETIME('now'))
                   ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = DATETIME('now')`,
                  [JSON.stringify(tasks.slice(0, 50))]
                );
              }
            }
          }

          // Link vacancy to source
          await db.execute(
            `INSERT INTO job_source_links (id, job_id, source_id, external_id, source_url, fetched_at)
             VALUES (?, ?, ?, ?, ?, DATETIME('now'))`,
            [`link_${crypto.randomUUID()}`, currentJobId, sourceRow.id, v.externalId || null, v.url]
          );
        }

        await db.execute(
          `UPDATE job_runs SET status = 'completed', items_found = ?, items_imported = ?, finished_at = DATETIME('now') WHERE id = ?`,
          [itemsFound, itemsImported, runId]
        );

        await db.execute(
          `UPDATE job_sources SET last_run_at = DATETIME('now'), last_success_at = DATETIME('now'), error_state = null WHERE id = ?`,
          [sourceRow.id]
        );
      } catch (err: any) {
        errorSummary = err.message || 'Source discovery failure';
        await db.execute(
          `UPDATE job_runs SET status = 'failed', error_summary = ?, finished_at = DATETIME('now') WHERE id = ?`,
          [errorSummary, runId]
        );
        await db.execute(
          `UPDATE job_sources SET last_run_at = DATETIME('now'), error_state = ? WHERE id = ?`,
          [errorSummary, sourceRow.id]
        );
      }

      results.push({
        sourceKey: sourceRow.key,
        itemsFound,
        itemsImported,
        itemsUpdated,
        duplicatesSkipped,
        error: errorSummary,
      });
    }

    await db.logAuditEvent('JOB_DISCOVERY_COMPLETED', 'jobs', 'discovery_engine', {
      totalSourcesRun: results.length,
      totalImported: results.reduce((acc, r) => acc + r.itemsImported, 0),
      totalUpdated: results.reduce((acc, r) => acc + r.itemsUpdated, 0),
    });

    return results;
  }
}
