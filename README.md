# YasaJobPilot — Community Edition

> Privacy-first, review-before-submit job discovery, explainable CV matching, and application tracking workflow built for genuine job seekers.

[![CI](https://github.com/YasasPasinduFernando/yasajobpilot-community/actions/workflows/ci.yml/badge.svg)](https://github.com/YasasPasinduFernando/yasajobpilot-community/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-0.9.0-sky.svg)](CHANGELOG.md)

YasaJobPilot started as a personal experimental tool to reduce repetitive job-search admin without turning job applications into spam. This **Community Edition** is a clean, sanitized open-source release with a fresh Git history, zero personal data, local-first storage, and safe human-in-the-loop defaults.

---

## Core Principles

- **Review Before Submit (Default):** Every prepared email or portal application waits in the Approval Queue (`approval_required` mode) until you explicitly approve it.
- **No Fabricated Claims:** Extracted CV facts always start as `unverified`. Document generators only use `user-confirmed` facts.
- **Global Pause & Emergency Stop:** Halt all discovery and automation instantly from the Automation Center.
- **CAPTCHA & Sensitive Questions:** Pauses automatically for manual completion on CAPTCHAs, visa/work authorization, salary, demographic, or legal declarations.
- **Draft-Only Recruiter Replies:** Inbound replies are classified (`interview_request`, `offer`, `assessment`, `follow_up`, `rejection`, `automated_ack`) with suggested replies kept strictly as drafts.
- **Duplicate Prevention & Daily Caps:** Canonical URL normalization, employer/title fingerprinting, idempotency keys, and configurable daily limits (default `5/day`).
- **Local-First & Zero Frontend Secrets:** API keys, SMTP passwords, OAuth tokens, and SQLite data stay strictly server-side / on your own machine.

---

## Architecture

See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the full diagram and module breakdown.

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS
- **Self-Hosted Backend (`server/index.mjs`):** Node.js 22 built-in `node:sqlite`, zero extra runtime dependencies
- **Optional Edge Backend:** Cloudflare Pages Functions + D1 + Worker Cron templates (`wrangler.toml.example`)
- **Optional AI Providers (`src/lib/ai-provider.ts`):** `none` (default local templates), `openai_compatible` (Ollama / LM Studio / OpenRouter / OpenAI), `gemini`, `anthropic`
- **Optional Local Automation:** Loopback-only OpenClaw Chrome CDP (`127.0.0.1:9222`) & Docker n8n (`127.0.0.1:5678`)

---

## Quick Start

### Local Installer (Node.js 22+)

```bash
git clone https://github.com/YasasPasinduFernando/yasajobpilot-community.git
cd yasajobpilot-community
bash scripts/install.sh
npm run start:local
```

- Dashboard: `http://127.0.0.1:4173`
- Local Test Application Portal: `http://127.0.0.1:4173/test-portal`

### Docker Compose (Includes Mailpit Test Inbox)

```bash
cp .env.example .env
docker compose up --build
```

- Dashboard: `http://127.0.0.1:4173`
- Mailpit Web UI: `http://127.0.0.1:8025`

---

## Verification & Testing

```bash
npm run typecheck       # TypeScript strict check
npm test                # 22 Vitest suites (91 tests)
npm run build           # Production Vite build
npm run test:e2e:local  # 7 fictional CVs + mock vacancies + local SMTP sink
```

All demo profiles in `demo/cvs/` and vacancies in `demo/mock-vacancies.json` are **100% fictional**. No real employers are contacted during testing.

## Email Setup (Google SMTP vs Local Mailpit)

| Mode | Status | How It Works |
| :--- | :--- | :--- |
| **Local Sandbox (Mailpit)** | **Implemented** | `server/index.mjs` sends plain SMTP to `127.0.0.1:1025` (view at `http://127.0.0.1:8025`). Safe default for testing — no real emails sent. |
| **Google SMTP (App Password)** | **Implemented (Cloudflare Edge)** | `src/lib/mail/smtp.ts` connects to `smtp.gmail.com:587` using `STARTTLS` via `cloudflare:sockets` (`GMAIL_ADDRESS` + `GMAIL_APP_PASSWORD`). |
| **Full Gmail OAuth 2.0** | **Planned (Not Implemented)** | Placeholder env variables exist in `.env.example` only. Live OAuth consent flow and token refresh UI are not yet built. |

### Configuring Google SMTP (App Password)

1. Enable **2-Step Verification** on your own Google account.
2. Create a 16-character **App Password** under **Google Account → Security → App passwords**.
3. Store credentials **server-side only** (never in frontend JS or Git):
   - **Cloudflare Pages Functions:**
     ```bash
     npx wrangler pages secret put GMAIL_ADDRESS
     npx wrangler pages secret put GMAIL_APP_PASSWORD
     npx wrangler pages secret put REPORT_TO_EMAIL
     ```
   - **Optional Scheduled Worker (`worker/wrangler.toml`):**
     ```bash
     npx wrangler secret put GMAIL_ADDRESS --config worker/wrangler.toml
     npx wrangler secret put GMAIL_APP_PASSWORD --config worker/wrangler.toml
     npx wrangler secret put REPORT_TO_EMAIL --config worker/wrangler.toml
     ```
   - **Local `.env` values:** `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `GMAIL_ADDRESS`, `GMAIL_APP_PASSWORD`, `REPORT_TO_EMAIL`.
4. To revoke access immediately, delete the App Password in your Google Account settings.

> **Important:** The local `server/index.mjs` server uses plain SMTP intended for **Mailpit** (`127.0.0.1:1025`) only and does **not** perform STARTTLS/AUTH against Gmail directly. Full guide: [`docs/GMAIL_SETUP.md`](docs/GMAIL_SETUP.md).

---

## Showcase (Fictional Demonstration Data)

![YasaJobPilot Community Edition Contact Sheet](docs/showcase/contact-sheet.webp)

All screenshots above were captured directly from the self-hosted local dashboard using fictional demonstration data.

---

## Documentation

- [Installation, Backup & Uninstall](docs/INSTALLATION.md)
- [Configuration Reference](docs/CONFIGURATION.md)
- [Architecture Overview](ARCHITECTURE.md)
- [Gmail SMTP, IMAP & OAuth Guide](docs/GMAIL_SETUP.md)
- [OpenClaw & Local Bridge Guide](docs/OPENCLAW_INTEGRATION.md)
- [Privacy & Responsible Use](docs/PRIVACY_AND_RESPONSIBLE_USE.md)
- [Contributing](CONTRIBUTING.md) · [Security Policy](SECURITY.md) · [Changelog](CHANGELOG.md)

## License

MIT License — see [`LICENSE`](LICENSE).
