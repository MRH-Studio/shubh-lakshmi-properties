#!/usr/bin/env bash
set -euo pipefail

PM2_BIN="/home/mrh123/data/Project-3/app/node_modules/pm2/bin/pm2"

if [[ -x "${PM2_BIN}" ]]; then
  node "${PM2_BIN}" delete slp-app >/dev/null 2>&1 || true
fi
