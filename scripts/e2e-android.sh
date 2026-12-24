#!/usr/bin/env bash
# Runs the Maestro flows in .maestro/ against a running Android emulator.
# Meant for GitHub Actions (.github/workflows/android-e2e.yml).
#
#   ./scripts/e2e-android.sh gawain-e2e.apk results
set -euo pipefail

apk="$1"
out="$2"
mkdir -p "$out"

# The emulator is gone once this script ends, so keep its log whatever happens.
trap 'adb logcat -d > "$out/logcat.txt" 2>&1 || true' EXIT

adb install -r "$apk"
adb logcat -c || true

# Offline: the flows use what's on the device only, never Presyo, the forecast or Supabase.
adb shell cmd connectivity airplane-mode enable

maestro test --format junit --output "$out/report.xml" \
  --debug-output "$out/maestro" --flatten-debug-output .maestro
