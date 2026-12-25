-- YasaJobPilot Migration 0002: Nullable file_bytes for Zero-Binary D1 Privacy Policy
-- Enforces zero personal document upload to D1 by allowing file_bytes to be NULL

CREATE TABLE IF NOT EXISTS approval_attachments_new (
  id TEXT PRIMARY KEY,
  approval_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  sha256_hash TEXT NOT NULL,
  file_bytes BLOB, -- Nullable for zero-binary D1 privacy
  created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
  FOREIGN KEY (approval_id) REFERENCES approvals(id) ON DELETE CASCADE
);

INSERT INTO approval_attachments_new (id, approval_id, filename, mime_type, file_size, sha256_hash, file_bytes, created_at)
SELECT id, approval_id, filename, mime_type, file_size, sha256_hash, file_bytes, created_at FROM approval_attachments;

DROP TABLE approval_attachments;

ALTER TABLE approval_attachments_new RENAME TO approval_attachments;

CREATE INDEX IF NOT EXISTS idx_approval_attachments_appr_id ON approval_attachments(approval_id);
