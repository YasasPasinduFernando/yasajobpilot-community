import { describe, it, expect } from 'vitest';
import {
  computeSha256,
  validatePdfMagicBytes,
  computeApprovalHash,
  verifyApprovalExecution,
  MAX_ATTACHMENT_SIZE_BYTES,
} from '../src/lib/approvals';
import { ApprovalRecord } from '../src/types';

describe('Attachment Lifecycle & Integrity Verification', () => {
  // Create a minimal valid mock PDF byte buffer with %PDF- header
  const createMockPdfBytes = (content: string): Uint8Array => {
    const encoder = new TextEncoder();
    const bodyBytes = encoder.encode(`%PDF-1.4\n1 0 obj << /Title (${content}) >> endobj\n%%EOF`);
    return bodyBytes;
  };

  it('validates PDF magic bytes correctly', () => {
    const validPdf = createMockPdfBytes('Valid Document');
    const invalidText = new TextEncoder().encode('Hello, this is just plain text!');
    expect(validatePdfMagicBytes(validPdf)).toBe(true);
    expect(validatePdfMagicBytes(invalidText)).toBe(false);
  });

  it('successfully verifies genuine approved PDF attachments', async () => {
    const cvBytes = createMockPdfBytes('Candidate CV Content');
    const clBytes = createMockPdfBytes('Candidate Cover Letter Content');

    const cvHash = await computeSha256(cvBytes);
    const clHash = await computeSha256(clBytes);

    const contentHash = await computeApprovalHash({
      actionType: 'send_email',
      targetId: 'job_42',
      recipient: 'jobs@company.com',
      subject: 'Application - Senior Java Engineer',
      body: 'Dear Team, please find my application attached.',
      attachmentHashes: [cvHash, clHash],
    });

    const approvalRecord: ApprovalRecord = {
      id: 'appr_1',
      action_type: 'send_email',
      target_id: 'job_42',
      recipient: 'jobs@company.com',
      subject: 'Application - Senior Java Engineer',
      body: 'Dear Team, please find my application attached.',
      attachment_hashes: [cvHash, clHash],
      content_hash: contentHash,
      state: 'approved',
      created_at: new Date().toISOString(),
    };

    const attachmentsToVerify = [
      { filename: 'CV.pdf', mimeType: 'application/pdf', bytes: cvBytes },
      { filename: 'CoverLetter.pdf', mimeType: 'application/pdf', bytes: clBytes },
    ];

    const result = await verifyApprovalExecution(approvalRecord, attachmentsToVerify);
    expect(result.valid).toBe(true);
  });

  it('detects byte-level tampering in PDF attachments and aborts', async () => {
    const cvBytes = createMockPdfBytes('Genuine Approved CV');
    const cvHash = await computeSha256(cvBytes);

    const contentHash = await computeApprovalHash({
      actionType: 'send_email',
      targetId: 'job_42',
      recipient: 'jobs@company.com',
      subject: 'Subject',
      body: 'Body',
      attachmentHashes: [cvHash],
    });

    const approvalRecord: ApprovalRecord = {
      id: 'appr_2',
      action_type: 'send_email',
      target_id: 'job_42',
      recipient: 'jobs@company.com',
      subject: 'Subject',
      body: 'Body',
      attachment_hashes: [cvHash],
      content_hash: contentHash,
      state: 'approved',
      created_at: new Date().toISOString(),
    };

    // Tamper with 1 byte of the PDF
    const tamperedBytes = new Uint8Array(cvBytes);
    tamperedBytes[tamperedBytes.length - 1] = 0x20; // Alter last byte

    const attachmentsToVerify = [
      { filename: 'CV.pdf', mimeType: 'application/pdf', bytes: tamperedBytes },
    ];

    const result = await verifyApprovalExecution(approvalRecord, attachmentsToVerify);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('ATTACHMENT_BYTE_HASH_MISMATCH');
  });

  it('fails if expected attachments are missing', async () => {
    const cvBytes = createMockPdfBytes('CV');
    const clBytes = createMockPdfBytes('Cover Letter');
    const cvHash = await computeSha256(cvBytes);
    const clHash = await computeSha256(clBytes);

    const contentHash = await computeApprovalHash({
      actionType: 'send_email',
      targetId: 'job_42',
      recipient: 'jobs@company.com',
      subject: 'Subject',
      body: 'Body',
      attachmentHashes: [cvHash, clHash],
    });

    const approvalRecord: ApprovalRecord = {
      id: 'appr_3',
      action_type: 'send_email',
      target_id: 'job_42',
      recipient: 'jobs@company.com',
      subject: 'Subject',
      body: 'Body',
      attachment_hashes: [cvHash, clHash],
      content_hash: contentHash,
      state: 'approved',
      created_at: new Date().toISOString(),
    };

    // Only provide CV, missing Cover Letter
    const attachmentsToVerify = [
      { filename: 'CV.pdf', mimeType: 'application/pdf', bytes: cvBytes },
    ];

    const result = await verifyApprovalExecution(approvalRecord, attachmentsToVerify);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('ATTACHMENT_COUNT_MISMATCH');
  });

  it('blocks repeated execution attempts when already executed', async () => {
    const cvBytes = createMockPdfBytes('CV');
    const cvHash = await computeSha256(cvBytes);

    const approvalRecord: ApprovalRecord = {
      id: 'appr_4',
      action_type: 'send_email',
      target_id: 'job_42',
      recipient: 'jobs@company.com',
      subject: 'Subject',
      body: 'Body',
      attachment_hashes: [cvHash],
      content_hash: 'some_hash',
      state: 'executed', // Already executed!
      created_at: new Date().toISOString(),
    };

    const attachmentsToVerify = [
      { filename: 'CV.pdf', mimeType: 'application/pdf', bytes: cvBytes },
    ];

    const result = await verifyApprovalExecution(approvalRecord, attachmentsToVerify);
    expect(result.valid).toBe(false);
    expect(result.error).toBe('APPROVAL_ALREADY_EXECUTED');
  });

  it('accepts attachment exactly at the 1.5MB D1 safe storage boundary', async () => {
    const boundaryBytes = new Uint8Array(MAX_ATTACHMENT_SIZE_BYTES);
    boundaryBytes[0] = 0x25; boundaryBytes[1] = 0x50; boundaryBytes[2] = 0x44; boundaryBytes[3] = 0x46; boundaryBytes[4] = 0x2d; // %PDF-
    const boundaryHash = await computeSha256(boundaryBytes);
    const masterContentHash = await computeApprovalHash({
      actionType: 'send_email',
      targetId: 'job_42',
      recipient: 'jobs@company.com',
      subject: 'Subject',
      body: 'Body',
      attachmentHashes: [boundaryHash],
    });

    const approvalRecord: ApprovalRecord = {
      id: 'appr_exact_boundary',
      action_type: 'send_email',
      target_id: 'job_42',
      recipient: 'jobs@company.com',
      subject: 'Subject',
      body: 'Body',
      attachment_hashes: [boundaryHash],
      content_hash: masterContentHash,
      state: 'approved',
      created_at: new Date().toISOString(),
    };

    const attachmentsToVerify = [
      { filename: 'Boundary.pdf', mimeType: 'application/pdf', bytes: boundaryBytes },
    ];

    const result = await verifyApprovalExecution(approvalRecord, attachmentsToVerify);
    expect(result.valid).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it('rejects attachment payload at 1.5MB + 1 byte boundary with ATTACHMENT_TOO_LARGE', async () => {
    const overBytes = new Uint8Array(MAX_ATTACHMENT_SIZE_BYTES + 1);
    overBytes[0] = 0x25; overBytes[1] = 0x50; overBytes[2] = 0x44; overBytes[3] = 0x46; overBytes[4] = 0x2d; // %PDF-
    const overHash = await computeSha256(overBytes);

    const approvalRecord: ApprovalRecord = {
      id: 'appr_over_1byte',
      action_type: 'send_email',
      target_id: 'job_42',
      recipient: 'jobs@company.com',
      subject: 'Subject',
      body: 'Body',
      attachment_hashes: [overHash],
      content_hash: 'hash',
      state: 'approved',
      created_at: new Date().toISOString(),
    };

    const attachmentsToVerify = [
      { filename: 'OverByOne.pdf', mimeType: 'application/pdf', bytes: overBytes },
    ];

    const result = await verifyApprovalExecution(approvalRecord, attachmentsToVerify);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('ATTACHMENT_TOO_LARGE');
    expect(result.error).toContain('1.5MB D1 safe storage limit');
  });

  it('rejects empty (0-byte) attachments with ATTACHMENT_EMPTY', async () => {
    const emptyBytes = new Uint8Array(0);

    const approvalRecord: ApprovalRecord = {
      id: 'appr_empty',
      action_type: 'send_email',
      target_id: 'job_42',
      recipient: 'jobs@company.com',
      subject: 'Subject',
      body: 'Body',
      attachment_hashes: ['e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
      content_hash: 'hash',
      state: 'approved',
      created_at: new Date().toISOString(),
    };

    const attachmentsToVerify = [
      { filename: 'Empty.pdf', mimeType: 'application/pdf', bytes: emptyBytes },
    ];

    const result = await verifyApprovalExecution(approvalRecord, attachmentsToVerify);
    expect(result.valid).toBe(false);
    expect(result.error).toBe('ATTACHMENT_EMPTY: Empty.pdf contains 0 bytes');
  });

  it('rejects oversized attachment payloads exceeding 1.5MB D1 storage limit (e.g. 1.99MB near D1 row ceiling)', async () => {
    const hugeBytes = new Uint8Array(1_990_000); // 1.99 MB
    hugeBytes[0] = 0x25; hugeBytes[1] = 0x50; hugeBytes[2] = 0x44; hugeBytes[3] = 0x46; hugeBytes[4] = 0x2d; // %PDF-
    const hugeHash = await computeSha256(hugeBytes);

    const approvalRecord: ApprovalRecord = {
      id: 'appr_5',
      action_type: 'send_email',
      target_id: 'job_42',
      recipient: 'jobs@company.com',
      subject: 'Subject',
      body: 'Body',
      attachment_hashes: [hugeHash],
      content_hash: 'hash',
      state: 'approved',
      created_at: new Date().toISOString(),
    };

    const attachmentsToVerify = [
      { filename: 'Huge.pdf', mimeType: 'application/pdf', bytes: hugeBytes },
    ];

    const result = await verifyApprovalExecution(approvalRecord, attachmentsToVerify);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('ATTACHMENT_TOO_LARGE');
  });
});
