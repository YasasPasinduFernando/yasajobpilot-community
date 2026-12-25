# Changelog

All notable changes to **YasaJobPilot Community Edition** are documented in this file.

## [0.9.0] - 2026-12-25

Initial sanitized open-source community release candidate (fresh Git history, zero personal data).

### Added
- **Local-first self-hosted backend (`server/index.mjs`)** powered by Node.js 22 built-in `node:sqlite`, serving the React SPA, local sandbox test portal (`/test-portal`), activity log, and Mailpit-compatible SMTP testing.
- **Docker Compose setup** (`Dockerfile`, `docker-compose.yml`) with Mailpit test inbox and optional `automation` profile for n8n.
- **One-step installer (`scripts/install.sh`)** generating a fresh random `AUTH_SECRET` locally.
- **Deterministic CV/resume parser (`src/lib/cv-parser.ts`)** marking all extracted facts `unverified` until explicitly confirmed by the candidate.
- **Server-side AI provider abstraction (`src/lib/ai-provider.ts`)** supporting `none` (default local templates), `openai_compatible` (Ollama/LM Studio/OpenRouter/OpenAI), `gemini`, and `anthropic`.
- **Recruiter email classifier (`src/lib/mail/classifier.ts`)** classifying replies (`interview_request`, `offer`, `assessment`, `follow_up`, `rejection`, `automated_ack`, `unrelated`) with draft-only suggested replies.
- **Responsible automation controls:** Global Pause, Emergency Stop, CAPTCHA detection pause, sensitive application question detection, daily caps, and LinkedIn automation block.
- **Demo profiles & E2E sandbox (`demo/`):** 7 fictional CVs, realistic mock vacancies (with duplicates, CAPTCHA, and generic email cases), and local test application portal.
- **GitHub Actions CI (`.github/workflows/ci.yml`)** running typecheck, tests, production build, and secret-free privacy guards.
- **Sanitized Cloudflare templates** (`wrangler.toml.example`, `worker/wrangler.toml.example`) with zero hardcoded IDs or active crons.
