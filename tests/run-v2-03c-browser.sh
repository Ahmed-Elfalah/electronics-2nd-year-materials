#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
chrome=$(command -v google-chrome || command -v chromium || command -v chromium-browser)
profile=$(mktemp -d)
trap 'rm -rf "$profile"' EXIT
out=$("$chrome" --headless --no-sandbox --disable-dev-shm-usage --disable-gpu --no-first-run --user-data-dir="$profile" --window-size=390,844 --virtual-time-budget=35000 --dump-dom "file://$PWD/tests/v2-03c-upload-browser.html" 2>/dev/null)
if ! grep -q '<pre id="result">V2_BROWSER_PASS</pre>' <<< "$out"; then printf '%s\n' "$out" | grep -o '<pre id="result">[^<]*' || true; exit 1; fi
echo "V2-03C1 real Chromium upload preview and mock simulation passed"
