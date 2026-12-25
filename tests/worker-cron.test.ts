import { describe, it, expect } from 'vitest';
import { handleScheduledEvent, Env } from '../worker/index';

describe('Cloudflare Worker Cron Handler Routing', () => {
  // Mock D1 database
  const mockDb = {
    prepare: (_sql: string) => ({
      bind: (..._args: any[]) => ({
        first: async () => ({ count: 0 }),
        all: async () => ({ results: [] }),
        run: async () => ({ results: [], success: true }),
      }),
      first: async () => ({ count: 0 }),
      all: async () => ({ results: [] }),
      run: async () => ({ results: [], success: true }),
    }),
    batch: async () => [],
    exec: async () => ({ count: 0, duration: 0 }),
  };

  const mockEnv: any = {
    DB: mockDb,
    GMAIL_ADDRESS: 'candidate@gmail.com',
    GMAIL_APP_PASSWORD: 'mock-password',
    REPORT_TO_EMAIL: 'report@example.com',
    MOCK_MODE: true,
  };

  it('routes "30 1 * * *" to the daily report task', async () => {
    const result = await handleScheduledEvent('30 1 * * *', mockEnv);
    expect(result.task).toBe('daily_report');
    expect(result.success).toBe(true);
  });

  it('routes "0 */6 * * *" to the automated job discovery task', async () => {
    const result = await handleScheduledEvent('0 */6 * * *', mockEnv);
    expect(result.task).toBe('job_discovery');
    expect(result.success).toBe(true);
  });

  it('routes "*/15 * * * *" to the inbox sync task', async () => {
    const result = await handleScheduledEvent('*/15 * * * *', mockEnv);
    expect(result.task).toBe('inbox_sync');
    expect(result.success).toBe(true);
  });

  it('handles database errors gracefully without unhandled crashes', async () => {
    const failingDb = {
      prepare: (_sql: string) => {
        throw new Error('D1 Quota Exceeded');
      },
      batch: async () => [],
      exec: async () => ({ count: 0, duration: 0 }),
    };

    const failingEnv: Env = {
      DB: failingDb,
    };

    const result = await handleScheduledEvent('30 1 * * *', failingEnv);
    expect(result.task).toBe('daily_report');
    expect(result.success).toBe(false);
    expect(result.details).toContain('D1 Quota Exceeded');
  });
});
