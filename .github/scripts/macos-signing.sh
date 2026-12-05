#!/usr/bin/env bash
# Imports the fixed self-signed code-signing certificate into a throwaway
# keychain and points `cargo tauri build` at it (APPLE_SIGNING_IDENTITY).
#
# Why: an ad-hoc signature's designated requirement is the cdhash, which
# changes with every build, so macOS forgets the Accessibility grant after
# each update. Signed with one fixed certificate, the requirement becomes
# `identifier "org.pastewarden.app" and certificate root = H"…"` and the
# grant survives updates (docs/plan/phase-4.md §4.9.1, docs/ops/macos-signing.md).
#
# Inputs (repository secrets): MACOS_SIGNING_P12 (base64 PKCS#12),
# MACOS_SIGNING_PASSWORD. REQUIRED=1 fails without them (release builds);
# otherwise the build falls back to ad-hoc with a warning.
set -euo pipefail

identity='PasteWarden Self-Signed Code Signing'

if [ -z "${MACOS_SIGNING_P12:-}" ] || [ -z "${MACOS_SIGNING_PASSWORD:-}" ]; then
  if [ "${REQUIRED:-0}" = 1 ]; then
    echo '::error::MACOS_SIGNING_P12 / MACOS_SIGNING_PASSWORD are not set'
    exit 1
  fi
  echo '::warning::No signing certificate: ad-hoc signature (Accessibility must be granted again after every update)'
  exit 0
fi

keychain="$RUNNER_TEMP/pw-signing.keychain-db"
keychain_password="$(openssl rand -hex 24)"
p12="$RUNNER_TEMP/pw-signing.p12"
trap 'rm -f "$p12"' EXIT

printf '%s' "$MACOS_SIGNING_P12" | base64 --decode > "$p12"
security create-keychain -p "$keychain_password" "$keychain"
security set-keychain-settings -lut 21600 "$keychain"
security unlock-keychain -p "$keychain_password" "$keychain"
security import "$p12" -k "$keychain" -P "$MACOS_SIGNING_PASSWORD" -T /usr/bin/codesign >/dev/null
security set-key-partition-list -S apple-tool:,apple: -s -k "$keychain_password" "$keychain" >/dev/null
# codesign looks the identity up in the user search list.
# shellcheck disable=SC2046
security list-keychains -d user -s "$keychain" $(security list-keychains -d user | tr -d '"')
echo "APPLE_SIGNING_IDENTITY=$identity" >> "$GITHUB_ENV"
echo "Signing with \"$identity\""
