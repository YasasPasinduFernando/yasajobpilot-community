import { describe, it, expect } from 'vitest';

describe('Idempotency Guard & Double-Send Prevention', () => {
  // In-memory simulation of the external_actions table
  const executedKeys = new Set<string>();

  async function executeIdempotentAction(
    idempotencyKey: string,
    actionFn: () => Promise<{ status: string }>
  ): Promise<{ status: string; duplicate: boolean }> {
    if (executedKeys.has(idempotencyKey)) {
      return { status: 'already_executed', duplicate: true };
    }

    const res = await actionFn();
    executedKeys.add(idempotencyKey);
    return { ...res, duplicate: false };
  }

  it('executes fresh action successfully and records key', async () => {
    let sends = 0;
    const res = await executeIdempotentAction('send_job_101', async () => {
      sends++;
      return { status: 'smtp_accepted' };
    });

    expect(res.status).toBe('smtp_accepted');
    expect(res.duplicate).toBe(false);
    expect(sends).toBe(1);
  });

  it('rejects duplicate execution attempt with identical idempotency key', async () => {
    let sends = 0;
    const res = await executeIdempotentAction('send_job_101', async () => {
      sends++;
      return { status: 'smtp_accepted' };
    });

    expect(res.status).toBe('already_executed');
    expect(res.duplicate).toBe(true);
    expect(sends).toBe(0); // Zero additional dispatches!
  });
});
