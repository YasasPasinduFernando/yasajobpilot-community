export type OpenClawTaskState =
  | 'Queued'
  | 'Running'
  | 'Awaiting Human Input'
  | 'Ready to Submit'
  | 'Submitted'
  | 'Failed'
  | 'Outcome Unknown';

export interface OpenClawTask {
  id: string;
  jobId: string;
  jobUrl: string;
  taskType: 'verify_active' | 'extract_form' | 'assist_form_fill';
  state: OpenClawTaskState;
  candidateName: string;
  candidateEmail: string;
  candidatePhone?: string;
  cvHash?: string;
  coverLetterHash?: string;
  fieldsFilled?: string[];
  fieldsRequiringUserInput?: string[];
  submissionConfirmationNumber?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface N8nIntegrationStatus {
  configured: boolean;
  endpoint: string;
  status: 'online' | 'offline' | 'unconfigured';
  version?: string;
  latencyMs?: number;
  lastTestedAt?: string;
  errorMessage?: string;
  setupInstructions?: string;
}

export interface OpenClawIntegrationStatus {
  configured: boolean;
  endpoint: string;
  status: 'online' | 'offline' | 'unconfigured';
  browserType?: string;
  activeTasksCount: number;
  lastTestedAt?: string;
  errorMessage?: string;
  setupInstructions?: string;
}

export interface BridgeStatus {
  status: 'online' | 'offline';
  bridgeId: string;
  lastSeen?: string;
  device?: {
    platform: string;
    hostname: string;
    nodeVersion: string;
  };
  integrations: {
    n8n: N8nIntegrationStatus;
    openclaw: OpenClawIntegrationStatus;
  };
  errorMessage?: string;
}
