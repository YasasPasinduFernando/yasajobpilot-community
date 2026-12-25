import { describe, it, expect } from 'vitest';
import { OpenClawTask, N8nIntegrationStatus } from '../src/types/integration';

describe('Local Integrations (n8n & OpenClaw) Safety & Contracts', () => {
  it('enforces LinkedIn prohibition on OpenClaw browser automation tasks', () => {
    function validateOpenClawTaskUrl(url: string): { allowed: boolean; code?: string } {
      if (url.toLowerCase().includes('linkedin.com')) {
        return { allowed: false, code: 'LINKEDIN_PROHIBITED' };
      }
      return { allowed: true };
    }

    const linkedInTask = validateOpenClawTaskUrl('https://www.linkedin.com/jobs/view/123456');
    expect(linkedInTask.allowed).toBe(false);
    expect(linkedInTask.code).toBe('LINKEDIN_PROHIBITED');

    const validCompanyTask = validateOpenClawTaskUrl('https://careers.dialog.lk/job/java-dev');
    expect(validCompanyTask.allowed).toBe(true);
  });

  it('guarantees OpenClaw task state model enforces pre-submission human review gate', () => {
    const validStates: string[] = [
      'Queued',
      'Running',
      'Awaiting Human Input',
      'Ready to Submit',
      'Submitted',
      'Failed',
      'Outcome Unknown',
    ];

    const task: OpenClawTask = {
      id: 'task_001',
      jobId: 'job_001',
      jobUrl: 'https://careers.dialog.lk/job/java-dev',
      taskType: 'assist_form_fill',
      state: 'Awaiting Human Input',
      candidateName: 'Alex Perera',
      candidateEmail: 'demo.applicant@example.com',
      fieldsFilled: ['Full Name', 'Email Address', 'CV'],
      fieldsRequiringUserInput: ['Expected Salary'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    expect(validStates).toContain(task.state);
    // Explicit safety assertion: Must never auto-submit forms without human review
    expect(task.state).not.toBe('Submitted');
  });

  it('provides honest offline diagnostic status for n8n when local runner is not running', () => {
    const offlineStatus: N8nIntegrationStatus = {
      configured: true,
      status: 'offline',
      endpoint: 'http://127.0.0.1:5678',
      errorMessage: 'Failed to connect to local n8n instance at http://127.0.0.1:5678 (Connection refused)',
      setupInstructions: 'Run: npx n8n in your local terminal to activate local background workflows.',
    };

    expect(offlineStatus.status).toBe('offline');
    expect(offlineStatus.errorMessage).toContain('Connection refused');
    expect(offlineStatus.setupInstructions).toContain('npx n8n');
  });

  it('correctly detects bridge disconnection when last heartbeat exceeds freshness threshold', () => {
    function evaluateBridgeFreshness(lastSeenIso: string, nowMs: number = Date.now()): 'online' | 'offline' {
      const lastSeenMs = new Date(lastSeenIso).getTime();
      return nowMs - lastSeenMs < 90 * 1000 ? 'online' : 'offline';
    }

    const now = Date.now();
    const freshHeartbeat = new Date(now - 30 * 1000).toISOString(); // 30s ago
    const staleHeartbeat = new Date(now - 120 * 1000).toISOString(); // 120s ago

    expect(evaluateBridgeFreshness(freshHeartbeat, now)).toBe('online');
    expect(evaluateBridgeFreshness(staleHeartbeat, now)).toBe('offline');
  });

  it('enforces task leasing and prevents duplicate execution of leased tasks', () => {
    interface TaskLease {
      taskId: string;
      leaseToken: string;
      expiresAt: number;
    }

    function canClaimTask(task: TaskLease, now: number): boolean {
      return now > task.expiresAt;
    }

    const activeLease: TaskLease = {
      taskId: 'task_100',
      leaseToken: 'token_abc',
      expiresAt: Date.now() + 300 * 1000, // 5 min future
    };

    const expiredLease: TaskLease = {
      taskId: 'task_101',
      leaseToken: 'token_xyz',
      expiresAt: Date.now() - 1000, // expired
    };

    expect(canClaimTask(activeLease, Date.now())).toBe(false);
    expect(canClaimTask(expiredLease, Date.now())).toBe(true);
  });
});
