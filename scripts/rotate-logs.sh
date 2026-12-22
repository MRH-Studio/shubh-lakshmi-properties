#!/usr/bin/env bash
set -euo pipefail

LOG_DIR="/home/mrh123/data/Project-3/logs"
MAX_BYTES=10485760

mkdir -p "${LOG_DIR}"
for log in "${LOG_DIR}"/*.log; do
  [[ -f "${log}" ]] || continue
  size="$(stat -c %s "${log}")"
  if (( size > MAX_BYTES )); then
    mv -f "${log}" "${log}.previous"
    : > "${log}"
  fi
done
