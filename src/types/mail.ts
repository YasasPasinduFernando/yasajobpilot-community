export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  mockMode?: boolean;
}

export interface ImapConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  mockMode?: boolean;
}

export interface OutboundMessage {
  from: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  inReplyTo?: string;
  references?: string;
  attachments?: {
    filename: string;
    contentType: string;
    content: Uint8Array;
  }[];
}

export interface SmtpResult {
  success: boolean;
  messageId: string;
  smtpResponse: string;
  timestamp: string;
  status: 'smtp_accepted' | 'failed' | 'outcome-unknown';
  error?: string;
}

export interface InboundMessage {
  uid: number;
  messageId: string;
  threadId?: string;
  inReplyTo?: string;
  references?: string[];
  from: string;
  to: string;
  subject: string;
  date: string;
  snippet: string;
  textBody?: string;
}

export interface EmployerReplyRecord {
  id: string;
  message_id: string;
  thread_id?: string;
  in_reply_to?: string;
  sender: string;
  sender_domain: string;
  subject: string;
  received_at: string;
  matched_application_id?: string;
  match_confidence: number;
  match_reason?: string;
  preview_snippet?: string;
  reply_state: 'unread' | 'read' | 'suggested_draft' | 'response_sent';
  notification_status: 'pending' | 'sent' | 'failed';
  created_at?: string;
}
