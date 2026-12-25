# Configuration Guide

Copy `.env.example` to `.env`. All secrets stay server-side and are never bundled into frontend JavaScript.

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` / `HOST` | `4173` / `127.0.0.1` | Local HTTP bind address (loopback recommended) |
| `DATA_DIR` | `./data` | Directory holding local SQLite database |
| `AUTH_SECRET` | *(random)* | Session & bridge HMAC secret |
| `DEFAULT_AUTOMATION_MODE` | `approval_required` | Safe default (`discover_prepare`, `approval_required`, `auto_apply`) |
| `DAILY_APPLICATION_LIMIT` | `5` | Max applications allowed in 24h |
| `SMTP_HOST` / `SMTP_PORT` | `127.0.0.1` / `1025` | Defaults to local Mailpit sandbox |
| `AI_PROVIDER` | `none` | `none` (local templates), `openai_compatible`, `gemini`, `anthropic` |
| `AI_BASE_URL` | `http://127.0.0.1:11434/v1` | Endpoint for Ollama / LM Studio / OpenRouter / OpenAI |
| `AI_MODEL` | `llama3.2` | Model identifier for the chosen provider |
| `AI_API_KEY` | *(empty)* | Server-side API key (leave empty for local Ollama) |
