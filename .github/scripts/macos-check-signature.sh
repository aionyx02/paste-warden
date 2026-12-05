#!/usr/bin/env bash
# Fails when the bundled app is not signed with the fixed certificate
# (see macos-signing.sh). Skipped when the build fell back to ad-hoc.
set -euo pipefail
app="${1:?app bundle path}"
if [ -z "${APPLE_SIGNING_IDENTITY:-}" ]; then
  echo 'ad-hoc build: nothing to check'
  exit 0
fi
codesign --verify --deep --strict "$app"
requirement="$(codesign -d -r- "$app" 2>&1)"
echo "$requirement"
echo "$requirement" | grep -q 'identifier "org.pastewarden.app" and certificate root = H"' || {
  echo '::error::the designated requirement does not name the certificate'
  exit 1
}
for exe in "$app"/Contents/MacOS/*; do
  codesign -dv "$exe" 2>&1 | grep -q "Authority=$APPLE_SIGNING_IDENTITY" || {
    echo "::error::$exe is not signed with the certificate"
    exit 1
  }
done
