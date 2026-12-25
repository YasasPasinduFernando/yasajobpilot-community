# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `0.9.x` (Community Edition) | Yes |

## Reporting a Vulnerability

Do **not** open a public GitHub issue containing exploit details, credentials, or sensitive data.
Report security issues privately via GitHub Security Advisories on this repository.

## Core Security Guarantees

- **Zero Frontend Secrets:** SMTP passwords, OAuth tokens, AI API keys, and auth secrets live exclusively in server-side environment variables (`.env` locally or Cloudflare encrypted secrets when edge-deployed).
- **Local-First Storage:** In self-hosted mode, all data stays in your local SQLite file (`data/yasajobpilot.sqlite`), excluded from Git.
- **No Binary CV Storage in Cloud D1:** Optional Cloudflare D1 attachments store metadata and SHA-256 hashes only (`file_bytes = NULL`).
- **SHA-256 Content-Bound Approvals:** Any edit to recipient, subject, body, or attachment bytes invalidates approval and blocks execution.
- **Idempotency:** Duplicate sends are rejected via idempotency keys (`ALREADY_EXECUTED`).
- **Safe Defaults:** Review-before-submit mode (`approval_required`), global pause, emergency stop, draft-only recruiter replies, and Mailpit SMTP (`127.0.0.1:1025`) by default.
