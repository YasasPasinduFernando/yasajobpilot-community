import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

describe('Privacy Guard & Repository Security', () => {
  const rootDir = path.resolve(__dirname, '..');

  it('enforces that .gitignore ignores local-private, .dev.vars, credentials, and local data', () => {
    const gitignorePath = path.join(rootDir, '.gitignore');
    expect(fs.existsSync(gitignorePath)).toBe(true);

    const lines = fs.readFileSync(gitignorePath, 'utf-8').split('\n').map((l) => l.trim());
    for (const required of ['local-private/', '.dev.vars', 'credentials/', '.env', '*.pem', '*.key', 'data/', '*.sqlite']) {
      expect(lines).toContain(required);
    }
  });

  it('ensures docs/templates/career-profile-template.json contains only sanitized data', () => {
    const templatePath = path.join(rootDir, 'docs', 'templates', 'career-profile-template.json');
    expect(fs.existsSync(templatePath)).toBe(true);

    const templateContent = fs.readFileSync(templatePath, 'utf-8');
    const parsed = JSON.parse(templateContent);
    expect(Array.isArray(parsed.facts)).toBe(true);

    // Ensure no real personal phone numbers or personal paths leak into template
    expect(templateContent).not.toMatch(/\+94\s*7\d\s*\d{3}\s*\d{4}/);
    expect(templateContent).not.toMatch(/\/(home|media)\/yasas/i);
  });

  it('ensures no raw personal documents or archives exist in repository root or src', () => {
    const checkNoDocsIn = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const file of fs.readdirSync(dir)) {
        if (/\.(pdf|docx|zip|sqlite|db)$/i.test(file)) {
          throw new Error(`Forbidden document/database file in repo path: ${path.join(dir, file)}`);
        }
      }
    };

    checkNoDocsIn(rootDir);
    checkNoDocsIn(path.join(rootDir, 'src'));
    checkNoDocsIn(path.join(rootDir, 'docs'));
  });

  it('ensures no hardcoded Cloudflare account IDs or personal home paths exist in src/ or worker/', () => {
    const walk = (dir: string, out: string[] = []) => {
      if (!fs.existsSync(dir)) return out;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full, out);
        else out.push(full);
      }
      return out;
    };

    for (const file of [...walk(path.join(rootDir, 'src')), ...walk(path.join(rootDir, 'functions')), ...walk(path.join(rootDir, 'worker'))]) {
      if (file.endsWith('.example')) continue;
      const content = fs.readFileSync(file, 'utf-8');
      expect(content).not.toMatch(/\/(home|media)\/yasas/i);
      expect(content).not.toMatch(/account_id\s*=\s*"[a-f0-9]{32}"/i);
      expect(content).not.toMatch(/\+94\s*7\d\s*\d{3}\s*\d{4}/);
    }
  });
});
