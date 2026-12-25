#!/usr/bin/env bash
set -euo pipefail

echo "=== YasaJobPilot Community Edition — Local Installer ==="

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js 22+ is required. Install from https://nodejs.org/"
  exit 1
fi

NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
if [ "$NODE_MAJOR" -lt 22 ]; then
  echo "Error: Node.js 22+ is required for built-in SQLite (found v$(node -v))."
  exit 1
fi

if [ ! -f .env ]; then
  cp .env.example .env
  RANDOM_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  sed -i "s/^AUTH_SECRET=.*/AUTH_SECRET=${RANDOM_SECRET}/" .env
  echo "Created .env with a fresh random AUTH_SECRET."
else
  echo "Keeping existing .env file."
fi

mkdir -p data
npm ci
npm run build

echo ""
echo "Installation complete!"
echo "Start locally:  npm run start:local"
echo "Open dashboard: http://127.0.0.1:4173"
echo "Test portal:    http://127.0.0.1:4173/test-portal"
