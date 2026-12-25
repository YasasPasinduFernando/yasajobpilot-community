# OpenClaw (Chrome CDP) & Local Bridge Integration

OpenClaw assistance runs **strictly on your local machine** bound to loopback (`127.0.0.1:9222`). Never expose Chrome DevTools Protocol to the public internet.

## Launch Loopback Chrome CDP

```bash
bash scripts/start-openclaw.sh
# Or with a visible browser window for manual review:
bash scripts/start-openclaw.sh --gui
```

## Run Assisted Form Fill Against Local Sandbox Portal

```bash
node scripts/openclaw-runner.mjs "http://127.0.0.1:4173/test-portal?job=mock_fullstack_03"
```

## Built-in Safety Guardrails

- Pre-fills only standard confirmed contact fields.
- Pauses automatically on **CAPTCHA / Turnstile** challenges and **sensitive legal/visa/salary questions**.
- Leaves the browser tab open for human final submission.
- Permanently blocks automated LinkedIn URLs.
