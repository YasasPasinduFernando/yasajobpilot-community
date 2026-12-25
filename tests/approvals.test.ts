import { describe, it, expect } from 'vitest';
import { computeApprovalHash } from '../src/lib/approvals';

describe('Approval Queue Cryptographic Hashing', () => {
  it('computes identical hashes for identical payloads', async () => {
    const input1 = {
      actionType: 'send_email',
      targetId: 'job_123',
      recipient: 'careers@example.com',
      subject: 'Application for Senior Java Engineer',
      body: 'Dear Hiring Manager,\n\nPlease find my application attached.\n\nBest regards,\nAlex',
      attachmentHashes: ['hash_cv_123', 'hash_cl_456'],
    };

    const input2 = {
      actionType: 'send_email',
      targetId: 'job_123',
      recipient: 'CAREERS@EXAMPLE.COM ', // case & space normalization
      subject: 'Application for Senior Java Engineer',
      body: 'Dear Hiring Manager,\n\nPlease find my application attached.\n\nBest regards,\nAlex',
      attachmentHashes: ['hash_cl_456', 'hash_cv_123'], // order agnostic
    };

    const hash1 = await computeApprovalHash(input1);
    const hash2 = await computeApprovalHash(input2);
    expect(hash1).toBe(hash2);
  });

  it('changes hash when recipient or body is altered', async () => {
    const original = {
      actionType: 'send_email',
      targetId: 'job_123',
      recipient: 'careers@example.com',
      subject: 'Application for Senior Java Engineer',
      body: 'Original approved body text.',
      attachmentHashes: ['hash_cv_123'],
    };

    const alteredBody = { ...original, body: 'Tampered body text!' };
    const alteredRecipient = { ...original, recipient: 'evil-recruiter@example.com' };

    const origHash = await computeApprovalHash(original);
    const bodyHash = await computeApprovalHash(alteredBody);
    const recipientHash = await computeApprovalHash(alteredRecipient);

    expect(bodyHash).not.toBe(origHash);
    expect(recipientHash).not.toBe(origHash);
  });
});
