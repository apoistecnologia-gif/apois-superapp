#!/usr/bin/env bash
# BHO307 — refined Driver compile-only Android validation; no emission.
# Candidate entrypoint only: no workflow activation, APK packaging, ledger,
# signing, transfer, deployment or private-input retrieval. Requires a separately
# approved staging mechanism; never substitute fixtures for commercial inputs.
set -euo pipefail
umask 077
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_ENVIRONMENT:-}" = github-hosted
test "${GITHUB_REPOSITORY:-}" = apoistecnologia-gif/apois-superapp
test "${GITHUB_REF:-}" = refs/heads/hml/superapp-driver-public-build-20261209
test "${GITHUB_RUN_ATTEMPT:-}" = 1
test "$(id -u)" -ne 0
test ! -d /opt/apois-cartography-hml-20261201
test "${PARTNER_APP_PACKAGE:-}" = br.com.apois.parceiro
test "${PARTNER_FIREBASE_PROJECT_ID:-}" = movvi-4d041
test "${CORRIDAS_VITE_SUPABASE_URL:-}" = https://tbbzkrfupmqdywnzgnms.supabase.co
test "${VITE_APOIS_DRIVER_NAVIGATION_PILOT:-}" = 0
test -z "${CORRIDAS_WEB_MAPS_API_KEY:-}"
test -z "${APOIS_REPO_TOKEN:-}"
test -z "${APOIS_DRIVER_SOURCE_READONLY:-}"
test -z "${APOIS_DRIVER_SOURCE_QA_ONLY:-}"
test -z "${APOIS_DRIVER_NO_GOOGLE_MAPS_QA_ONLY:-}"
# Exact historical BHO140 compile-only fixture. No issuance or APK packaging.
test "${PARTNER_VERSION_CODE:-}" = 1
test "${PARTNER_VERSION_NAME:-}" = 0.0.0-qa
case "${CORRIDAS_VITE_SUPABASE_PUBLISHABLE_KEY:-}" in sb_publishable_*) ;; *) exit 1;; esac
test "$CORRIDAS_VITE_SUPABASE_PUBLISHABLE_KEY" != sb_publishable_OFFLINE_BASELINE_QA_DO_NOT_DISTRIBUTE
test -n "${FIREBASE_PARTNER_GOOGLE_SERVICES_JSON_BASE64:-}"
# No network retrieval of private inputs in this entrypoint. Verify repository,
# exact public sources and staged original assets before composing.
python3 -B - <<'PY'
import json,os
with open(os.environ["GITHUB_EVENT_PATH"]) as f: r=json.load(f)["repository"]
assert r["id"]==1338599783 and r["full_name"]=="apoistecnologia-gif/apois-superapp" and r["private"] is False
PY
check_source() {
  local dir="$1" commit="$2" tree="$3" repo="$4" dirty ignored origin root
  test -d "$dir" && test ! -L "$dir"
  root=$(git -C "$dir" rev-parse --show-toplevel)
  test "$(realpath "$dir")" = "$dir" && test "$root" = "$dir"
  test "$(git -C "$dir" rev-parse HEAD)" = "$commit"
  test "$(git -C "$dir" rev-parse 'HEAD^{tree}')" = "$tree"
  if git -C "$dir" symbolic-ref -q HEAD; then exit 1; else test "$?" = 1; fi
  origin=$(git -C "$dir" remote get-url origin)
  case "$origin" in "https://github.com/$repo"|"https://github.com/$repo.git") ;; *) exit 1;; esac
  dirty=$(git -C "$dir" status --porcelain=v1 --untracked-files=all --ignore-submodules=all)
  ignored=$(git -C "$dir" ls-files --others --ignored --exclude-standard)
  test -z "$dirty" && test -z "$ignored"
}
check_source "$GITHUB_WORKSPACE/migration" ad2a09d8ec9d80d5012db5a4c57b9561f77222a4 ddd68310f8d0b33eeda0d40d81e28f9be55f3c58 apoistecnologia-gif/apois-superapp
check_source "$GITHUB_WORKSPACE/official-qa307" 328172f7a14101300de6adba8159436899c2ddd9 db66cc4ffa64a93ab8e65da0ea17fa595f29e65a apoistecnologia-gif/apois-superapp
check_source "$GITHUB_WORKSPACE/pinned-navigation-lab" 3a5b96747a233103ac6d352fc802d051e4236ef2 68cda9d0faa6bfd624a263ecdad3633a82ab577f apoistecnologia-gif/apois-superapp
check_source "$GITHUB_WORKSPACE/transport" 064419827a87c19991dab47d424b02a6c24a577d eed13e53d08b6d9ee30980e57f9286a8e1144dd3 apoistecnologia-gif/movvi-go-connect
check_source "$GITHUB_WORKSPACE/official-qa307/sources/apois-corridas-motorista-admin" 9fc171050d8b5703540c49d19a8f1e9f5162775f 3e76d3b2b6334a4292659516b0b4dea01ed07190 apoistecnologia-gif/movvi-go-connect
check_source "$GITHUB_WORKSPACE/official-qa307/sources/apois-entregas" 2f4606e0fb52dffb49f2e6aebbe921ce687ab625 f1fadbab983ba351c433fea880687195ad597775 apoistecnologia-gif/apois-entregas
# Verify gitlinks without building the Passenger module.
baseline="$GITHUB_WORKSPACE/official-qa307"
check_link() {
  local module="$1" commit="$2" repo="$3"
  test "$(git -C "$baseline" ls-tree HEAD -- "$module")" = "$(printf '160000 commit %s\t%s' "$commit" "$module")"
  test "$(git -C "$baseline" config -f .gitmodules --get "submodule.$module.url")" = "https://github.com/$repo.git"
}
check_link sources/apois-corridas-motorista-admin 9fc171050d8b5703540c49d19a8f1e9f5162775f apoistecnologia-gif/movvi-go-connect
check_link sources/apois-corridas-passageiro 7b047f75a1a919a5336c0df6e0d60b14b02f2618 apoistecnologia-gif/say-hello-buddy-23-84b5dcbf
check_link sources/apois-entregas 2f4606e0fb52dffb49f2e6aebbe921ce687ab625 apoistecnologia-gif/apois-entregas
# Validate the BHO232 overlays and APP15 entrypoint in the current checkout.
python3 -B - <<'PY'
import os, pathlib, hashlib
root=pathlib.Path(os.environ["GITHUB_WORKSPACE"])/"scripts"
pins={
"apply-driver-video-20261207.candidate.mjs":"363edf23a3ada90acf9c7afafcc77944417cf099",
"driver-offer-map.candidate.mjs":"671cb525f17cec048fc20218c3ce4717b6a0a1ec",
"driver-offer-reverse-bho231.candidate.ts":"fd0b00e0dba71f92e27a578c07171dc3fe81be37",
"driver-offer-proximity-bho232.test.mjs":"d33b56a78e07b3b5a758f19fd9c4f0dd0a1c2394",
"driver-no-google-maps-key-bho218.candidate.mjs":"30b96bf37fd3aaab7c0094ef5ceece71a34ff756",
"prepare-driver-video-20261207.candidate.mjs":"b21cc5f9875862dac331ccd2440fd42a8887ffdd",
"driver-app15-lock.candidate.mjs":"7daed70e161ccffd407f732abbbe5aa5131805bc",
"verify-tanstack-security.mjs":"0958af233ecf1fe3097dc7cff19fa467c0ff3168"}
for name,sha in pins.items():
    p=root/name
    assert p.is_file() and not p.is_symlink()
    data=p.read_bytes()
    assert hashlib.sha1(("blob "+str(len(data))).encode()+b"\x00"+data).hexdigest()==sha
PY
# Keep all compiler output out of public logs, including failures.
exec 3>&1
log=$(mktemp "$RUNNER_TEMP/apois-compose.XXXXXXXX")
phase=staged-inputs
# Report only fixed phase names and numeric script line/exit status.
# No shell commands, exception strings, compiler output or private file contents.
trap 'rc=$?; printf "BHO244_COMPOSITION_ERROR phase=%s line=%d exit=%d\n" "$phase" "$LINENO" "$rc" >&3' ERR
trap 'rc=$?; if [ "$rc" -ne 0 ]; then printf "BHO238_COMPOSITION_FAILED_NO_APK phase=%s\n" "$phase" >&3; marker=$(grep -oE "BHO(300|381|402|419|420|422|423)_STEP_[A-Z0-9_]+" "$log" | tail -1 || true); if [ -n "$marker" ]; then printf "%s\n" "$marker" >&3; fi; menu_diag=$(grep -oE "BHO382_REJECTED_BHO381_MENU_[A-Za-z0-9_]{1,70}" "$log" | tail -1 || true); if [ -n "$menu_diag" ]; then printf "%s\n" "$menu_diag" >&3; fi; web_line=$(grep -oE "BHO300_WEB_LINE=[0-9]+" "$log" | tail -1 || true); if [ -n "$web_line" ]; then printf "%s\n" "$web_line" >&3; fi; ux_diag=$(grep -oE "BHO305_(UX_(CONFIRMATION|PASSENGER|CANCEL|CONTROLS|CONTRACT|MARKER)_BEGIN|MARKER_(POSITION|DEPENDENCIES)_REJECTED)" "$log" | tail -1 || true); if [ -n "$ux_diag" ]; then printf "%s\n" "$ux_diag" >&3; fi; history_diag=$(grep -oE "BHO302_HISTORY_DURATION_[A-Z0-9_=.-]+" "$log" | tail -1 || true); if [ -n "$history_diag" ]; then printf "%s\n" "$history_diag" >&3; fi; diag=$(grep -oE "BHO405_(STAGE_(OFFLINE|TRACKING|CAMERA|SURFACE|MODEL)_(BEGIN|OK)|DIAG_(OFFLINE|TRACKING|CAMERA|SURFACE|MODEL)_(BOUNDARY|ANCHOR|INPUT|COURSE_BLOCK|OTHER))|BHO406_CAMERA_ANCHOR_(HEADING_HELPER|HEADING_SELECTION|MOVEMENT|CALL_[1-5]|FOLLOW_DEPS|WATCH_ORDER)_REJECTED" "$log" | tail -12 || true); if [ -n "$diag" ]; then printf "%s\n" "$diag" >&3; fi; if grep -qE "error TS[0-9]{4,5}" "$log"; then grep -oE "error TS[0-9]{4,5}" "$log" | sort -u | head -12 >&3; loc=$(grep -oE "src/[^[:space:]]+(\\([0-9]+,[0-9]+\\)|:[0-9]+:[0-9]+): error TS[0-9]{4,5}" "$log" | sort -u | head -12 || true); if [ -n "$loc" ]; then printf "BHO298_TS_LOCATIONS=%s\\n" "$loc" >&3; fi; if [ -f "$stage/.work/partner-motorista/src/routes/motorista.app.tsx" ]; then for n in $(grep -oE "motorista.app.tsx\\([0-9]+,[0-9]+\\): error TS[0-9]{4,5}" "$log" | sed -E "s/.*\\(([0-9]+),.*/\\1/" | sort -u); do shape=$(sed -n "${n}p" "$stage/.work/partner-motorista/src/routes/motorista.app.tsx" | tr -d "[:space:]"); case "$shape" in "}") kind=closing-brace;; "</div>") kind=jsx-close-div;; "</>") kind=jsx-close-fragment;; *) kind=other;; esac; printf "BHO298_TS_LINE_SHAPE=%s:%s\\n" "$n" "$kind" >&3; owner=$(sed -n "1,${n}p" "$stage/.work/partner-motorista/src/routes/motorista.app.tsx" | grep -E "^[[:space:]]*(async )?function [A-Za-z0-9_]+" | tail -1 | sed -E "s/^[[:space:]]*(async )?function ([A-Za-z0-9_]+).*/\\2/"); printf "BHO298_TS_LINE_OWNER=%s:%s\\n" "$n" "$owner" >&3; done; fi; missing=$(grep -oE "Cannot find name .[A-Za-z0-9_]+." "$log" | sort -u | head -12 || true); if [ -n "$missing" ]; then printf "BHO298_TS_MISSING_IDENTIFIERS=%s\\n" "$missing" >&3; fi; elif grep -q "BHO29[5-8] anchor drift" "$log"; then echo BHO298_PATCH_ANCHOR_REJECTED >&3; elif grep -q "SyntaxError" "$log"; then echo BHO298_SYNTAX_FAILURE >&3; elif grep -q "TypeError" "$log"; then echo BHO298_RUNTIME_TYPE_FAILURE >&3; elif grep -qF "BHO298 destination passenger banner boundary" "$log"; then echo BHO298_FAILURE_BANNER_BOUNDARY >&3; elif grep -qF "BHO298 passenger banner marker" "$log"; then echo BHO298_FAILURE_BANNER_MARKER >&3; elif grep -qF "BHO298 passenger profile row mismatch" "$log"; then echo BHO298_FAILURE_PROFILE_ROW_MISMATCH >&3; elif grep -qF "BHO298 unexpected " "$log"; then echo BHO298_FAILURE_ROUTE_BUTTON_COUNT >&3; elif grep -qF "BHO298 incomplete hide" "$log"; then echo BHO298_FAILURE_ROUTE_BUTTON_HIDE >&3; elif grep -qF "BHO298 pickup overlay boundary" "$log"; then echo BHO298_FAILURE_PICKUP_BOUNDARY >&3; elif grep -qF "BHO298 cancel state anchor" "$log"; then echo BHO298_FAILURE_CANCEL_STATE >&3; elif grep -qF "BHO298 pickup HUD class anchor" "$log"; then echo BHO298_FAILURE_HUD_CLASS >&3; elif grep -qF "BHO298 visible cancel button anchor" "$log"; then echo BHO298_FAILURE_CANCEL_BUTTON >&3; elif grep -qF "BHO298 expected " "$log"; then echo BHO298_FAILURE_ROUTE_BUTTON_COUNT >&3; elif grep -qF "BHO298 button boundary" "$log"; then echo BHO298_FAILURE_ROUTE_BUTTON_BOUNDARY >&3; elif grep -qF "BHO298 label mismatch" "$log"; then echo BHO298_FAILURE_ROUTE_BUTTON_LABEL >&3; elif grep -qF "BHO298 passenger identity still visible" "$log"; then echo BHO298_FAILURE_PASSENGER_PRIVACY >&3; elif grep -qF "BHO298 contextual contact missing" "$log"; then echo BHO298_FAILURE_CONTACT >&3; elif grep -qF "BHO298 cancellation menu contract" "$log"; then echo BHO298_FAILURE_CANCEL_MENU >&3; elif grep -qF "BHO298 manual retry remains" "$log"; then echo BHO298_FAILURE_RETRY_BUTTON >&3; elif grep -qF "BHO298 redundant route controls not hidden" "$log"; then echo BHO298_FAILURE_REDUNDANT_CONTROLS >&3; elif grep -qF "BHO297 anchor drift" "$log"; then echo BHO297_FAILURE_ANCHOR >&3; elif grep -qF "Error:" "$log"; then echo BHO298_BUILD_ERROR_PRESENT >&3; fi; fi; rm -f -- "$log"' EXIT
exec >"$log" 2>&1
# Staged inputs are NOT approved for publication. Preserve original non-driver bytes.
# This candidate cannot run without the existing reviewed inputs supplied separately.
dest="$RUNNER_TEMP/partner-original-private"
# BHO137 staging creates this directory with old.zip. Extraction consumes that
# archive and creates original.apk and shell; it must not start from an empty path.
test -d "$dest" && test ! -L "$dest"
test "$(realpath "$dest")" = "$dest"
test -f "$dest/old.zip" && test ! -L "$dest/old.zip"
test "$(sha256sum "$dest/old.zip" | cut -d' ' -f1)" = 104a1652c7ae32f727acfaa232d6cf8536d66774535f66723cd9488d8b07dcf5
test ! -e "$dest/original.apk" && test ! -e "$dest/shell"
for receipt in initial final shell; do
  test -s "$RUNNER_TEMP/app15-reviewed/$receipt/receipt.json"
  test -s "$RUNNER_TEMP/app15-reviewed/$receipt/bun.lock"
done
test -d "$RUNNER_TEMP/apois-vale-runtime-assets/apois-regional"
phase=original-shell-extract
python3 "$GITHUB_WORKSPACE/migration/scripts/hml-navigation/reuse-private-partner-shell.py" extract "$dest"
phase=original-certificate
signer="$ANDROID_SDK_ROOT/build-tools/36.0.0/apksigner"
proof="$RUNNER_TEMP/partner-original-cert-proof.txt"
"$signer" verify --verbose --print-certs "$dest/original.apk" > "$proof"
grep -Fxq 'Verified using v2 scheme (APK Signature Scheme v2): true' "$proof"
grep -Fiq '4a3476b91674301eb066146b6f3b8384d9827ab4bdb287b6f00cbbeab56a33f4' "$proof"
test "$(sha256sum "$dest/original.apk" | cut -d' ' -f1)" = 4e3398f363e8e0eedad40862f9d55ec90c3c514914733c14119970ee1c770640
export APP15_DRIVER_INITIAL_RECEIPT="$RUNNER_TEMP/app15-reviewed/initial/receipt.json"
export APP15_DRIVER_FINAL_RECEIPT="$RUNNER_TEMP/app15-reviewed/final/receipt.json"
export APP15_SHELL_RECEIPT="$RUNNER_TEMP/app15-reviewed/shell/receipt.json"
phase=stage-move
stage="$RUNNER_TEMP/apois-qa307-official"
test ! -e "$stage"
mv "$GITHUB_WORKSPACE/official-qa307" "$stage"
phase=network-fence
for host in tbbzkrfupmqdywnzgnms.supabase.co ptgkwyyolrdgnqketkjj.supabase.co cartografia-hml.apoisbrasil.com.br maps.googleapis.com routes.googleapis.com places.googleapis.com; do
  printf '127.0.0.1 %s\n::1 %s\n' "$host" "$host" | sudo tee -a /etc/hosts >/dev/null
done
phase=web-generator
# The historical migration checkout was verified clean above; overlay only these
# four reviewed files in the ephemeral runner before generating Driver sources.
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/hml-map-migration/RegionalMapSurface.bho308.candidate.tsx")" = 184eb4a851324fae9706b0bf04490afac4f25ffe
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/hml-map-migration/regional-map-model.ts")" = 150e879cb44d5d7a297bbb95752db780182a5146
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/hml-map-migration/apply-driver-regional-renderer-bho300.candidate.mjs")" = d059b86ff973c048d9c8b5630bca824fd32798f3
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/hml-navigation/apply-driver-history-duration.mjs")" = 5deec4ecbdea1d9da1c07aebae7a9eadbe78b8c3
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/hml-navigation/driver-history-duration.ts")" = c4318eaf66288d68260e850032ae4b766563adee
test "$(git hash-object "$GITHUB_WORKSPACE/migration/scripts/hml-navigation/apply-driver-history-duration.mjs")" = db87d5ca0816196eb7bac106415a76e89880a9cc
test "$(git hash-object "$GITHUB_WORKSPACE/migration/scripts/hml-navigation/driver-history-duration.ts")" = c4318eaf66288d68260e850032ae4b766563adee
node --check "$GITHUB_WORKSPACE/scripts/hml-map-migration/apply-driver-regional-renderer-bho300.candidate.mjs"
node --check "$GITHUB_WORKSPACE/scripts/hml-navigation/apply-driver-history-duration.mjs"
cp -- "$GITHUB_WORKSPACE/scripts/hml-map-migration/RegionalMapSurface.bho308.candidate.tsx" "$GITHUB_WORKSPACE/migration/scripts/hml-map-migration/RegionalMapSurface.tsx"
cp -- "$GITHUB_WORKSPACE/scripts/hml-map-migration/regional-map-model.ts" "$GITHUB_WORKSPACE/migration/scripts/hml-map-migration/regional-map-model.ts"
cp -- "$GITHUB_WORKSPACE/scripts/hml-map-migration/apply-driver-regional-renderer-bho300.candidate.mjs" "$GITHUB_WORKSPACE/migration/scripts/hml-map-migration/apply-driver-regional-renderer.mjs"
cp -- "$GITHUB_WORKSPACE/scripts/hml-navigation/apply-driver-history-duration.mjs" "$GITHUB_WORKSPACE/migration/scripts/hml-navigation/apply-driver-history-duration.mjs"
test "$(git -C "$GITHUB_WORKSPACE/migration" diff --name-only | LC_ALL=C sort)" = "$(printf '%s\n' scripts/hml-map-migration/RegionalMapSurface.tsx scripts/hml-map-migration/apply-driver-regional-renderer.mjs scripts/hml-map-migration/regional-map-model.ts scripts/hml-navigation/apply-driver-history-duration.mjs)"
test "$(git hash-object "$GITHUB_WORKSPACE/migration/scripts/hml-map-migration/RegionalMapSurface.tsx")" = 184eb4a851324fae9706b0bf04490afac4f25ffe
test "$(git hash-object "$GITHUB_WORKSPACE/migration/scripts/hml-map-migration/regional-map-model.ts")" = 150e879cb44d5d7a297bbb95752db780182a5146
test "$(git hash-object "$GITHUB_WORKSPACE/migration/scripts/hml-map-migration/apply-driver-regional-renderer.mjs")" = d059b86ff973c048d9c8b5630bca824fd32798f3
test "$(git hash-object "$GITHUB_WORKSPACE/migration/scripts/hml-navigation/apply-driver-history-duration.mjs")" = 5deec4ecbdea1d9da1c07aebae7a9eadbe78b8c3
echo BHO303_REVIEWED_PATCHERS_STAGED >&3
echo BHO300_MAP_OVERLAY_STAGED >&3
node "$GITHUB_WORKSPACE/migration/scripts/hml-navigation/prepare-qa307-official-web.mjs" "$stage" "$GITHUB_WORKSPACE/pinned-navigation-lab/labs/apois-navigation" "$GITHUB_WORKSPACE/migration" "$GITHUB_WORKSPACE/transport"
phase=video-overlay
node --test "$GITHUB_WORKSPACE/scripts/driver-offer-proximity-bho232.test.mjs"
node "$GITHUB_WORKSPACE/scripts/prepare-driver-video-20261207.candidate.mjs" "$stage"
# BHO300: execute the reviewed navigation patch before the UX patch, exactly once.
# dependencies/typecheck. Do not modify the historical official emission recipe.
phase=refinement-overlay
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/apply-driver-refinement-bho295.candidate.mjs")" = e2ae5310e6ceb54809da90cba4157f45bbf1ecf1
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/driver-hud-refinement-bho293.candidate.mjs")" = 7a16de632fa97d696eddaef24b36053a374eb3fb
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/apply-driver-confirmation-bho297.candidate.mjs")" = 4d02460d33b94875572202a67e2c5a533995b290
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/apply-driver-ux-bho300.candidate.mjs")" = 3c46536dc16e0f1430f2b014f61cbdff167faf14
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/insert-driver-refinement-bho300.py")" = faac5ce4df0c3e96fad4f9b59ba85d29c3a267fb
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/apply-driver-offline-guidance-bho400.candidate.mjs")" = 9f08c58f41c0eba96fdb94edeee15442ff76858b
node --check "$GITHUB_WORKSPACE/scripts/apply-driver-offline-guidance-bho400.candidate.mjs"
node "$GITHUB_WORKSPACE/scripts/apply-driver-offline-guidance-bho400.candidate.mjs" --self-test >&3
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/apply-driver-tracking-bho401.candidate.mjs")" = 188e388b1dd6aa96536d7bd75b0292be8e9b8b05
node --check "$GITHUB_WORKSPACE/scripts/apply-driver-tracking-bho401.candidate.mjs"
node "$GITHUB_WORKSPACE/scripts/apply-driver-tracking-bho401.candidate.mjs" --self-test >&3
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/apply-driver-camera-bho402.candidate.mjs")" = 587e8f662a6a67272c2ba9798cd9e452a1bdeba5
node --check "$GITHUB_WORKSPACE/scripts/apply-driver-camera-bho402.candidate.mjs"
node "$GITHUB_WORKSPACE/scripts/apply-driver-camera-bho402.candidate.mjs" --self-test >&3
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/apply-driver-menu-bho381.candidate.mjs")" = f952fb504d89d15bcf7ff768facfa14bd592db69
node --check "$GITHUB_WORKSPACE/scripts/apply-driver-menu-bho381.candidate.mjs"
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/driver-menu-bho383.test.mjs")" = da737c46fee3f472f5c55bc395549dc1c8a9f563
node --test "$GITHUB_WORKSPACE/scripts/driver-menu-bho383.test.mjs"
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/apply-driver-video-polish-bho419.candidate.mjs")" = 1d8e375614b7a63099a56c220a4ca2d961e4dfff
node --check "$GITHUB_WORKSPACE/scripts/apply-driver-video-polish-bho419.candidate.mjs"
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/driver-video-polish-bho419.test.mjs")" = 6de3197c92d47008f668d28f05dd4d30838aa078
node --test "$GITHUB_WORKSPACE/scripts/driver-video-polish-bho419.test.mjs"
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/apply-driver-history-address-bho420.candidate.mjs")" = 5bcae5e817711f33ffb0a95496328b3c4d8de87a
node --check "$GITHUB_WORKSPACE/scripts/apply-driver-history-address-bho420.candidate.mjs"
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/driver-history-address-bho420.test.mjs")" = 191b78fef3dae9acd572d8aded19ab7f8017f6b7
node --test "$GITHUB_WORKSPACE/scripts/driver-history-address-bho420.test.mjs"
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/driver-watchdog-bho421.mjs")" = df1f87a4ade29ca7d42ec7ef61c879d3095865e3
node --check "$GITHUB_WORKSPACE/scripts/driver-watchdog-bho421.mjs"
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/driver-watchdog-bho421.d.mts")" = 76119269fdf5f5fa6e753bdd2f31693e15b1b35e
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/apply-driver-watchdog-bho421.candidate.mjs")" = 09b379eb225beeec476a626e7bf01d2b571368db
node --check "$GITHUB_WORKSPACE/scripts/apply-driver-watchdog-bho421.candidate.mjs"
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/driver-watchdog-bho421.test.mjs")" = 18f2a12bcc5ed5fbd78be8abc015e4ce3f653cb6
node --test "$GITHUB_WORKSPACE/scripts/driver-watchdog-bho421.test.mjs"
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/driver-watchdog-lifecycle-bho422.test.mjs")" = c8fa1674a9c025561d2cd9519d7f44ebb688cc1b
node --test "$GITHUB_WORKSPACE/scripts/driver-watchdog-lifecycle-bho422.test.mjs"
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/driver-idle-zoom-bho423.mjs")" = aaebea22a25ab7943fb93f5ebc1a8acd1d2cd2da
node --check "$GITHUB_WORKSPACE/scripts/driver-idle-zoom-bho423.mjs"
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/driver-idle-zoom-bho423.d.mts")" = 40f9e43a1f4b083936d7edd6392b09928934f507
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/apply-driver-idle-zoom-bho423.candidate.mjs")" = 839514b2a441a6dfec3739a77dbdeb32fe0d2845
node --check "$GITHUB_WORKSPACE/scripts/apply-driver-idle-zoom-bho423.candidate.mjs"
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/driver-idle-zoom-bho423.test.mjs")" = acfd6a961a5508e53d128d97f6b2cfd101208058
node --test "$GITHUB_WORKSPACE/scripts/driver-idle-zoom-bho423.test.mjs"
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/driver-photo-preview-bho423.mjs")" = 5fcec9dd5c894becfba108631a93f8073d029765
node --check "$GITHUB_WORKSPACE/scripts/driver-photo-preview-bho423.mjs"
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/driver-photo-preview-bho423.d.mts")" = bf91c560f0cfc45724e2fb98f5679e5b3cd896d0
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/apply-driver-photo-preview-bho423.candidate.mjs")" = 3cee4ede7bac3d7025629392679fff2703742f3d
node --check "$GITHUB_WORKSPACE/scripts/apply-driver-photo-preview-bho423.candidate.mjs"
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/driver-photo-preview-bho423.test.mjs")" = 4bb8ce99ecdde451b49315594916cc943f69438f
node --test "$GITHUB_WORKSPACE/scripts/driver-photo-preview-bho423.test.mjs"
node --check "$GITHUB_WORKSPACE/scripts/apply-driver-refinement-bho295.candidate.mjs"
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/driver-guidance-recovery-bho366.test.mjs")" = 3502d1446955473e8c2006a5615161ef2d48d200
node --test "$GITHUB_WORKSPACE/scripts/driver-guidance-recovery-bho366.test.mjs"
node --check "$GITHUB_WORKSPACE/scripts/driver-hud-refinement-bho293.candidate.mjs"
node --check "$GITHUB_WORKSPACE/scripts/apply-driver-confirmation-bho297.candidate.mjs"
node --check "$GITHUB_WORKSPACE/scripts/apply-driver-ux-bho300.candidate.mjs"
node "$GITHUB_WORKSPACE/scripts/apply-driver-ux-bho300.candidate.mjs" --vehicle-self-test
python3 -B "$GITHUB_WORKSPACE/scripts/insert-driver-refinement-bho300.py" --self-test
python3 -B "$GITHUB_WORKSPACE/scripts/insert-driver-refinement-bho300.py" "$stage/.apois-qa307-vps-web.sh" "$GITHUB_WORKSPACE"

# Reuse only the exact tested transformation, not its QA-only entrypoint.
phase=maps-requirement-removal
export BHO219_STAGE="$stage"
node --input-type=module - <<'JS'
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const stage=realpathSync(process.env.BHO219_STAGE);
assert.equal(stage,join(realpathSync(process.env.RUNNER_TEMP),'apois-qa307-official'));
const helper=join(process.env.GITHUB_WORKSPACE,'scripts/driver-no-google-maps-key-bho218.candidate.mjs');
const raw=readFileSync(helper);
assert.equal(createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex'),'30b96bf37fd3aaab7c0094ef5ceece71a34ff756');
const {removeLegacyMapsRequirement}=await import(pathToFileURL(helper).href);
const p=join(stage,'.apois-qa307-vps-web.sh'),st=lstatSync(p);
assert.ok(st.isFile()&&!st.isSymbolicLink()&&st.size<=1024*1024);
writeFileSync(p,removeLegacyMapsRequirement(readFileSync(p,'utf8')));
JS
unset BHO219_STAGE
cd "$stage"
phase=web-script-syntax
bash -n .apois-qa307-vps-web.sh
phase=web-build
# BHO301: add a numeric-only DEBUG line marker to the disposable generated shell.
# This identifies the failing build-script line without publishing commands or compiler output.
python3 -B - "$stage/.apois-qa307-vps-web.sh" <<'PY'
import pathlib,sys
p=pathlib.Path(sys.argv[1])
s=p.read_text()
needle='set -euo pipefail\n'
assert s.count(needle)==1 and s.startswith('#!/usr/bin/env bash\n')
s=s.replace(needle,needle+'trap \'printf "BHO300_WEB_LINE=%s\\\\n" "$LINENO"\' DEBUG\n',1)
p.write_text(s)
PY
bash -n .apois-qa307-vps-web.sh
bash .apois-qa307-vps-web.sh
phase=web-output-validation
grep -Fxq 'VITE_GOOGLE_MAPS_API_KEY=' .work/partner-motorista/.env.mobile.local
grep -Fxq 'VITE_APOIS_GOOGLE_MAPS_BROWSER_KEY=' .work/partner-motorista/.env.mobile.local
if grep -R -Eq 'AIza[0-9A-Za-z_-]{35}' .work/partner-motorista/dist/client/assets; then exit 1; else test "$?" = 1; fi
test ! -d .work/partner-entregador/dist
test ! -d .work/partner-entregador/.output
phase=refinement-contract
root=.work/partner-motorista
python3 -B - "$root" <<'BHO381PY'
import pathlib,sys
root=pathlib.Path(sys.argv[1])
route=(root/"src/routes/motorista.app.tsx").read_text()
menu=(root/"src/components/DriverSideMenu.tsx").read_text()
css=(root/"src/styles.css").read_text()
assert route.count('data-apois-driver-availability-bho381="true"')==1
assert route.count('onClick={toggleOnline}')==1
a=route.index('data-apois-driver-availability-bho381="true"');b=route.index('</button>',a)
assert 'aria-checked={online}' in route[a:b] and 'disabled={(!online&&!!effectiveStatusBlock)||gpsStatus==="loading"}' in route[a:b]
assert '!active && !incoming && !ratingRide' in route[max(0,a-100):a]
a=route.index('homeControls=');b=route.index('</div>:null}',a)
assert 'onClick={toggleOnline}' not in route[a:b] and 'effectiveStatusBlock' in route[a:b] and '<IdleBottomPanel' in route[a:b]
assert 'data-apois-driver-search-footer' in route and 'ApoisDriverSearchStatus' in route
assert menu.count('data-apois-driver-menu-group-bho381')==3
assert menu.count('openOperationalTool("calls")')==1 and menu.count('openOperationalTool("status")')==1
for label in ('Operação','Conta e aplicativo','Segurança e suporte','Ganhos'):
    assert label in menu
for marker in ('data-apois-driver-sidebar-profile-v3','profile?.rating','profile?.total_ratings','handleSwitchPartnerProfile','onLogout','onOpenChange={onOpenChange}'):
    assert marker in menu
assert menu.count('{homeControls}')==1 and menu.index('data-apois-driver-sidebar-profile-v3')<menu.index('{homeControls}')
assert 'APOIS_DRIVER_MENU_BHO381' in css
print("BHO381_SOURCE_MENU_MAP_SWITCH_CONTRACT_OK")
BHO381PY
grep -Fq 'APOIS_DRIVER_HUD_BHO293' "$root/src/styles.css"
grep -Fq 'pickupAtSamePoint' "$root/src/routes/motorista.app.tsx"
grep -Fq 'APOIS_BHO400_LOCAL_GUIDANCE' "$root/src/routes/motorista.app.tsx"
grep -Fq 'APOIS_BHO401_TRACKING' "$root/src/routes/motorista.app.tsx"
grep -Fq 'APOIS_BHO402_CAMERA' "$root/src/routes/motorista.app.tsx"
grep -Fq 'bho402CourseRef.current' "$root/src/routes/motorista.app.tsx"
grep -Fq 'acceptWatchFix(nativePosition)' "$root/src/routes/motorista.app.tsx"
grep -Fq 'APOIS_BHO421_WATCHDOG' "$root/src/routes/motorista.app.tsx"
grep -Fq 'createSharedWatchdog' "$root/src/routes/motorista.app.tsx"
grep -Fq 'bho422StopRef.current' "$root/src/routes/motorista.app.tsx"
grep -Fq 'startWatch(true);' "$root/src/routes/motorista.app.tsx"
grep -Fq 'supabase.auth.onAuthStateChange' "$root/src/routes/motorista.app.tsx"
echo BHO422_SHARED_WATCHDOG_SOURCE_CONTRACT_OK >&3
grep -Fq 'APOIS_BHO423_IDLE_ZOOM' "$root/src/routes/motorista.app.tsx"
grep -Fq 'bho423Zoom.save(userId,map.getZoom(),Date.now())' "$root/src/routes/motorista.app.tsx"
grep -Fq 'APOIS_BHO423_PHOTO_PREVIEW' "$root/src/components/ProfilePhotoUploader.tsx"
grep -Fq 'if(ready)setPreview(signedUrl)' "$root/src/components/ProfilePhotoUploader.tsx"
grep -Fq '<ProfilePhotoUploader key={userId} userId={userId}' "$root/src/routes/motorista.perfil.tsx"
echo BHO423_IDLE_ZOOM_AND_PHOTO_SOURCE_CONTRACT_OK >&3
grep -Fq 'headingKnown' "$root/src/components/maps/regional-map-model.ts"
grep -Fq 'headingKnown' "$root/src/components/maps/RegionalMapSurface.tsx"
grep -Fq 'APOIS_BHO414_VEHICLE_VISIBLE_WITHOUT_COURSE' "$root/src/components/maps/RegionalMapSurface.tsx"
grep -Fq 'if(!point?.vehicle){' "$root/src/components/maps/RegionalMapSurface.tsx"
if grep -Fq 'if(!point?.vehicle||' "$root/src/components/maps/RegionalMapSurface.tsx"; then exit 1; fi
grep -Fq 'bho414PresentVehicle(owner.marker,point,lngLat(point));' "$root/src/components/maps/RegionalMapSurface.tsx"
echo BHO414_VEHICLE_VISIBILITY_SOURCE_CONTRACT_OK >&3
echo BHO402_SOURCE_TRACKING_CONTRACT_OK_NO_APK >&3
grep -Fq 'roadPreviewKey.current!==routeRequestKey' "$root/src/routes/motorista.app.tsx"
grep -Fq 'onConfirm={submitPin}' "$root/src/routes/motorista.app.tsx"
grep -Fq 'onConfirm={handleComplete}' "$root/src/routes/motorista.app.tsx"
grep -Fq 'function confirmMotoristaAction' "$root/src/routes/motorista.app.tsx"
grep -Fq 'data-apois-contextual-passenger-contact' "$root/src/routes/motorista.app.tsx"
grep -Fq 'data-apois-navigation-redundant-control' "$root/src/routes/motorista.app.tsx"
grep -Fq 'Mais opções' "$root/src/routes/motorista.app.tsx"
grep -Fq 'driverVehicleSvg' "$root/src/components/maps/RegionalMapSurface.tsx"
grep -Fq 'dataset.apoisVehicleMarker' "$root/src/components/maps/RegionalMapSurface.tsx"
grep -Fq 'vehicle?:RegionalVehicleKind' "$root/src/components/maps/regional-map-model.ts"
python3 -B - "$root/src/routes/motorista.app.tsx" <<'PY'
import pathlib,sys
s=pathlib.Path(sys.argv[1]).read_text()
a=s.index("function ActiveTripNavOverlay(");b=s.index("\n}\n",a);trip=s[a:b]
assert "passenger?.name" not in trip and "passenger?.avatar_url" not in trip and "ride.destination_name" not in trip
assert "data-apois-contextual-passenger-contact" in trip and "passenger?.phone" in trip
p=s.index("function PickupNavOverlay(");q=s.index("function CircleAction(",p);pickup=s[p:q]
assert "Mais opções" in pickup and "Cancelar corrida" in pickup and 'aria-label="Cancelar corrida"' not in pickup
assert "confirmMotoristaAction" in pickup
for handler,label in [("onShowRoute","Ver rota"),("onRecenter","Seguir")]:
 i=s.index("onClick={"+handler+"}");o=s.rfind("<button",0,i);e=s.index(">",i)
 opening=s[o:e+1]
 assert "data-apois-navigation-redundant-control" in opening and "hidden" in opening
 assert label.lower() in s[o:s.index("</button>",e)].lower()
assert "Tentar rota</button>" not in s and "onRetryRoute" not in s
assert 'navigationProfile==="auto"?"car":navigationProfile==="motorcycle"?"motorcycle":undefined' in s
assert "window.confirm(" not in s
PY
test -z "$(find .work -name '*.apk' -print -quit)"
echo BHO300_DRIVER_REFINEMENT_TYPECHECK_WEB_OK_NO_APK >&3
phase=preserved-module-copy
mkdir -p .work/partner-entregador/.output/public
cp -a "$RUNNER_TEMP/partner-original-private/shell/modules/entregador/." .work/partner-entregador/.output/public/
phase=shell-build
node superapp/partner-shell/build.mjs
phase=shell-restore
python3 "$GITHUB_WORKSPACE/migration/scripts/hml-navigation/reuse-private-partner-shell.py" restore "$RUNNER_TEMP/partner-original-private" superapp/partner-shell/dist
phase=shell-validation
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/verify-driver-hud-geometry-bho324.candidate.py")" = 2b207b840ac5d7be61bd3aacd152380839fd6603
python3 -B "$GITHUB_WORKSPACE/scripts/verify-driver-hud-geometry-bho324.candidate.py" --install-compat superapp/partner-shell/dist/modules/motorista >&3
node scripts/qa/verify-partner-static-assets-v1.mjs superapp/partner-shell/dist
test "$VITE_APOIS_DRIVER_NAVIGATION_PILOT" = 0
grep -R -Fq 'data-apois-regional-provider' superapp/partner-shell/dist/modules/motorista
for marker in data-apois-driver-availability-bho381 data-apois-driver-menu-bho381 data-apois-driver-menu-group-bho381 data-apois-driver-empty-notice-bho419 data-apois-driver-stats-bho419 apois-bho419-stat-label; do
  grep -R -Fq -- "$marker" superapp/partner-shell/dist/modules/motorista
done
echo BHO381_COMPILED_MENU_MARKERS_OK_NOT_PHYSICAL_APPROVAL >&3
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/verify-refined-driver-bho308.candidate.py")" = 6c8bee98924cc244e3af797658a3ad4fbb7e2684
python3 -B "$GITHUB_WORKSPACE/scripts/verify-refined-driver-bho308.candidate.py" superapp/partner-shell/dist/modules/motorista
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/verify-driver-hud-geometry-bho324.candidate.py")" = 2b207b840ac5d7be61bd3aacd152380839fd6603
test "$(git hash-object "$GITHUB_WORKSPACE/build-center/scripts/verify-final-driver-corrections-bho349.candidate.py")" = 7f13977050a6de0e473bdc8dad171833b0984e3e
python3 -B "$GITHUB_WORKSPACE/build-center/scripts/verify-final-driver-corrections-bho349.candidate.py" --self-test >&3 2>&3
python3 -B "$GITHUB_WORKSPACE/build-center/scripts/verify-final-driver-corrections-bho349.candidate.py" --web superapp/partner-shell/dist/modules/motorista >&3
python3 -B "$GITHUB_WORKSPACE/scripts/verify-driver-hud-geometry-bho324.candidate.py" superapp/partner-shell/dist/modules/motorista >&3
echo BHO324_COMPILED_HUD_GEOMETRY_OK >&3
echo EXACT_ORIGINAL_NON_DRIVER_WEB_ASSETS_REUSED
cd superapp/partner-shell
# BHO318 targeted compiled-web and original shell custody check. No native
# rebuild, APK packaging, reservation, signing, artifact or deployment.
phase=refined-session-contract
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/verify-refined-private-shell-bho318.candidate.py")" = 9a65bb3d52ed79d584ca29d7d748cb668b111efc
python3 -B "$GITHUB_WORKSPACE/scripts/verify-refined-private-shell-bho318.candidate.py" --web "$stage/superapp/partner-shell/dist/modules/motorista"
test -z "$(find "$stage" -name '*.apk' -print -quit)"
echo BHO318_REAL_WEB_SESSION_AND_ORIGINAL_SHELL_OK_NO_APK >&3
