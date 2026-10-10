#!/usr/bin/env bash
# Installs Playwright in /tmp/qa-tools at the version whose Chromium is already cached,
# so testers launch their own headless browsers without touching the repo.
set -euo pipefail
mkdir -p /tmp/qa-tools && cd /tmp/qa-tools
[ -f package.json ] || npm init -y >/dev/null
for v in 1.63.0 1.64.0 1.62.0 1.61.0 1.60.0 1.59.0 1.58.0 1.57.0; do
  npm i "playwright@$v" --silent >/dev/null 2>&1 || continue
  if node -e 'require("playwright").chromium.launch().then(b=>b.close()).catch(()=>process.exit(1))'; then
    echo "Playwright $v ready in /tmp/qa-tools"; exit 0
  fi
done
echo "No cached Chromium matched; run: cd /tmp/qa-tools && npx playwright install chromium" >&2
exit 1
