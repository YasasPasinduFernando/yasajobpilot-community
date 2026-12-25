#!/usr/bin/env bash
# YasaJobPilot - Free Local OpenClaw / Chrome CDP Runner
# Launches Google Chrome with CDP bound exclusively to loopback 127.0.0.1:9222.
# $0/month cost. Private to your workstation.

set -e

CDP_PORT=9222
PROFILE_DIR="/tmp/yasajobpilot-chrome-profile"

if curl -s "http://127.0.0.1:${CDP_PORT}/json/version" >/dev/null 2>&1; then
  echo "[OpenClaw] ✅ Chrome CDP is already listening on http://127.0.0.1:${CDP_PORT}"
  exit 0
fi

CHROME_BIN=""
if command -v google-chrome >/dev/null 2>&1; then
  CHROME_BIN="google-chrome"
elif command -v chromium >/dev/null 2>&1; then
  CHROME_BIN="chromium"
elif [ -f "/opt/google/chrome/chrome" ]; then
  CHROME_BIN="/opt/google/chrome/chrome"
else
  echo "[OpenClaw] ❌ Error: Neither google-chrome nor chromium found in PATH."
  echo "Please install Google Chrome or Chromium to enable local browser automation."
  exit 1
fi

echo "[OpenClaw] Launching Chrome CDP on loopback port ${CDP_PORT}..."
mkdir -p "${PROFILE_DIR}"

HEADLESS_FLAG="--headless=new"
if [ "$1" = "--gui" ]; then
  HEADLESS_FLAG=""
fi

nohup "${CHROME_BIN}" \
  ${HEADLESS_FLAG} \
  --remote-debugging-port="${CDP_PORT}" \
  --remote-debugging-address="127.0.0.1" \
  --user-data-dir="${PROFILE_DIR}" \
  --no-first-run \
  --no-default-browser-check \
  about:blank > /tmp/yasajobpilot-chrome.log 2>&1 &

echo "[OpenClaw] Waiting for CDP handshake..."
for i in {1..20}; do
  if curl -s "http://127.0.0.1:${CDP_PORT}/json/version" >/dev/null 2>&1; then
    echo "[OpenClaw] ✅ Chrome CDP is online and ready on http://127.0.0.1:${CDP_PORT}"
    exit 0
  fi
  sleep 0.5
done

echo "[OpenClaw] ⚠️ Chrome launched, but CDP handshake took longer than expected. Check /tmp/yasajobpilot-chrome.log"
