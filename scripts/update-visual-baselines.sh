#!/usr/bin/env bash
# Regenerates the visual baselines inside the same Linux image CI uses,
# because font rendering differs between macOS, Windows and Linux.
set -euo pipefail
cd "$(dirname "$0")/.."
version="$(node -p "require('@playwright/test/package.json').version")"
# the image runs as root, so files it creates in the mount are handed back to the caller
docker run --rm --platform linux/amd64 \
  -v "$PWD":/work -v /work/node_modules -w /work -e HOST_IDS="$(id -u):$(id -g)" \
  "mcr.microsoft.com/playwright:v${version}-noble" \
  sh -c 'npm ci --no-audit --no-fund && npx astro build && npx playwright test --project=visual-desktop --project=visual-mobile --update-snapshots
    status=$?; chown -R "$HOST_IDS" dist tests/e2e/__screenshots__ test-results 2>/dev/null; exit $status'
