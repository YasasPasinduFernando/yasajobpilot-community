# Privacy & Responsible Automation Guidelines

YasaJobPilot is designed to help **genuine job seekers** organize repetitive tasks — never to spam employers or fabricate credentials.

## Hard Safety Defaults

- **Review Before Submit (`approval_required`):** Default mode holds every prepared email or form application for explicit human approval.
- **Global Pause & Emergency Stop:** Available directly in the Automation Center to halt all discovery and automation immediately.
- **Zero Fabricated Claims:** Extracted CV facts always start as `unverified`. Document generators only use `user-confirmed` facts.
- **Daily Application Limits:** Configurable cap (default `5/day`) prevents indiscriminate mass-applying.
- **Duplicate Prevention:** Canonical URL normalization and employer/title fingerprints prevent applying twice to cross-posted listings.
- **CAPTCHA & Sensitive Questions:** Pauses automatically for manual completion when CAPTCHAs or legal/visa/salary/EEO questions are detected.
- **Draft-Only Recruiter Replies:** Inbound replies are classified and paired with draft responses; nothing is sent automatically.
- **Platform Rules:** Automated LinkedIn scraping, messaging, or form submission is permanently blocked.

## Data Privacy

- Keep original CVs, certificates, and `.env` files on your own machine.
- In local self-hosted mode, all records stay in `data/yasajobpilot.sqlite`.
- In optional Cloudflare D1 mode, attachment binaries are never stored in D1 (`file_bytes = NULL`); only metadata and SHA-256 hashes are retained.
- Never share `data/`, `.env`, `local-private/`, or credentials in Git repositories or screenshots.
