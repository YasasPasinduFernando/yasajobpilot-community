export type ApplicationStatus =
  | 'new'
  | 'shortlisted'
  | 'drafting'
  | 'ready_for_review'
  | 'approved'
  | 'applied'
  | 'response_received'
  | 'interview'
  | 'assessment'
  | 'offer'
  | 'rejected'
  | 'withdrawn'
  | 'closed'
  | 'needs_review';

export interface Application {
  id: string;
  job_id: string;
  status: ApplicationStatus;
  application_route: string;
  recipient_provenance?: string;
  contact_email?: string;
  applied_at?: string;
  follow_up_at?: string;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface ApplicationStatusHistory {
  id: string;
  application_id: string;
  from_status: ApplicationStatus;
  to_status: ApplicationStatus;
  actor: string;
  reason?: string;
  created_at: string;
}
