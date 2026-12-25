# Gmail SMTP, IMAP & OAuth Setup Guide

> **Safety Rule:** Always test with **Mailpit** (`127.0.0.1:1025`, Web UI `http://127.0.0.1:8025`) before connecting a real email account.

## Current Support Matrix (Verified Against Source)

| Transport | Status | Runtime |
| :--- | :--- | :--- |
| **Local Mailpit (plain SMTP)** | Implemented | Local `server/index.mjs` (`127.0.0.1:1025`, no auth/TLS) |
| **Gmail SMTP (`smtp.gmail.com:587`, STARTTLS)** | Implemented | Cloudflare Pages Functions / Worker via `cloudflare:sockets` (`src/lib/mail/smtp.ts`) |
| **Gmail IMAP (`imap.gmail.com:993`, TLS)** | Implemented | Cloudflare Pages Functions / Worker via `cloudflare:sockets` (`src/lib/mail/imap.ts`) |
| **Full Gmail OAuth 2.0 (consent + token refresh)** | **Planned (Not Implemented)** | Placeholder env vars only in `.env.example` |

## Option A: Gmail App Password (SMTP + IMAP — Cloudflare Edge)

1. Enable **2-Step Verification** on your own Google account.
2. Create a 16-character **App Password** under **Google Account → Security → App passwords**.
3. Set secrets **exclusively** as encrypted server-side secrets (never in frontend JS, D1, or Git):

   ```bash
   # Pages Functions
   npx wrangler pages secret put GMAIL_ADDRESS
   npx wrangler pages secret put GMAIL_APP_PASSWORD
   npx wrangler pages secret put REPORT_TO_EMAIL

   # Optional Scheduled Worker
   npx wrangler secret put GMAIL_ADDRESS --config worker/wrangler.toml
   npx wrangler secret put GMAIL_APP_PASSWORD --config worker/wrangler.toml
   npx wrangler secret put REPORT_TO_EMAIL --config worker/wrangler.toml
   ```

   Optional host/port overrides:
   - `SMTP_HOST=smtp.gmail.com` (default)
   - `SMTP_PORT=587` (default, STARTTLS)
   - `IMAP_HOST=imap.gmail.com` (default)
   - `IMAP_PORT=993` (default, TLS)

4. To revoke access immediately, delete the App Password in Google Account settings.

## Local Node.js Note (`server/index.mjs`)

The bundled self-hosted Node.js 22 server sends **plain SMTP** for local testing with **Mailpit** (`SMTP_HOST=127.0.0.1`, `SMTP_PORT=1025`). It does not implement STARTTLS/AUTH login directly against Gmail.

## Option B: Full Gmail OAuth 2.0 (Planned — Not Yet Implemented)

`GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, and `GOOGLE_OAUTH_REFRESH_TOKEN` are reserved placeholders in `.env.example` for future community contributions. Live OAuth sign-in and automated token refresh are **not** implemented in `v0.9.0`.
