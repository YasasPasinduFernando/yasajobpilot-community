# Contributing to YasaJobPilot Community Edition

Thank you for contributing to a privacy-first, responsible job search tool.

## Guidelines

1. **Privacy First:** Never commit personal CVs, real emails, phone numbers, recruiter correspondence, browser cookies, `.env` files, databases, or API keys.
2. **Responsible Automation:** All new automation features must respect:
   - Review-before-submit default (`approval_required`)
   - Global pause & emergency stop flags
   - Configurable daily limits and platform rate limits
   - Manual handoff for CAPTCHA challenges and sensitive questions
   - Draft-only recruiter replies by default
   - No fabricated candidate qualifications or experience
3. **Zero Unnecessary Dependencies:** Prefer standard Web/Node.js APIs (such as `node:sqlite`, `node:crypto`, and `fetch`) over heavy third-party packages.

## Local Workflow

```bash
npm ci
npm run typecheck
npm test
npm run build
```

## Pull Request Checklist

- [ ] `npm run typecheck`, `npm test`, and `npm run build` pass
- [ ] New logic includes concise Vitest tests
- [ ] No secrets or personal data included in the diff
- [ ] Documentation updated if behavior or configuration changed
