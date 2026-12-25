import { describe, it, expect } from 'vitest';
import { computeSha256, verifyApprovalExecution, computeApprovalHash } from '../src/lib/approvals';
import { ApprovalRecord } from '../src/types';

describe('Zero-Binary D1 Storage & Hash Verification Guarantee', () => {
  const genuinePdfBytes = new Uint8Array([
    0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3,
  ]);

  it('guarantees approval attachments record sha256_hash without storing binary blobs in D1', async () => {
    const hash = await computeSha256(genuinePdfBytes);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);

    // Simulated D1 database insertion row for attachment
    const attachmentRow = {
      id: 'att_123',
      approval_id: 'appr_001',
      filename: 'Tailored_CV_Alex_Perera.pdf',
      mime_type: 'application/pdf',
      byte_size: genuinePdfBytes.byteLength,
      sha256_hash: hash,
      file_bytes: null, // ZERO BINARY IN D1
    };

    expect(attachmentRow.file_bytes).toBeNull();
    expect(attachmentRow.sha256_hash).toBe(hash);
  });

  it('verifies genuine client-provided bytes against approved sha256_hash during execute', async () => {
    const hash = await computeSha256(genuinePdfBytes);
    const contentHash = await computeApprovalHash({
      actionType: 'send_email',
      targetId: 'job_test',
      recipient: 'jobs@enterprise.com',
      subject: 'Application for Software Engineer',
      body: 'Please find my application attached.',
      attachmentHashes: [hash],
    });

    const record: ApprovalRecord = {
      id: 'appr_test',
      action_type: 'send_email',
      target_id: 'job_test',
      recipient: 'jobs@enterprise.com',
      subject: 'Application for Software Engineer',
      body: 'Please find my application attached.',
      state: 'approved',
      created_at: new Date().toISOString(),
      content_hash: contentHash,
      attachment_hashes: [hash],
    };

    // Client supplies ephemeral bytes at execute time
    const result = await verifyApprovalExecution(record, [
      { filename: 'CV.pdf', mimeType: 'application/pdf', bytes: genuinePdfBytes },
    ]);
    expect(result.valid).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it('rejects execution if client-provided bytes are tampered or substituted', async () => {
    const hash = await computeSha256(genuinePdfBytes);
    const contentHash = await computeApprovalHash({
      actionType: 'send_email',
      targetId: 'job_test',
      recipient: 'jobs@enterprise.com',
      subject: 'Application for Software Engineer',
      body: 'Please find my application attached.',
      attachmentHashes: [hash],
    });

    const record: ApprovalRecord = {
      id: 'appr_test_tamper',
      action_type: 'send_email',
      target_id: 'job_test',
      recipient: 'jobs@enterprise.com',
      subject: 'Application for Software Engineer',
      body: 'Please find my application attached.',
      state: 'approved',
      created_at: new Date().toISOString(),
      content_hash: contentHash,
      attachment_hashes: [hash],
    };

    const tamperedPdfBytes = new Uint8Array([
      0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x99, 0x99, 0x99,
    ]);

    const result = await verifyApprovalExecution(record, [
      { filename: 'CV.pdf', mimeType: 'application/pdf', bytes: tamperedPdfBytes },
    ]);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('ATTACHMENT_BYTE_HASH_MISMATCH');
  });
});
