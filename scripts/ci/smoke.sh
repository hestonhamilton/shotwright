#!/usr/bin/env bash
set -euo pipefail

# The smoke lane: real Playwright runs through the built CLI, and packed-tarball
# installs into scratch consumers. The caller installs Chromium first.

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"

# Gitignored, so absent on a fresh checkout; the suite keeps its scratch here.
mkdir -p local

echo '==> smoke: build and run the smoke suite'
pnpm run smoke
