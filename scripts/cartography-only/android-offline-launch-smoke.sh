#!/usr/bin/env bash
# HML only. Fresh isolated emulator, no account, no network, no backend traffic.
# This is a native startup gate; it does not validate maps or authenticated flows.
set -euo pipefail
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
sdkmanager --install "$image" >/dev/null
echo no | avdmanager create avd --force --name apois_smoke --package "$image" --device pixel_6 >/dev/null
emulator -avd apois_smoke -port 5554 -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -no-metrics >"$ANDROID_AVD_HOME/emulator.log" 2>&1 &
emulator_pid=$!
timeout 240 adb wait-for-device
booted=0
for i in $(seq 1 120); do
 if [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ]; then booted=1; break; fi
 sleep 2
done
test "$booted" = 1 || { echo ANDROID_SMOKE_BOOT_TIMEOUT; exit 1; }
# Explicitly cut networking before installing the app. No real sessions.
adb shell cmd connectivity airplane-mode enable >/dev/null
adb shell svc wifi disable >/dev/null
adb shell svc data disable >/dev/null
test "$(adb shell settings get global airplane_mode_on | tr -d '\r')" = 1
test "$(adb shell settings get global wifi_on | tr -d '\r')" = 0
adb shell input keyevent 82
adb install --no-streaming "$apk" >/dev/null
# Exercise native activity creation twice to catch cold start and relaunch.
component="$(adb shell cmd package resolve-activity --brief "$package" | tr -d '\r' | tail -n 1)"
case "$component" in "$package/"*) ;; *) echo ANDROID_SMOKE_ACTIVITY_MISSING; exit 1;; esac
for attempt in 1 2; do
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
 echo "ANDROID_OFFLINE_START_OK role=$package attempt=$attempt"
done
echo ANDROID_OFFLINE_NATIVE_LAUNCH_OK
