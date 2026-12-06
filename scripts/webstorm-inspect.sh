#!/bin/bash
# Run JetBrains WebStorm's headless code inspector on app/ and archive the results.
# Usage: scripts/webstorm-inspect.sh [label]
# Results: docs/jetbrains-runs/<date>-<label>/ (raw JSON + SUMMARY.md). WebStorm must not be open.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WS="${WEBSTORM_APP:-/Applications/WebStorm.app}/Contents/bin/inspect.sh"  # set WEBSTORM_APP if installed elsewhere
LABEL="${1:-inspect}"
OUT="$ROOT/docs/jetbrains-runs/$(date +%Y%m%d-%H%M)-$LABEL"
mkdir -p "$OUT"
# Exclude build output and dependencies via the project's own scope; profile = WebStorm's "Project Default".
"$WS" "$ROOT/app" "$ROOT/app/.idea-none" "$OUT/raw" -format json -v1 2>&1 | tee "$OUT/run.log" | tail -3
node "$ROOT/scripts/summarize-inspections.mjs" "$OUT/raw" > "$OUT/SUMMARY.md"
echo "→ $OUT/SUMMARY.md"
cat "$OUT/SUMMARY.md" | head -40
