# Portfolio Case Study Preview — YasaJobPilot Community Edition

> **Status:** Draft preview prepared for `portfolio.yasaboy.com/projects/yasajobpilot/` (existing portfolio untouched; nothing deployed or published yet).

- **Title:** YasaJobPilot — Privacy-First Job Search & Application Workflow
- **Category:** AI Automation & Open-Source Engineering
- **Version:** `v0.9.0` (Community Edition — private pre-release pending final review)
- **License:** MIT
- **Repository:** `https://github.com/YasasPasinduFernando/yasajobpilot-community` *(PRIVATE until final review)*

## Motivation

Job searching involves repetitive work: checking multiple boards, filtering duplicate listings, tailoring resumes, tracking application status, and keeping recruiter follow-ups organized. YasaJobPilot started as a personal experimental tool to reduce that administrative load while keeping **truthfulness, human approval, and privacy** intact.

## Architecture & Engineering Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS (zero secrets bundled in browser JS)
- **Local-First Backend:** Zero-dependency Node.js 22 server using built-in `node:sqlite`, serving the SPA, API endpoints, activity log, and local test portal
- **Optional Cloud Edge:** Sanitized Cloudflare Pages Functions, D1 schema migrations, and Cron Worker templates (`wrangler.toml.example`)
- **AI Provider Abstraction:** Server-side pluggable adapter defaulting to deterministic local templates (`none`), with optional support for `openai_compatible` (Ollama/LM Studio/OpenRouter/OpenAI), Gemini, and Anthropic
- **Email & Testing:** Mailpit-compatible local SMTP sandbox, Gmail App Password/OAuth setup guides, and draft-only recruiter email classifier

## Privacy, Security & Responsible Automation

- Fresh Git history separated from the original private personal repository (never made public)
- Extracted CV facts always default to `unverified`; document generators only use `user-confirmed` claims
- Default `approval_required` mode with SHA-256 content-bound approval verification and idempotency keys
- Global Pause, Emergency Stop, daily submission cap (`5/day`), CAPTCHA handoff, sensitive-question pause, and permanent LinkedIn automation block
- Zero binary PDF storage in optional Cloudflare D1 (`file_bytes = NULL`)
- Audited with Gitleaks (`no leaks found`) and TruffleHog (`0 verified / 0 unverified secrets`)

## Verified Results (Local Sandbox)

- **Automated Tests:** 22 Vitest suites, 91 tests passing
- **E2E Verification:** 7 fictional CVs (Software Engineer, Fresh Graduate, Java Backend Developer, Data Analyst, QA Engineer, Project Manager, Non-technical Applicant) matched against 10 mock vacancies (1 duplicate blocked, top match scores 85%–94%)
- **Showcase Assets:** 8 × `1920×1080` Yasaboy-branded LinkedIn visuals, raw sanitized screenshots, optimized WebP assets, and contact sheet exported to `~/Desktop/YasaJobPilot-Showcase.zip`

## Lessons Learned

1. **Separate personal operations from open-source releases:** Rebuilding from a clean directory with a fresh Git history is far safer than attempting to scrub historical commits.
2. **Default to local-first and safe failure modes:** Using `node:sqlite` + Mailpit lets anyone evaluate the full workflow with zero cloud accounts or risk of accidental external emails.
3. **Human-in-the-loop beats blind automation:** Enforcing confirmation on unverified CV claims, sensitive questions, and recruiter replies keeps output accurate and respectful of employers.
