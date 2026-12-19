#!/usr/bin/env bash
# BHO307 — inactive candidate for a future separately authorized refined Driver emission.
# Does not modify or execute the compile-only fixture entrypoint.
# Requires authenticated, independently reviewed immutable allocation receipt.
# No workflow activation, reservation, private signing key, or APK publication.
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
# Only an official, read-only verified receipt may supply the new version.
test -n "${APOIS_DRIVER_REQUEST:-}"
test -n "${APOIS_DRIVER_JOURNAL_SHA256:-}"
python3 -B - <<'PY'
import json, os, pathlib, re, hashlib, stat
p=pathlib.Path(os.environ["RUNNER_TEMP"])/"official-driver-allocation.json"
assert p.is_file() and not p.is_symlink() and p.stat().st_size<=16384
assert stat.S_IMODE(p.stat().st_mode)&0o077==0
a=json.loads(p.read_bytes())
assert set(a)=={"schema","scope","request","version_code","version_name","source_commit","executor_commit","journal_sha256","claim_sha256"}
assert a["schema"]==1 and a["scope"]=="official-driver-hml-allocation-verified"
assert a["source_commit"]=="ad2a09d8ec9d80d5012db5a4c57b9561f77222a4"
assert a["executor_commit"]==os.environ["GITHUB_SHA"]
assert a["request"]==os.environ["APOIS_DRIVER_REQUEST"] and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,99}",a["request"])
assert type(a["version_code"]) is int and 14035<a["version_code"]<=2100000000
assert str(a["version_code"])==os.environ["PARTNER_VERSION_CODE"]
assert a["version_name"]==os.environ["PARTNER_VERSION_NAME"] and len(a["version_name"])<=64 and re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*)?",a["version_name"])
assert a["journal_sha256"]==os.environ["APOIS_DRIVER_JOURNAL_SHA256"]
assert all(re.fullmatch(r"[a-f0-9]{64}",a[k]) for k in ("journal_sha256","claim_sha256"))
PY
# Proof file is a handoff from the future authenticated journal verifier.
# Never synthesize it, bypass the verifier, or use this candidate standalone.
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
trap 'rc=$?; printf "BHO278_ASSEMBLY_ERROR phase=%s line=%d exit=%d\n" "$phase" "$LINENO" "$rc" >&3' ERR
trap 'rc=$?; rm -f -- "$log"; if [ "$rc" -ne 0 ]; then printf "BHO278_ASSEMBLY_FAILED_NO_PUBLISHED_APK phase=%s\n" "$phase" >&3; fi' EXIT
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
test "${VITE_APOIS_MONTHLY_PAY_ENABLED:-}" = false
node "$RUNNER_TEMP/bho447-private/apply-driver-web-gps-resume-bho908.candidate.mjs" --self-test >&3
python3 -I -B "$RUNNER_TEMP/bho447-private/insert-driver-contract-bho908.release.py" --self-test >&3
python3 -I -B "$RUNNER_TEMP/bho447-private/insert-driver-contract-bho908.release.py" "$stage/.apois-qa307-vps-web.sh"
python3 -I -B - "$stage/.apois-qa307-vps-web.sh" <<'PAY609PY'
import os,pathlib,sys
p=pathlib.Path(sys.argv[1])
temp=pathlib.Path(os.environ['RUNNER_TEMP'])
assert p==temp/'apois-qa307-official'/'.apois-qa307-vps-web.sh' and p.is_file() and not p.is_symlink() and p.resolve()==p
src=p.read_text()
pair='echo BHO300_STEP_TYPECHECK\nbun run typecheck\necho BHO300_STEP_WEB_BUILD\nnpm run build:motorista\n'
pre='export VITE_APOIS_MONTHLY_PAY_ENABLED=false\nnode "$RUNNER_TEMP/pay609-private/prepare-pay630-official-hml.mjs" "$MOTORISTA" >&3\n'
assert 'prepare-pay630-official-hml.mjs' not in src and src.count(pair)==2 and src.count('bun run typecheck')==2 and src.count('npm run build:motorista')==2, 'PAY609R_FINAL_ANCHOR_REJECTED'
a,b=src.index(pair),src.rindex(pair)
anchors=['APP15_DRIVER_INITIAL_RECEIPT','apply-driver-session-continuity.mjs','apply-driver-finish-composition-bho535.candidate.mjs','APP15_DRIVER_FINAL_RECEIPT','QA307_DRIVER_RENDERER_AND_CONFIRMED_BRIDGE_TOGETHER']
assert all(src.count(x)==1 for x in anchors), 'PAY609R_FINAL_ANCHOR_REJECTED'
i,j,k,l,m=map(src.index,anchors)
assert i<a<j<k<l<b<m and src.index('apply-driver-sonner-region-bho886.candidate.mjs')<b, 'PAY609R_FINAL_ORDER_REJECTED'
assert src[l:b]=='APP15_DRIVER_FINAL_RECEIPT:?reviewed final lock required}"\n' and src[b+len(pair):].startswith('grep -R -Fq "data-apois-regional-provider" dist/client/assets\n'), 'PAY609R_FINAL_ANCHOR_REJECTED'
pos=b+len('echo BHO300_STEP_TYPECHECK\n')
out=src[:pos]+pre+src[pos:]
assert out[:pos]==src[:pos] and out.count('prepare-pay630-official-hml.mjs')==1 and out.replace(pre,'')==src, 'PAY609R_HISTORICAL_BUILD_REJECTED'
p.write_text(out)
print('PAY609R_FINAL_ANCHOR_OK',flush=True)
PAY609PY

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
python3 -I -B - .work/partner-motorista/dist/client <<'PAY630SCAN'
import pathlib,sys
import re
deny=re.compile(rb'pay-hml\.apoisbrasil\.com\.br|(?:APP_USR|TEST)-[0-9]{6,}-[A-Za-z0-9-]{10,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{12,}|-----BEGIN (?:RSA |EC |ENCRYPTED )?PRIVATE KEY-----',re.I)
root=pathlib.Path(sys.argv[1]); assert root.is_dir() and not root.is_symlink()
files=[p for p in root.rglob('*') if p.is_file()]
assert files and all(not p.is_symlink() and p.stat().st_size<=64*1024*1024 for p in files), 'PAY630_WEB_INVENTORY'
assert not any(deny.search(p.read_bytes()) for p in files), 'PAY630_WEB_FINANCIAL_MARKER_REJECTED'
print('PAY630_WEB_DORMANT_MARKER_SCAN_OK')
PAY630SCAN
grep -Fxq 'VITE_GOOGLE_MAPS_API_KEY=' .work/partner-motorista/.env.mobile.local
grep -Fxq 'VITE_APOIS_GOOGLE_MAPS_BROWSER_KEY=' .work/partner-motorista/.env.mobile.local
if grep -R -Eq 'AIza[0-9A-Za-z_-]{35}' .work/partner-motorista/dist/client/assets; then exit 1; else test "$?" = 1; fi
test ! -d .work/partner-entregador/dist
test ! -d .work/partner-entregador/.output
phase=refinement-contract
root=.work/partner-motorista
if grep -R -Eq "apois\.qa\.bho(853|876)" "$root/src" "$root/dist/client/assets"; then exit 1; else test "$?" = 1; fi
grep -Fq APOIS_BHO878_WEB_GPS_RESUME "$root/src/routes/motorista.app.tsx"
grep -Fq APOIS_BHO806_LIVE_APPEARANCE "$root/src/components/maps/RegionalMapSurface.tsx"
grep -R -Fq "APOIS Night" "$root/dist/client/assets"
grep -R -Fq "APOIS Classic" "$root/dist/client/assets"
grep -R -Fq "APOIS Drive" "$root/dist/client/assets"
grep -R -Fq "APOIS Rural" "$root/dist/client/assets"
grep -Fq data-apois-driver-clear-parent "$root/src/routes/motorista.app.tsx"
grep -Fq data-apois-driver-inline-pin "$root/src/components/ApoisPickupPin.tsx"
echo BHO908_RELEASE_SOURCE_WITHOUT_QA_PROBES_OK >&3
grep -Fq APOIS_BHO492_CONFIRMED_ARRIVAL "$root/src/routes/motorista.app.tsx"
grep -Fq APOIS_BHO492_CONFIRMED_ARRIVAL "$root/src/lib/driver-road-guidance.ts"
grep -Fq driver_report_stop_position "$root/src/routes/motorista.app.tsx"
grep -Fq recoverPendingDriverFinishes "$root/src/routes/motorista.app.tsx"
grep -Fq driver_finish_operation_status "$root/src/lib/driverRideLifecycle.mobile.ts"
grep -Fq ratingInFlight535 "$root/src/routes/motorista.app.tsx"
echo BHO566_OFFICIAL_REVIEWED_DRIVER_SOURCE_CONTRACT_OK >&3
grep -Fq APOIS_BHO537_VISUAL_MOTION "$root/src/components/maps/RegionalMapSurface.tsx"
grep -Fq APOIS_BHO538_IDLE_COURSE "$root/src/routes/motorista.app.tsx"
grep -Fq APOIS_BHO539_ACTIVE_CAMERA "$root/src/routes/motorista.app.tsx"
grep -Fq APOIS_BHO540_VISUAL_PRECISION "$root/src/routes/motorista.app.tsx"
grep -Fq APOIS_BHO541_MAP_CONTINUITY "$root/src/components/maps/RegionalMapSurface.tsx"
grep -Fq APOIS_BHO543_SCENE_SESSION_SCOPE "$root/src/components/maps/RegionalMapSurface.tsx"
grep -Fq APOIS_BHO543_SCENE_TEARDOWN "$root/src/components/maps/RegionalMapSurface.tsx"
grep -Fq APOIS_BHO542_CARTOGRAPHIC_HIERARCHY "$root/src/components/maps/RegionalMapSurface.tsx"
grep -Fq APOIS_BHO544_ROAD_CUE "$root/src/routes/motorista.app.tsx"
grep -Fq APOIS_BHO544_ROAD_CUE "$root/src/lib/driver-road-guidance.ts"
echo BHO571_REVIEWED_NAVIGATION_SOURCE_CONTRACT_OK >&3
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
echo BHO407_OFFICIAL_TRACKING_SOURCE_CONTRACT_OK >&3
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
header='{!active && !incoming && !ratingRide && (<div data-apois-driver-clear-idle-header="v1">'
assert route.count(header)==1, "BHO825_HEADER_GUARD"
h=route.index(header); end=route.index('</div>)}',h)
assert h<a<b<end, "BHO825_HEADER_SCOPE"
assert route[h:end].count('data-apois-driver-idle-menu="true"')==1 and route[h:end].count('data-apois-driver-availability-bho381="true"')==1 and route[h:end].count('onClick={toggleOnline}')==1, "BHO825_HEADER_ACTIONS"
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
phase=preserved-module-copy
mkdir -p .work/partner-entregador/.output/public
cp -a "$RUNNER_TEMP/partner-original-private/shell/modules/entregador/." .work/partner-entregador/.output/public/
phase=shell-build
node superapp/partner-shell/build.mjs
phase=shell-restore
python3 "$GITHUB_WORKSPACE/migration/scripts/hml-navigation/reuse-private-partner-shell.py" restore "$RUNNER_TEMP/partner-original-private" superapp/partner-shell/dist
phase=shell-validation
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/verify-driver-hud-geometry-bho324.candidate.py")" = 9e1bcaee8e5417b3d894dbad749b91477d9994d7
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
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/verify-refined-private-shell-bho318.candidate.py")" = 9a65bb3d52ed79d584ca29d7d748cb668b111efc
python3 -B "$GITHUB_WORKSPACE/scripts/verify-refined-private-shell-bho318.candidate.py" --web superapp/partner-shell/dist/modules/motorista
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/verify-driver-hud-geometry-bho324.candidate.py")" = 9e1bcaee8e5417b3d894dbad749b91477d9994d7
test "$(git hash-object "$GITHUB_WORKSPACE/build-center/scripts/verify-final-driver-corrections-bho349.candidate.py")" = 7f13977050a6de0e473bdc8dad171833b0984e3e
python3 -B "$GITHUB_WORKSPACE/build-center/scripts/verify-final-driver-corrections-bho349.candidate.py" --self-test >&3 2>&3
python3 -B "$GITHUB_WORKSPACE/build-center/scripts/verify-final-driver-corrections-bho349.candidate.py" --web superapp/partner-shell/dist/modules/motorista >&3
python3 -B "$GITHUB_WORKSPACE/scripts/verify-driver-hud-geometry-bho324.candidate.py" superapp/partner-shell/dist/modules/motorista >&3
echo BHO324_COMPILED_HUD_GEOMETRY_OK >&3
echo BHO319_WEB_SESSION_PRECHECK_OK >&3
echo EXACT_ORIGINAL_NON_DRIVER_WEB_ASSETS_REUSED
cd superapp/partner-shell
phase=shell-dependency-install
node "$GITHUB_WORKSPACE/scripts/driver-app15-lock.candidate.mjs" install-reviewed shell "$PWD" "${APP15_SHELL_RECEIPT:?reviewed shell lock required}"
phase=capacitor-add
bunx --no-install cap add android
phase=capacitor-sync
bunx --no-install cap sync android
cd ../..
phase=native-config
node scripts/configure-partner-android.mjs
phase=native-launcher
node scripts/install-partner-launcher.mjs
phase=native-splash
node scripts/install-partner-splash.mjs
phase=native-plugins
node scripts/install-partner-native-qa280.mjs
phase=native-navigation-overlay
node "$GITHUB_WORKSPACE/migration/scripts/hml-navigation/prepare-qa307-official-shell.mjs" "$stage" "$GITHUB_WORKSPACE/pinned-navigation-lab/labs/apois-navigation" "$RUNNER_TEMP/apois-vale-runtime-assets/apois-regional" --compile-enabled
phase=bho543-native-source-compose
test "$(realpath "$stage")" = "$stage"
j="$stage/superapp/partner-shell/android/app/src/main/java/br/com/apois/parceiro"
inputs="$RUNNER_TEMP/bho447-private"
test -d "$j" && test ! -L "$j" && test "$(realpath "$j")" = "$j"
test -f "$j/MainActivity.java" && test ! -L "$j/MainActivity.java"
main_before="$(sha256sum "$j/MainActivity.java" | cut -d' ' -f1)"
for name in OfflineInstallationWire OfflineInstallationKeyStore; do
  test -f "$inputs/$name.java" && test ! -L "$inputs/$name.java"
  test ! -e "$j/$name.java" && test ! -L "$j/$name.java"
  grep -Fxq 'package br.com.apois.parceiro;' "$inputs/$name.java"
  ! grep -Eq '@(CapacitorPlugin|PluginMethod)|addJavascriptInterface|registerPlugin\(' "$inputs/$name.java"
  install -m 600 -- "$inputs/$name.java" "$j/$name.java"
  cmp -s "$inputs/$name.java" "$j/$name.java"
done
test "$(sha256sum "$j/MainActivity.java" | cut -d' ' -f1)" = "$main_before"
! grep -Eq 'OfflineInstallation(Wire|KeyStore)' "$j/MainActivity.java"
echo BHO543_NATIVE_SOURCE_COMPOSED_NO_PLUGIN >&3
phase=bho979-native-generation
test "$(git hash-object "$inputs/apply-driver-location-generation-bho979.candidate.mjs")" = 175d1e1437a47d7b42547e9349519f6dd69955a6
env -i PATH="$PATH" RUNNER_TEMP="$RUNNER_TEMP" GITHUB_ACTIONS="$GITHUB_ACTIONS" RUNNER_ENVIRONMENT="$RUNNER_ENVIRONMENT" GITHUB_REPOSITORY="$GITHUB_REPOSITORY" GITHUB_REF="$GITHUB_REF" GITHUB_RUN_ATTEMPT="$GITHUB_RUN_ATTEMPT" node "$inputs/apply-driver-location-generation-bho979.candidate.mjs" "$stage"
echo BHO979_DRIVER_GENERATION_COMPOSED >&3
unset FIREBASE_PARTNER_GOOGLE_SERVICES_JSON_BASE64
phase=release-preflight
# Apply the exact reserved version to the already composed original Android host.
export APOIS_DRIVER_ANDROID_ROOT="$stage/superapp/partner-shell/android"
python3 -B - <<'PY'
import os,pathlib,re
p=pathlib.Path(os.environ["APOIS_DRIVER_ANDROID_ROOT"])/"app/build.gradle"
s=p.read_text()
s,n=re.subn(r'(versionCode\s+)\d+',lambda m:m[1]+os.environ["PARTNER_VERSION_CODE"],s)
assert n==1
s,n=re.subn(r'(versionName\s+)"[^"]*"',lambda m:m[1]+'"'+os.environ["PARTNER_VERSION_NAME"]+'"',s)
assert n==1
p.write_text(s)
PY
test "$(git hash-object "$GITHUB_WORKSPACE/build-center/scripts/android-unsigned-driver.candidate.init.gradle")" = bdd5e9bde7c97da7b97fe3a6844a2d174a0eb0fe
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/driver-release-bho1093.init.gradle")" = 87fd99b91c923774ed4187bedd8d351026a08eca
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/verify-driver-release-bho1093.py")" = 85fafc3bbc58e8df80f47f268f5e6d0e762acd64
phase=native-gradle
native_log=$(mktemp "$RUNNER_TEMP/apois-native-gradle.XXXXXXXX")
if gradle -I "$GITHUB_WORKSPACE/build-center/scripts/android-unsigned-driver.candidate.init.gradle" -I "$GITHUB_WORKSPACE/scripts/driver-release-bho1093.init.gradle" -p "$APOIS_DRIVER_ANDROID_ROOT" :app:checkReleaseAarMetadata :app:processReleaseMainManifest :app:processReleaseManifest :app:compileReleaseJavaWithJavac :navigation-probe:testReleaseUnitTest :app:mergeReleaseAssets --no-daemon --stacktrace --console=plain >"$native_log" 2>&1; then
  rm -f -- "$native_log"
  echo BHO956_NATIVE_GRADLE_OK >&3
else
  rc=$?
  python3 -I "$GITHUB_WORKSPACE/scripts/diagnose-driver-gradle-bho956.py" "$native_log" >&3
  rm -f -- "$native_log"
  exit "$rc"
fi
phase=bho543-native-class-verification
build="$stage/superapp/partner-shell/android/app/build"
python3 -I -B "$GITHUB_WORKSPACE/scripts/verify-driver-release-bho1093.py" merged "$build" "$PARTNER_VERSION_CODE" "$PARTNER_VERSION_NAME" >&3
test -n "$(find "$build" -type f -name 'DriverLocationService$Command979.class' -print -quit)"
test -n "$(find "$build" -type f -name 'DriverLocationService$Request979.class' -print -quit)"
echo BHO979_NATIVE_GENERATION_COMPILE_OK_NO_APK >&3
for name in OfflineInstallationWire OfflineInstallationKeyStore 'OfflineInstallationWire$Controller'; do
  test -n "$(find "$build" -type f -name "$name.class" -print -quit)"
done
test "$(sha256sum "$j/MainActivity.java" | cut -d' ' -f1)" = "$main_before"
phase=native-asset-validation
python3 "$GITHUB_WORKSPACE/pinned-navigation-lab/labs/apois-navigation/cartography/verify_merged_assets.py" superapp/partner-shell/android/navigation-probe/src/main/assets/apois-regional superapp/partner-shell/android/app/build
test -z "$(find superapp/partner-shell/android \( -name '*.apk' -o -name '*.aab' \) -print -quit)"
phase=authorized-final-assembly
test "$(git hash-object "$GITHUB_WORKSPACE/build-center/scripts/verify-final-driver-corrections-bho349.candidate.py")" = 7f13977050a6de0e473bdc8dad171833b0984e3e
gradle -I "$GITHUB_WORKSPACE/build-center/scripts/android-unsigned-driver.candidate.init.gradle" -I "$GITHUB_WORKSPACE/scripts/driver-release-bho1093.init.gradle" -p "$APOIS_DRIVER_ANDROID_ROOT" :app:assembleRelease --no-daemon --stacktrace
apk="$APOIS_DRIVER_ANDROID_ROOT/app/build/outputs/apk/release/app-release-unsigned.apk"
test -f "$apk"
test -s "$apk"
test ! -L "$apk"
test "$(realpath "$apk")" = "$apk"
outputs=$(find "$APOIS_DRIVER_ANDROID_ROOT/app/build/outputs" \( -name '*.apk' -o -name '*.aab' \) -print)
test "$outputs" = "$apk"
signer="$ANDROID_SDK_ROOT/build-tools/36.0.0/apksigner"
aapt="$ANDROID_SDK_ROOT/build-tools/36.0.0/aapt"
if "$signer" verify --verbose "$apk"; then exit 1; else test "$?" = 1; fi
phase=final-shared-asset-guard
python3 -B "$GITHUB_WORKSPACE/build-center/scripts/verify-final-driver-corrections-bho349.candidate.py" "$apk" >&3
phase=final-refined-asset-guard
python3 -B "$GITHUB_WORKSPACE/scripts/verify-refined-driver-bho308.candidate.py" "$apk"
python3 -B "$GITHUB_WORKSPACE/scripts/verify-driver-hud-geometry-bho324.candidate.py" "$apk" >&3
echo BHO324_FINAL_APK_HUD_GEOMETRY_OK >&3
badging=$("$aapt" dump badging "$apk")
printf '%s\n' "$badging" | node scripts/qa/verify-android-apk-badging-v1.mjs br.com.apois.parceiro "$PARTNER_VERSION_CODE" "$PARTNER_VERSION_NAME"
if grep -Eq '^application-(debuggable|testOnly)(:|[[:space:]]|$)' <<<"$badging"; then exit 1; fi
"$aapt" dump xmltree "$apk" AndroidManifest.xml > "$RUNNER_TEMP/partner-final-manifest.txt"
python3 -I -B "$GITHUB_WORKSPACE/scripts/verify-driver-release-bho1093.py" xmltree "$RUNNER_TEMP/partner-final-manifest.txt" >&3
grep -Fq 'br.com.apois.navigation.lab.ConfirmedLiveNavigationActivity' "$RUNNER_TEMP/partner-final-manifest.txt"
grep -Fq 'br.com.apois.parceiro.DriverLocationService' "$RUNNER_TEMP/partner-final-manifest.txt"
grep -Fq 'br.com.apois.parceiro.CourierLocationService' "$RUNNER_TEMP/partner-final-manifest.txt"
if grep -Fq 'br.com.apois.navigation.lab.LabNavigationActivity' "$RUNNER_TEMP/partner-final-manifest.txt"; then exit 1; fi
phase=refined-shell-final-verification
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/verify-refined-private-shell-bho318.candidate.py")" = 9a65bb3d52ed79d584ca29d7d748cb668b111efc
if python3 -B "$GITHUB_WORKSPACE/scripts/verify-refined-private-shell-bho318.candidate.py" verify "$RUNNER_TEMP/partner-original-private" "$apk"; then
  echo BHO319_FINAL_SHELL_SESSION_VERIFIED >&3
else
  rc=$?
  printf 'BHO319_FINAL_SHELL_SESSION_REJECTED code=%d\n' "$rc" >&3
  exit "$rc"
fi
phase=final-apk-contract
python3 - "$apk" <<'PY'
import sys,zipfile,json
with zipfile.ZipFile(sys.argv[1]) as z:
    assert z.testzip() is None
    names=z.namelist()
    module='assets/public/modules/motorista/'
    assert module+'index.html' in names
    files=[z.read(n) for n in names if n.startswith(module) and n.endswith('.js')]
    for marker in (b'data-apois-driver-rating-compact-v1', b'data-apois-navigation-floating-controls', b'data-apois-nav-guidance-v2', b'data-apois-fullscreen-navigation', b'data-apois-slide-action', b'data-apois-contextual-passenger-contact', b'data-apois-navigation-redundant-control', b'data-apois-driver-confirmation', b'navigationProfile', b'motorcycle', b'data-apois-driver-idle-menu', b'data-apois-driver-search-footer', b'data-apois-driver-search-animation', b'data-apois-driver-menu-home-controls', b'apois:driver-home-presence-confirmed', 'Procurando viagens'.encode(), 'Digite o PIN de '.encode()):
        assert any(marker in f for f in files), ('driver video correction absent in final APK', marker)
    print('DRIVER_VIDEO_CORRECTIONS_PRESENT_IN_APK_NOT_PHYSICALLY_APPROVED')
    for marker in (b'data-apois-regional-provider',b'cartografia-hml.apoisbrasil.com.br',b'tbbzkrfupmqdywnzgnms.supabase.co',b'Continuar com Google', 'Tempo previsto'.encode(), 'Intervalo registrado'.encode()):
        assert any(marker in f for f in files),marker
    for marker in (b'apois-ana-bho6-pilot', b'apois-ana-waterway', b'apois-ana-waterway-label', b'ana-bho6:445368', b'ana-bho6:5318526', b'ana-bho6:3472184', b'ana-bho6:5407897'):
        assert any(marker in f for f in files), ('BHO6 missing in final APK', marker)
    print('BHO6_PILOT_FINAL_APK_MARKERS_VERIFIED')
    assert not any(b'apois-cartografia-hml-apoistecnologia-dev.apps.rm3.7wse.p1.openshiftapps.com' in f for f in files), 'legacy cartography endpoint in final module'
    assert not any(b'sb_publishable_OFFLINE_BASELINE_QA_DO_NOT_DISTRIBUTE' in f for f in files)
    assert len([n for n in names if n.endswith('/ic_launcher.png')])>=5
    cfg=json.loads(z.read('assets/capacitor.config.json'))
    assert not cfg.get('server',{}).get('url')
    assert cfg.get('android',{}).get('webContentsDebuggingEnabled',False) is False
print('UNSIGNED_APK_ORIGINAL_PACKAGE_AND_CARTOGRAPHY_MARKERS_OK')
PY


python3 -I -B - "$apk" <<'PAY630SCAN'
import sys,zipfile
import re
deny=re.compile(rb'pay-hml\.apoisbrasil\.com\.br|(?:APP_USR|TEST)-[0-9]{6,}-[A-Za-z0-9-]{10,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{12,}|-----BEGIN (?:RSA |EC |ENCRYPTED )?PRIVATE KEY-----',re.I)
with zipfile.ZipFile(sys.argv[1]) as z:
    files=[i for i in z.infolist() if not i.is_dir()]
    assert files and all(i.file_size<=256*1024*1024 for i in files), 'PAY630_APK_INVENTORY'
    assert not any(deny.search(z.read(i)) for i in files), 'PAY630_APK_FINANCIAL_MARKER_REJECTED'
print('PAY630_APK_DORMANT_MARKER_SCAN_OK')
PAY630SCAN

phase=encrypted-handoff
# V3 recipient is a PUBLIC certificate, never the Android signing key.
tmp=$(mktemp -d)

printf '%s' 'MIIENzCCAp+gAwIBAgIUJsT3i6II6keT10ifFmSpgt4eAkwwDQYJKoZIhvcNAQELBQAwKzEpMCcGA1UEAwwgQVBPSVMgUHJvdGVjdGVkIEFQSyBUcmFuc3BvcnQgVjMwHhcNMjYxMjA4MjI1MTU2WhcNMjcwMzA4MjI1MTU2WjArMSkwJwYDVQQDDCBBUE9JUyBQcm90ZWN0ZWQgQVBLIFRyYW5zcG9ydCBWMzCCAaIwDQYJKoZIhvcNAQEBBQADggGPADCCAYoCggGBAMZQu4rZxkLZa3nVqvP4Kj1DAURPefHGLU3R/LG/Raj4MRFlKqXdOQeDdgq6N2yXIUlp3Wndlg71B4L2dOepZYYGAysNEP7uoXfPDGbIUgLyILLanPaRKPObk8AQZPgYrTAs7IF7vK6QbURzrJ3bQZlOAYB+3VPfKPoggDaHqkAsH0nfSnSvnM9MuS48t+rzbcjTkB318ArSVatzKDlZ43EhUgOogDrhVcP+ICQL9PdzFIcQIN6H8F0zlG2YPjO1r3xa7lw+Z9PWfX5AEVxDoanSQXEDkxZkFtJPsXZZkhCpbd78fjZpRiZ8SglDljofneq+v76rELW6CJft+axEL5oj2KZ0JgblMehNS25TitMP73rQ9RQ1zw/ls19Skj5tJhmpX1dn0O7gBJjel8hkMVdVllX1OjUCcfeYqE/IEXX306xSWJ+zPEgyTRqlMYmwk3bTe07mSRnZoEzuTAnibvOnYC3w22megfGgXtaMEen+pVSaAzE1sULy0dR2uJN7AwIDAQABo1MwUTAdBgNVHQ4EFgQUzeB7Gk6kv7R3EE5syyIKVxS+hkAwHwYDVR0jBBgwFoAUzeB7Gk6kv7R3EE5syyIKVxS+hkAwDwYDVR0TAQH/BAUwAwEB/zANBgkqhkiG9w0BAQsFAAOCAYEAoXGa5PSjK6+8jlmbOYI7N4fVgeInLTVkt+6L5BeU0HGs0CofXYu2+r7Eb1SELIIYQYSh3XFxg/lXIOGRUI017MyrJrsMD3eAv4niZNvqTNyYR9whnBoQTBmSs8/C2zWEEstlfFVetOcKg1vYLdADJ2XPjRnlPYMCoTfg9tlNBeHK9f6gBWNwh77u2nnYJIIGH34OuMRSew1Kt7joTl0/v4pTucaeO7Ulkc0SqUEfsZb+pwEDb2FmFjzAAhQtORNSDv7KVUxINvG9qMvLQ6MHACcNsI9Wn0KtCCM1pKrjtAnRg0hdaOiAbIQKfNN8/OuzFPcguDFX3SYF5e7VPbxqU2nNb4kIqeWbqD1jTWjlHhU8CbY0Y/3ZmA1j0SolShaFbtqCeo0l3TvZdSF/1O7LTcMx36KTknutoGuvI7+7xNNLCYMcSfr/oDai/IZ2onetyhkLyCcdk2xFmYksElkFVRPBMWvel1cohwZ8S/o2ynUFMbO7p5/I0KnjfUdZ0kvo' | base64 -d > "$tmp/recipient.der"
test "$(sha256sum "$tmp/recipient.der" | cut -d' ' -f1)" = 479f65af988a903919acad74eef77351f40454633ac9c688f3501fbaf5e04086
openssl x509 -inform DER -in "$tmp/recipient.der" -out "$tmp/recipient.pem"
openssl x509 -in "$tmp/recipient.pem" -checkend 86400 -noout
out="$RUNNER_TEMP/apois-driver-hml-encrypted"
mkdir -m 700 "$out"
openssl cms -encrypt -binary -aes-256-gcm -in "$apk" -outform DER -out "$out/driver.cms" "$tmp/recipient.pem"
printf 'scope=official-driver-hml-unsigned\npackage=br.com.apois.parceiro\nversion_code=%s\nversion_name=%s\nrequest=%s\nsource_commit=ad2a09d8ec9d80d5012db5a4c57b9561f77222a4\nrun=%s\ncommit=%s\nrecipient_sha256=%s\napk_sha256=%s\ncms_sha256=%s\n' "$PARTNER_VERSION_CODE" "$PARTNER_VERSION_NAME" "$APOIS_DRIVER_REQUEST" "$GITHUB_RUN_ID" "$GITHUB_SHA" 479f65af988a903919acad74eef77351f40454633ac9c688f3501fbaf5e04086 "$(sha256sum "$apk" | cut -d' ' -f1)" "$(sha256sum "$out/driver.cms" | cut -d' ' -f1)" > "$out/receipt.txt"
rm -rf -- "$tmp"
test "$(find "$out" -maxdepth 1 -type f | wc -l)" = 2
echo BHO278_CORRECTED_DRIVER_UNSIGNED_ENCRYPTED_NOT_SIGNED >&3


