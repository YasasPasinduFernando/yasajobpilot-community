# Architecture Overview

YasaJobPilot Community Edition separates **local private data and credentials** from **optional cloud edge hosting**, keeping safe human-in-the-loop defaults across every workflow.

```mermaid
flowchart LR
  User["Job Seeker (Browser UI)"] -->|"HTTP/HTTPS"| Server["Local Node 22 Server / Optional CF Pages"]
  Server -->|"node:sqlite / D1"| DB[("SQLite / D1\nJobs, Approvals, Audit Log")]
  Server -->|"Parse"| CV["Deterministic CV Parser\n(Facts start unverified)"]
  Server -->|"Score"| Match["Explainable Fit Scoring\n(Skills, Location, Experience)"]
  Server -->|"Guard"| Policy["Policy Engine\n(Pause, E-Stop, Cap, CAPTCHA)"]
  Server -->|"Optional"| AI["Server-Side AI Provider\n(none | Ollama | Gemini | Anthropic)"]
  Server -->|"SMTP (Mailpit default)"| Mail["Mailpit / Gmail SMTP"]
  Bridge["Optional Local Bridge\n(OpenClaw CDP / n8n)"] -->|"Outbound Poll (Loopback)"| Server
```

## Key Layers

1. **Frontend (`src/`):** React 18, TypeScript, Vite, Tailwind CSS. Contains **zero** API keys, SMTP passwords, or private backend secrets.
2. **Core Libraries (`src/lib/`):**
   - `cv-parser.ts` — Deterministic local text/Markdown CV extraction.
   - `scoring.ts` — Explainable skill-alias, experience, location, and hard-constraint matching.
   - `documents.ts` & `pdf.ts` — Grounded CV, cover letter, and recruiter email generators using only `user-confirmed` facts.
   - `policy.ts` — Global pause, emergency stop, daily cap, CAPTCHA, sensitive question, and platform guardrails.
   - `approvals.ts` — SHA-256 content-bound approval hashing and tamper rejection.
   - `ai-provider.ts` — Optional server-side LLM adapter with deterministic fallback.
   - `mail/classifier.ts`, `mail/smtp.ts`, `mail/imap.ts` — Reply classification (draft-only) and transport helpers.
3. **Self-Hosted Backend (`server/index.mjs`):** Zero-dependency Node.js 22 server using built-in `node:sqlite`, serving the SPA, API endpoints, activity log, and local sandbox portal.
4. **Optional Cloudflare Edge (`functions/`, `worker/`):** Pages Functions and scheduled Worker templates (`wrangler.toml.example`) for users who deploy on their own Cloudflare account.
