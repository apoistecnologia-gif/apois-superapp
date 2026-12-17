#!/usr/bin/env bash
# HML only. Fresh isolated emulator, no account, no network, no backend traffic.
# This is a native startup gate; it does not validate maps or authenticated flows.
set -Eeuo pipefail
stage=arguments
trap 'rc=$?; printf "ANDROID_SMOKE_STAGE_FAILED stage=%s line=%s rc=%s\n" "$stage" "$LINENO" "$rc" >&2' ERR
apk="$(realpath "$1")"
package="$2"
case "$package" in br.com.apois.app|br.com.apois.parceiro) ;; *) exit 2;; esac
test -s "$apk"
test "${GITHUB_ACTIONS:-}" = true
case "${GITHUB_REF:-}" in
  refs/heads/hml/restore-official-build-baselines-20261128|refs/heads/hml/vps-cartography-apps-20261201) ;;
  *) echo "ANDROID_SMOKE_REF_NOT_ALLOWED"; exit 1;;
esac
test -e /dev/kvm || { echo "ANDROID_SMOKE_UNAVAILABLE_KVM"; exit 1; }
if [ ! -r /dev/kvm ] || [ ! -w /dev/kvm ]; then sudo chmod 0666 /dev/kvm; fi
sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:?}}"
export PATH="$sdk/platform-tools:$sdk/emulator:$sdk/cmdline-tools/latest/bin:$PATH"
image='system-images;android-35;google_apis;x86_64'
# Runner-owned emulator, not a connected operator phone.
export ANDROID_AVD_HOME
ANDROID_AVD_HOME="$(mktemp -d)"
export ANDROID_SERIAL=emulator-5554
emulator_pid=''
finish() {
  adb -s "$ANDROID_SERIAL" emu kill >/dev/null 2>&1 || true
  if [ -n "$emulator_pid" ]; then kill "$emulator_pid" >/dev/null 2>&1 || true; fi
  rm -rf "$ANDROID_AVD_HOME"
}
trap finish EXIT
# SDK licenses are preaccepted by the hosted runner image.
stage=install_sdk_image
echo "ANDROID_SMOKE_STAGE $stage"
sdkmanager --install "$image" >/dev/null
stage=create_avd
echo "ANDROID_SMOKE_STAGE $stage"
avdmanager create avd --force --name apois_smoke --package "$image" --device pixel_6 >/dev/null <<<no
stage=start_emulator
echo "ANDROID_SMOKE_STAGE $stage"
emulator -avd apois_smoke -port 5554 -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -no-metrics >"$ANDROID_AVD_HOME/emulator.log" 2>&1 &
emulator_pid=$!
stage=wait_for_boot
echo "ANDROID_SMOKE_STAGE $stage"
timeout 240 adb wait-for-device
booted=0
deadline=$((SECONDS+240))
while [ "$SECONDS" -lt "$deadline" ]; do
 if ! kill -0 "$emulator_pid" 2>/dev/null; then echo ANDROID_SMOKE_EMULATOR_EXITED; exit 1; fi
 if boot=$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null) &&
    [ "$(printf '%s' "$boot" | tr -d '\r')" = 1 ] &&
    timeout 10 adb shell cmd package list packages android >/dev/null 2>&1 &&
    timeout 10 adb shell cmd connectivity airplane-mode >/dev/null 2>&1; then
   booted=1; break
 fi
 sleep 2
done
test "$booted" = 1 || { echo ANDROID_SMOKE_BOOT_TIMEOUT; exit 1; }
# Explicitly cut networking before installing the app. No real sessions.
stage=offline_network
echo "ANDROID_SMOKE_STAGE $stage"
# Global mobile_data is not a reliable per-subscription connectivity indicator.
# Keep radio disable commands, but require the ConnectivityService actual default
# network to be absent. Missing/unrecognized output is a failure, never success.
offline_state(){
 local air wifi connectivity data
 air=$(timeout 10 adb shell cmd connectivity airplane-mode 2>/dev/null | tr -d '\r') || return 1
 wifi=$(timeout 10 adb shell settings get global wifi_on 2>/dev/null | tr -d '\r') || return 1
 connectivity=$(timeout 15 adb shell dumpsys connectivity 2>/dev/null | tr -d '\r') || return 1
 data=$(timeout 10 adb shell settings get global mobile_data 2>/dev/null | tr -d '\r') || data=unavailable
 local air_ok=0 wifi_ok=0 default_absent=0
 if [[ "$air" = enabled ]]; then air_ok=1; fi
 if [[ "$wifi" = 0 ]]; then wifi_ok=1; fi
 if grep -Eq '^[[:space:]]*Active default network: none[[:space:]]*$' <<<"$connectivity"; then default_absent=1; fi
 case "$data" in 0|1|null) ;; *) data=unavailable;; esac
 printf 'ANDROID_SMOKE_NETWORK_STATE airplane=%s wifi_disabled=%s no_default=%s mobile_data_setting=%s\n' "$air_ok" "$wifi_ok" "$default_absent" "$data"
 [[ "$air_ok" = 1 && "$wifi_ok" = 1 && "$default_absent" = 1 ]]
}
offline=0
deadline=$((SECONDS+90))
while [ "$SECONDS" -lt "$deadline" ]; do
 if ! timeout 10 adb shell cmd connectivity airplane-mode enable >/dev/null 2>&1; then
   echo ANDROID_SMOKE_AIRPLANE_COMMAND_FAILED
 elif ! timeout 10 adb shell svc wifi disable >/dev/null 2>&1; then
   echo ANDROID_SMOKE_WIFI_COMMAND_FAILED
 elif ! timeout 10 adb shell svc data disable >/dev/null 2>&1; then
   echo ANDROID_SMOKE_DATA_COMMAND_FAILED
 elif offline_state; then
   sleep 2
   if offline_state; then offline=1; break; fi
 fi
 sleep 2
done
test "$offline" = 1 || { echo ANDROID_SMOKE_OFFLINE_NOT_CONFIRMED; exit 1; }
echo ANDROID_SMOKE_OFFLINE_CONFIRMED
stage=unlock
echo "ANDROID_SMOKE_STAGE $stage"
timeout 15 adb shell input keyevent 82
stage=install_apk
echo "ANDROID_SMOKE_STAGE $stage"
timeout 120 adb install --no-streaming "$apk" >/dev/null
# Exercise native activity creation twice to catch cold start and relaunch.
stage=resolve_activity
echo "ANDROID_SMOKE_STAGE $stage"
component="$(adb shell cmd package resolve-activity --brief "$package" | tr -d '\r' | tail -n 1)"
case "$component" in "$package/"*) ;; *) echo ANDROID_SMOKE_ACTIVITY_MISSING; exit 1;; esac
for attempt in 1 2; do
 stage="launch_$attempt"
 echo "ANDROID_SMOKE_STAGE $stage"
 offline_state || { echo ANDROID_SMOKE_NETWORK_RECONNECTED; exit 1; }
 adb shell am force-stop "$package"
 adb logcat -b crash -c
 start="$(adb shell am start -W -n "$component" | tr -d '\r')"
 if ! grep -Fq 'Status: ok' <<<"$start"; then echo ANDROID_SMOKE_START_FAILED; exit 1; fi
 sleep 15
 # Print only categorical evidence, never arbitrary logcat content.
 crash_log="$(adb logcat -b crash -d)"
 if grep -Fq "Process: $package," <<<"$crash_log"; then
   echo "ANDROID_SMOKE_NATIVE_CRASH role=$package attempt=$attempt"
   awk -v p="$package," '
     /Process:/ { active=index($0,"Process: " p)>0 }
     active && /FATAL EXCEPTION|Exception:|Error:|Caused by:|[[:space:]]at / {
       if (match($0,/[A-Za-z0-9_$.]+(Exception|Error)/)) print substr($0,RSTART,RLENGTH);
       else if (match($0,/at [A-Za-z0-9_$.]+\(/)) print substr($0,RSTART,RLENGTH-1);
     }' <<<"$crash_log" | head -n 25 || true
   exit 1
 fi
 if ! adb shell pidof "$package" >/dev/null; then echo ANDROID_SMOKE_PROCESS_EXITED; exit 1; fi
 activities="$(adb shell dumpsys activity activities)"
 if ! grep -Eq "(topResumedActivity|mResumedActivity).*$package/" <<<"$activities"; then
   echo ANDROID_SMOKE_NOT_FOREGROUND; exit 1
 fi
 offline_state || { echo ANDROID_SMOKE_NETWORK_RECONNECTED; exit 1; }
 echo "ANDROID_OFFLINE_START_OK role=$package attempt=$attempt"
done
echo ANDROID_OFFLINE_NATIVE_LAUNCH_OK
# BHO941: owner authorized private Passenger device build after BHO938-BHO940 integrated QA on 2026-12-16.
# BHO945: owner authorized private Passenger build after BHO943+BHO944 integrated QA on 2026-12-17.
