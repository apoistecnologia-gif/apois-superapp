#!/usr/bin/env bash
# Provider-neutral Android host preparation. Candidate; no APK or signing.
# Run only in an independently verified disposable source checkout.
set -Eeuo pipefail
test "$#" = 1
case "$1" in
  passenger) directory=superapp/shell ;;
  driver) directory=superapp/partner-shell ;;
  *) echo "Invalid official app role" >&2; exit 2 ;;
esac
test "$(id -u)" -ne 0
test "$(hostname -s)" != apois-cartografia-hml
test ! -d /opt/apois-cartography-hml-20261201
test -n "${ANDROID_SDK_ROOT:-}"
test "$(bun --version)" = 1.3.14
test -f package.json
test -f "$directory/package.json"
test -s "$directory/dist/index.html"
test ! -e "$directory/android" && test ! -L "$directory/android"
test ! -e "$directory/node_modules" && test ! -L "$directory/node_modules"
cd "$directory"
# Current host manifests pin direct Capacitor packages, but do not contain a
# checked-in lockfile. Generate it in the disposable build tree, then install
# using exactly that lockfile. Source module lock policies remain independent.
test ! -e bun.lock && test ! -e bun.lockb
bun install --lockfile-only
test -s bun.lock || test -s bun.lockb
bun install --frozen-lockfile
bunx --no-install cap add android
printf 'sdk.dir=%s\n' "$ANDROID_SDK_ROOT" > android/local.properties
bunx --no-install cap sync android
test -s android/app/src/main/assets/public/index.html
echo ANDROID_HOST_PREPARATION_ONLY_NO_APK_NO_SIGNING
