-- YasaJobPilot Migration 0001: Initial Complete Schema
-- Single-user personal job discovery, evaluation, and application manager

-- 1. User Profile & Evidence Base
CREATE TABLE IF NOT EXISTS user_profile (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  phone TEXT,
  location TEXT,
  portfolio_url TEXT,
  linkedin_url TEXT,
  github_url TEXT,
  target_roles TEXT, -- JSON array of target role strings
  work_preferences TEXT, -- JSON object: remote, hybrid, onsite, etc.
  profile_version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  updated_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

CREATE TABLE IF NOT EXISTS profile_facts (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL, -- 'skill', 'experience', 'project', 'education', 'certification', 'award'
  claim_text TEXT NOT NULL,
  evidence_url TEXT,
  evidence_snippet TEXT,
  state TEXT NOT NULL DEFAULT 'unverified', -- 'unverified', 'user-confirmed', 'rejected'
  confidence REAL NOT NULL DEFAULT 1.0,
  user_notes TEXT,
  last_reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  updated_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

CREATE INDEX IF NOT EXISTS idx_profile_facts_state ON profile_facts(state);
CREATE INDEX IF NOT EXISTS idx_profile_facts_category ON profile_facts(category);

CREATE TABLE IF NOT EXISTS skills (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  category TEXT,
  aliases TEXT -- JSON array of synonyms / alternative spellings
);

CREATE TABLE IF NOT EXISTS profile_skills (
  id TEXT PRIMARY KEY,
  skill_id TEXT,
  skill_name TEXT NOT NULL,
  proficiency TEXT, -- 'beginner', 'intermediate', 'advanced', 'expert'
  state TEXT NOT NULL DEFAULT 'user-confirmed',
  created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE SET NULL
);

-- 2. Job Sources & Ingestion Tracking
CREATE TABLE IF NOT EXISTS job_sources (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  base_url TEXT,
  source_type TEXT NOT NULL, -- 'manual', 'rss', 'public-page', 'authorized-api', 'email-import'
  enabled INTEGER NOT NULL DEFAULT 1,
  access_policy_note TEXT,
  rate_limit_config TEXT, -- JSON: requests_per_minute, cooldown_seconds
  last_run_at TEXT,
  last_success_at TEXT,
  error_state TEXT,
  created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  updated_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

CREATE TABLE IF NOT EXISTS job_runs (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  status TEXT NOT NULL, -- 'running', 'completed', 'failed', 'partial'
  items_found INTEGER NOT NULL DEFAULT 0,
  items_imported INTEGER NOT NULL DEFAULT 0,
  cursor TEXT,
  error_summary TEXT,
  started_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  finished_at TEXT,
  FOREIGN KEY (source_id) REFERENCES job_sources(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_job_runs_source_status ON job_runs(source_id, status);

-- 3. Vacancies & Deduplication
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  employer TEXT NOT NULL,
  location TEXT,
  work_arrangement TEXT, -- 'remote', 'hybrid', 'onsite', 'unknown'
  employment_type TEXT, -- 'full-time', 'part-time', 'contract', 'internship', 'unknown'
  description TEXT,
  required_qualifications TEXT, -- JSON array
  preferred_qualifications TEXT, -- JSON array
  skills TEXT, -- JSON array
  seniority TEXT, -- 'junior', 'mid', 'senior', 'lead', 'unknown'
  date_posted TEXT,
  deadline TEXT,
  salary TEXT,
  application_route TEXT NOT NULL DEFAULT 'unknown', -- 'email', 'official form', 'external ATS', 'manual/LinkedIn', 'unknown', 'closed'
  application_url TEXT,
  contact_email TEXT,
  canonical_url TEXT NOT NULL UNIQUE,
  fingerprint TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new', -- 'new', 'shortlisted', 'ignored', 'applied', 'closed'
  created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  updated_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

CREATE INDEX IF NOT EXISTS idx_jobs_canonical_url ON jobs(canonical_url);
CREATE INDEX IF NOT EXISTS idx_jobs_fingerprint ON jobs(fingerprint);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_created_at ON jobs(created_at);

CREATE TABLE IF NOT EXISTS job_source_links (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  external_id TEXT,
  source_url TEXT NOT NULL,
  fetched_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
  FOREIGN KEY (source_id) REFERENCES job_sources(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_job_source_links_job_id ON job_source_links(job_id);

-- 4. Fit Scoring & Shortlist
CREATE TABLE IF NOT EXISTS job_scores (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL UNIQUE,
  profile_version INTEGER NOT NULL,
  score INTEGER NOT NULL, -- 0 to 100
  confidence REAL NOT NULL DEFAULT 1.0,
  component_scores TEXT NOT NULL, -- JSON object
  matched_requirements TEXT, -- JSON array
  missing_requirements TEXT, -- JSON array
  unknowns TEXT, -- JSON array
  reasons TEXT, -- JSON array
  computed_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_job_scores_score ON job_scores(score);

CREATE TABLE IF NOT EXISTS shortlists (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL UNIQUE,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

-- 5. Applications Pipeline & Lifecycle Tracker
CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'new',
  application_route TEXT NOT NULL,
  recipient_provenance TEXT,
  contact_email TEXT,
  applied_at TEXT,
  follow_up_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  updated_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
CREATE INDEX IF NOT EXISTS idx_applications_follow_up_at ON applications(follow_up_at);

CREATE TABLE IF NOT EXISTS application_status_history (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'user',
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_app_status_history_app_id ON application_status_history(application_id);

-- 6. Document Drafts & Stored Attachment Lifecycle
CREATE TABLE IF NOT EXISTS application_drafts (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  document_type TEXT NOT NULL, -- 'cv', 'cover_letter', 'recruiter_email'
  content_json TEXT NOT NULL,
  rendered_text TEXT NOT NULL,
  version_hash TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'draft', -- 'draft', 'approved', 'stale'
  created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  updated_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS application_documents (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  document_type TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  sha256_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
);

-- 7. Approval Queue, Attachment Integrity & Action Log
CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  action_type TEXT NOT NULL, -- 'send_email', 'submit_form'
  target_id TEXT NOT NULL, -- job_id or application_id
  target_url TEXT,
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  attachment_hashes TEXT, -- JSON array of SHA-256 hashes
  content_hash TEXT NOT NULL, -- SHA-256 of recipient + subject + body + attachment_hashes + target_id
  state TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'approved', 'rejected', 'stale', 'executed'
  approver TEXT,
  created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  decided_at TEXT,
  executed_at TEXT,
  reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_approvals_state ON approvals(state);
CREATE INDEX IF NOT EXISTS idx_approvals_target_id ON approvals(target_id);

CREATE TABLE IF NOT EXISTS approval_attachments (
  id TEXT PRIMARY KEY,
  approval_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  sha256_hash TEXT NOT NULL,
  file_bytes BLOB NOT NULL, -- Exact verified PDF binary data
  created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  FOREIGN KEY (approval_id) REFERENCES approvals(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_approval_attachments_appr_id ON approval_attachments(approval_id);

CREATE TABLE IF NOT EXISTS external_actions (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  action_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  result_state TEXT NOT NULL, -- 'success', 'failed', 'outcome-unknown'
  provider_message_id TEXT,
  sanitized_result TEXT,
  created_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

CREATE INDEX IF NOT EXISTS idx_external_actions_idemp ON external_actions(idempotency_key);

-- 8. Email Applications & Employer Reply Monitoring
CREATE TABLE IF NOT EXISTS mail_messages (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  message_id TEXT NOT NULL UNIQUE,
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  state TEXT NOT NULL, -- 'draft', 'approved', 'attempted', 'smtp_accepted', 'failed', 'outcome-unknown'
  smtp_accepted_at TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS employer_replies (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL UNIQUE,
  thread_id TEXT,
  in_reply_to TEXT,
  sender TEXT NOT NULL,
  sender_domain TEXT NOT NULL,
  subject TEXT NOT NULL,
  received_at TEXT NOT NULL,
  matched_application_id TEXT,
  match_confidence REAL NOT NULL DEFAULT 0.0,
  match_reason TEXT,
  preview_snippet TEXT,
  reply_state TEXT NOT NULL DEFAULT 'unread', -- 'unread', 'read', 'suggested_draft', 'response_sent'
  notification_status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'sent', 'failed'
  created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  FOREIGN KEY (matched_application_id) REFERENCES applications(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_employer_replies_matched_app ON employer_replies(matched_application_id);
CREATE INDEX IF NOT EXISTS idx_employer_replies_state ON employer_replies(reply_state);

CREATE TABLE IF NOT EXISTS daily_reports (
  id TEXT PRIMARY KEY,
  report_date_colombo TEXT NOT NULL UNIQUE,
  utc_generated_at TEXT NOT NULL,
  metrics_json TEXT NOT NULL,
  health_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed', -- 'completed', 'sent', 'failed'
  notification_message_id TEXT,
  created_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

CREATE TABLE IF NOT EXISTS mail_sync_state (
  id TEXT PRIMARY KEY,
  last_sync_at TEXT,
  last_uid INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'idle',
  error_message TEXT,
  updated_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

CREATE TABLE IF NOT EXISTS health_check_runs (
  id TEXT PRIMARY KEY,
  check_target TEXT NOT NULL,
  status TEXT NOT NULL, -- 'healthy', 'degraded', 'failed'
  latency_ms INTEGER NOT NULL DEFAULT 0,
  details_json TEXT,
  created_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

-- 9. Integrations, Settings & Audit Log
CREATE TABLE IF NOT EXISTS integrations (
  id TEXT PRIMARY KEY,
  integration_type TEXT NOT NULL UNIQUE, -- 'gmail', 'n8n', 'openclaw', 'ai_provider'
  enabled INTEGER NOT NULL DEFAULT 0,
  scopes TEXT,
  config_metadata TEXT, -- JSON, NEVER secret values
  last_validated_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  action_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  actor TEXT NOT NULL DEFAULT 'user',
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT (DATETIME('now'))
);

CREATE INDEX IF NOT EXISTS idx_audit_events_created_at ON audit_events(created_at);
