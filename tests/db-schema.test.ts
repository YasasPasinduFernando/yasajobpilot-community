import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('D1 Initial Migration Schema Verification', () => {
  const migrationPath = path.join(process.cwd(), 'migrations', '0001_initial.sql');
  const sql = fs.readFileSync(migrationPath, 'utf-8');

  it('should contain all 22 required tables', () => {
    const requiredTables = [
      'user_profile',
      'profile_facts',
      'skills',
      'profile_skills',
      'job_sources',
      'job_runs',
      'jobs',
      'job_source_links',
      'job_scores',
      'shortlists',
      'applications',
      'application_status_history',
      'application_drafts',
      'application_documents',
      'approvals',
      'approval_attachments', // Specific attachment lifecycle table
      'external_actions',
      'mail_messages',
      'employer_replies',
      'daily_reports',
      'mail_sync_state',
      'health_check_runs',
      'integrations',
      'settings',
      'audit_events',
    ];

    for (const table of requiredTables) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
  });

  it('should include approval_attachments with BLOB file_bytes and sha256_hash', () => {
    expect(sql).toContain('file_bytes BLOB NOT NULL');
    expect(sql).toContain('sha256_hash TEXT NOT NULL');
    expect(sql).toContain('idx_approval_attachments_appr_id');
  });

  it('should include essential query indexes for free-tier performance', () => {
    expect(sql).toContain('idx_jobs_canonical_url');
    expect(sql).toContain('idx_jobs_fingerprint');
    expect(sql).toContain('idx_jobs_status');
    expect(sql).toContain('idx_applications_status');
    expect(sql).toContain('idx_job_scores_score');
  });
});
