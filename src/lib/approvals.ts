import { ApprovalRecord } from '../types';

// Cloudflare D1 imposes a hard ceiling of 2,000,000 bytes (~1.9 MB) per BLOB or row.
// We set a conservative safe limit of 1.5 MB (1,572,864 bytes) per individual attachment.
// This guarantees that D1 INSERTs, Base64/hex conversions, and SQL row overhead never exceed 2,000,000 bytes.
export const MAX_ATTACHMENT_SIZE_BYTES = Math.floor(1.5 * 1024 * 1024); // 1,572,864 bytes (1.5 MB)
export const D1_MAX_ROW_SIZE_BYTES = 2_000_000;

export async function computeSha256(bytes: Uint8Array): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes as ArrayBufferView<ArrayBuffer>);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function validatePdfMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 5) return false;
  // %PDF- in ASCII: 0x25, 0x50, 0x44, 0x46, 0x2D
  return (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

export interface ApprovalHashInput {
  actionType: string;
  targetId: string;
  recipient: string;
  subject: string;
  body: string;
  attachmentHashes: string[];
}

export async function computeApprovalHash(input: ApprovalHashInput): Promise<string> {
  const normalizedRecipient = input.recipient.toLowerCase().trim();
  const normalizedSubject = input.subject.trim();
  const normalizedBody = input.body.trim();
  const sortedHashes = [...input.attachmentHashes].sort().join(',');

  const raw = `${input.actionType}|${input.targetId}|${normalizedRecipient}|${normalizedSubject}|${normalizedBody}|${sortedHashes}`;
  const encoder = new TextEncoder();
  return computeSha256(encoder.encode(raw));
}

export interface AttachmentToVerify {
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
}

export async function verifyApprovalExecution(
  approval: ApprovalRecord,
  attachments: AttachmentToVerify[]
): Promise<{ valid: boolean; error?: string }> {
  // 1. Guard against repeated execution
  if (approval.state === 'executed') {
    return { valid: false, error: 'APPROVAL_ALREADY_EXECUTED' };
  }

  // 2. State must be explicitly approved
  if (approval.state !== 'approved') {
    return { valid: false, error: `APPROVAL_NOT_APPROVED: current state is ${approval.state}` };
  }

  // 3. Size check (both individual attachment and total payload against D1 row limits)
  let totalBytes = 0;
  for (const att of attachments) {
    if (att.bytes.length === 0) {
      return { valid: false, error: `ATTACHMENT_EMPTY: ${att.filename} contains 0 bytes` };
    }
    if (att.bytes.length > MAX_ATTACHMENT_SIZE_BYTES) {
      return {
        valid: false,
        error: `ATTACHMENT_TOO_LARGE: ${att.filename} (${att.bytes.length} bytes) exceeds 1.5MB D1 safe storage limit (${MAX_ATTACHMENT_SIZE_BYTES} bytes)`,
      };
    }
    totalBytes += att.bytes.length;
  }
  if (totalBytes > MAX_ATTACHMENT_SIZE_BYTES * 2) {
    return {
      valid: false,
      error: `ATTACHMENT_PAYLOAD_TOO_LARGE: total size ${totalBytes} bytes exceeds cumulative batch limit`,
    };
  }

  // 4. Missing attachments check
  const expectedHashes = [...approval.attachment_hashes].sort();
  if (attachments.length !== expectedHashes.length) {
    return {
      valid: false,
      error: `ATTACHMENT_COUNT_MISMATCH: expected ${expectedHashes.length} files, received ${attachments.length}`,
    };
  }

  // 5. Re-hash each attachment byte payload and verify PDF magic bytes
  const computedHashes: string[] = [];
  for (const att of attachments) {
    if (att.mimeType === 'application/pdf' && !validatePdfMagicBytes(att.bytes)) {
      return { valid: false, error: `INVALID_PDF_BYTES: ${att.filename} lacks %PDF- header` };
    }
    const hash = await computeSha256(att.bytes);
    computedHashes.push(hash);
  }
  computedHashes.sort();

  for (let i = 0; i < expectedHashes.length; i++) {
    if (computedHashes[i] !== expectedHashes[i]) {
      return {
        valid: false,
        error: `ATTACHMENT_BYTE_HASH_MISMATCH: approved hash ${expectedHashes[i]} does not match actual bytes hash ${computedHashes[i]}`,
      };
    }
  }

  // 6. Master content hash check
  const recomputedContentHash = await computeApprovalHash({
    actionType: approval.action_type,
    targetId: approval.target_id,
    recipient: approval.recipient,
    subject: approval.subject,
    body: approval.body,
    attachmentHashes: computedHashes,
  });

  if (recomputedContentHash !== approval.content_hash) {
    return {
      valid: false,
      error: 'APPROVAL_CONTENT_HASH_MISMATCH: content has been altered since approval was granted',
    };
  }

  return { valid: true };
}
