#!/usr/bin/env bash
# Regenerates the visual baselines inside the same Linux image CI uses,
# because font rendering differs between macOS, Windows and Linux.
set -euo pipefail
cd "$(dirname "$0")/.."
version="$(node -p "require('@playwright/test/package.json').version")"
docker run --rm --platform linux/amd64 \
  -v "$PWD":/work -v /work/node_modules -w /work \
  "mcr.microsoft.com/playwright:v${version}-noble" \
  sh -c 'npm ci --no-audit --no-fund && npx astro build && npx playwright test --project=visual-desktop --project=visual-mobile --update-snapshots'
