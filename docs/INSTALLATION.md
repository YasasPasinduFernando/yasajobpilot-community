# Installation Guide

YasaJobPilot Community Edition runs **local-first** on your own computer with zero paid services required.

## Option 1: One-Step Local Installer (Node.js 22+)

```bash
git clone https://github.com/YasasPasinduFernando/yasajobpilot-community.git
cd yasajobpilot-community
bash scripts/install.sh
npm run start:local
```

Open:
- Dashboard: `http://127.0.0.1:4173`
- Local Test Application Portal: `http://127.0.0.1:4173/test-portal`

## Option 2: Docker Compose (Includes Mailpit Test Inbox)

```bash
cp .env.example .env
docker compose up --build
```

- Dashboard: `http://127.0.0.1:4173`
- Mailpit Web Inbox (safe test emails): `http://127.0.0.1:8025`
- Optional n8n workflow engine: `docker compose --profile automation up -d` (`http://127.0.0.1:5678`)

## Option 3: Optional Cloudflare Pages Deployment

1. Copy `wrangler.toml.example` → `wrangler.toml` and `worker/wrangler.toml.example` → `worker/wrangler.toml`.
2. Create your **own** Cloudflare D1 database and replace `YOUR_D1_DATABASE_ID` and `YOUR_CLOUDFLARE_ACCOUNT_ID`.
3. Run migrations: `npx wrangler d1 migrations apply yasajobpilot-db --remote`.
4. Set encrypted secrets with `npx wrangler pages secret put ...` (never commit secrets).
5. Build and deploy: `npm run pages:deploy`.

Keep `[triggers] crons = []` in `worker/wrangler.toml` until you have tested against your own inbox.

## Backup & Restore (Local SQLite)

```bash
# Backup
cp data/yasajobpilot.sqlite data/backup-$(date +%F).sqlite

# Restore (stop server first)
cp data/backup-YYYY-MM-DD.sqlite data/yasajobpilot.sqlite
```

## Uninstall

```bash
# Local
rm -rf data/ .env node_modules/ dist/

# Docker (removes local container & stored SQLite volume)
docker compose down -v
```
