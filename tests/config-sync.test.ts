import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

describe('Sanitized Cloudflare Template Config Verification', () => {
  it('verifies wrangler.toml.example and worker/wrangler.toml.example use placeholders and match DB name', () => {
    const rootContent = fs.readFileSync(path.join(process.cwd(), 'wrangler.toml.example'), 'utf-8');
    const workerContent = fs.readFileSync(path.join(process.cwd(), 'worker/wrangler.toml.example'), 'utf-8');

    expect(rootContent).toContain('database_name = "yasajobpilot-db"');
    expect(workerContent).toContain('database_name = "yasajobpilot-db"');
    expect(rootContent).toContain('YOUR_D1_DATABASE_ID');
    expect(workerContent).toContain('YOUR_D1_DATABASE_ID');
    expect(workerContent).toContain('YOUR_CLOUDFLARE_ACCOUNT_ID');
  });

  it('verifies root wrangler.toml.example does NOT declare cron triggers (Pages constraint)', () => {
    const rootContent = fs.readFileSync(path.join(process.cwd(), 'wrangler.toml.example'), 'utf-8');
    expect(rootContent).not.toContain('[triggers]');
    expect(rootContent).not.toContain('crons =');
  });

  it('verifies worker/wrangler.toml.example defaults to empty crons = [] for safe setup', () => {
    const workerContent = fs.readFileSync(path.join(process.cwd(), 'worker/wrangler.toml.example'), 'utf-8');
    expect(workerContent).toContain('[triggers]');
    expect(workerContent).toContain('crons = []');
  });
});
