#!/usr/bin/env bash
# YasaJobPilot - Free Local n8n Runner
# Starts a local n8n instance bound exclusively to loopback 127.0.0.1:5678.
# $0/month cost. Private to your workstation.

set -e

CONTAINER_NAME="yasajobpilot-n8n"

if docker ps --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
  echo "[n8n] Container '${CONTAINER_NAME}' is already running on http://127.0.0.1:5678"
  exit 0
fi

if docker ps -a --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
  echo "[n8n] Starting existing container '${CONTAINER_NAME}'..."
  docker start "${CONTAINER_NAME}"
else
  echo "[n8n] Creating and launching '${CONTAINER_NAME}' on loopback port 5678..."
  docker run -d \
    --name "${CONTAINER_NAME}" \
    -p 127.0.0.1:5678:5678 \
    -v "${HOME}/.n8n:/home/node/.n8n" \
    --restart unless-stopped \
    n8nio/n8n:latest
fi

echo "[n8n] Waiting for n8n health check on http://127.0.0.1:5678/healthz..."
for i in {1..30}; do
  if curl -s http://127.0.0.1:5678/healthz | grep -q "ok"; then
    echo "[n8n] ✅ n8n is online and healthy on http://127.0.0.1:5678"
    echo "[n8n] Import the workflow from: scripts/n8n-jobpilot-workflow.json"
    exit 0
  fi
  sleep 1
done

echo "[n8n] Warning: n8n started but healthz took longer than expected. Check: docker logs ${CONTAINER_NAME}"
