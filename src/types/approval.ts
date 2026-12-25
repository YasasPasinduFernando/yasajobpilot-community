export type ActionType = 'send_email' | 'submit_form';
export type ApprovalState = 'pending' | 'approved' | 'rejected' | 'stale' | 'executed';

export interface ApprovalAttachment {
  id: string;
  approval_id: string;
  filename: string;
  mime_type: string;
  file_size: number;
  sha256_hash: string;
  file_bytes?: Uint8Array; // BLOB
  created_at?: string;
}

export interface ApprovalRecord {
  id: string;
  action_type: ActionType;
  target_id: string; // job_id or application_id
  target_url?: string;
  recipient: string;
  subject: string;
  body: string;
  attachment_hashes: string[]; // array of SHA256 hashes
  content_hash: string; // Master SHA256 of recipient + subject + body + attachment_hashes + target_id
  state: ApprovalState;
  approver?: string;
  created_at: string;
  decided_at?: string;
  executed_at?: string;
  reason?: string;
}

export interface OutgoingActionPayload {
  actionType: ActionType;
  targetId: string;
  targetUrl?: string;
  recipient: string;
  subject: string;
  body: string;
  attachments?: {
    filename: string;
    mimeType: string;
    bytes: Uint8Array;
  }[];
}
