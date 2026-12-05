#!/usr/bin/env bash
# Fails when the bundled app is not signed with the fixed certificate
# (see macos-signing.sh). Skipped when the build fell back to ad-hoc.
# Argument: the .app, or a .dmg glob (a dmg-only build removes the .app
# after bundling, so the app is checked inside the mounted image).
set -euo pipefail
target="${1:?app bundle or dmg path}"
if [ -z "${APPLE_SIGNING_IDENTITY:-}" ]; then
  echo 'ad-hoc build: nothing to check'
  exit 0
fi
case "$target" in
  *.dmg)
    mount="$(mktemp -d)"
    hdiutil attach -readonly -nobrowse -noverify -noautoopen -mountpoint "$mount" "$target" >/dev/null
    trap 'hdiutil detach "$mount" -quiet || true' EXIT
    app="$(find "$mount" -maxdepth 1 -name '*.app' | head -n 1)"
    [ -n "$app" ] || { echo "::error::no .app in $target"; exit 1; }
    ;;
  *) app="$target" ;;
esac
codesign --verify --deep --strict "$app"
requirement="$(codesign -d -r- "$app" 2>&1)"
echo "$requirement"
echo "$requirement" | grep -q 'identifier "org.pastewarden.app" and certificate root = H"' || {
  echo '::error::the designated requirement does not name the certificate'
  exit 1
}
# --verbose=2: plain -dv prints no Authority lines. Output captured first: `codesign | grep -q` can fail under pipefail when
# grep exits before codesign is done writing (SIGPIPE).
for exe in "$app"/Contents/MacOS/*; do
  info="$(codesign -d --verbose=2 "$exe" 2>&1 || true)"
  echo "$(basename "$exe"): $(echo "$info" | grep -E '^(Authority|Signature)=' | tr '\n' ' ')"
  case "$info" in
    *"Authority=$APPLE_SIGNING_IDENTITY"*) ;;
    *)
      echo "$info"
      echo "::error::$exe is not signed with the certificate"
      exit 1
      ;;
  esac
done
