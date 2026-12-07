// QA280 — static guard for GitHub Actions APK compilation. No build is started.
// Check the pinned current HML workflow; no APK is started.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const read = (file) => readFileSync(resolve(file), "utf8");
const workflow = read(".github/workflows/vps-driver-signed-ferrostar-apk.yml");
const installer = read("scripts/install-partner-native-qa280.mjs");
const driver = read("scripts/install-partner-driver-location.mjs");
const launcher = read("scripts/install-partner-launcher.mjs");

const nativeSteps = [
  "scripts/install-partner-driver-location.mjs",
  "scripts/install-partner-courier-location.mjs",
  "scripts/harden-partner-location-startup-ack.mjs",
  "scripts/harden-partner-location-session-sync.mjs",
  "scripts/harden-partner-location-notification-routing.mjs",
  "scripts/install-partner-external-navigation.mjs",
  "scripts/install-partner-qa235-native-auto-arrival.mjs",
  "scripts/install-partner-qa236-return-notification-v1.mjs",
  "scripts/install-partner-qa239-native-bubble.mjs",
  "scripts/verify-partner-native-plugins.mjs",
];

test("Current Partner HML installs native GPS after sync before Gradle and signing",()=>{
  const markers=['bunx cap sync android','node scripts/configure-partner-android.mjs','node scripts/install-partner-splash.mjs','node scripts/install-partner-native-qa280.mjs','prepare-qa307-official-shell.mjs',' :app:compileDebugJavaWithJavac','Sign with the original protected QA certificate',' :app:assembleDebug','verify-android-apk-badging-v1.mjs','upload-artifact@v4'];
  let previous=-1;for(const marker of markers){const at=workflow.indexOf(marker,previous+1);assert.ok(at>previous,'missing order '+marker);previous=at;}
  assert.equal(workflow.split("node scripts/install-partner-native-qa280.mjs").length-1,1);
});
test("Current Partner HML build requires explicit guarded branch and private envelope",()=>{
  assert.ok(workflow.includes("refs/heads/hml/vps-cartography-apps-20261201"));
  assert.ok(workflow.includes("[apois-build-apk]"));
  assert.ok(workflow.includes("openssl cms -encrypt"));
  assert.ok(!workflow.includes("supabase db push"));
});
test("QA280 verifies existing launcher-installed plugins without installing twice", () => {
  let previous = -1;
  for (const script of nativeSteps) {
    const marker = script.endsWith("verify-partner-native-plugins.mjs")
      ? "await import('./verify-partner-native-plugins.mjs')"
      : "import './" + script.slice("scripts/".length) + "'";
    const position = launcher.indexOf(marker);
    assert.ok(position > previous, "missing or wrong native order: " + script);
    assert.equal(launcher.split(marker).length - 1, 1);
    previous = position;
  }
  assert.ok(!installer.includes("execFileSync("), "QA280 must not execute native installers twice");
  for (const required of [
    "qa235CheckPickupArrival(location)", "qa236PickupReady",
    "android.permission.FOREGROUND_SERVICE_LOCATION",
    "registerPlugin(CourierLocationPlugin.class)",
    "registerPlugin(DriverLocationPlugin.class)",
  ]) assert.ok(installer.includes(required), "missing native guard: " + required);
});

test("QA280 checks both location services in the actual final APK Manifest", () => {
  const apk = workflow.slice(workflow.indexOf("- name: Sign with the original protected QA certificate"));
  assert.ok(apk.includes('dump xmltree "$apk" AndroidManifest.xml'));
  assert.ok(apk.includes("br.com.apois.parceiro.DriverLocationService"));
  assert.ok(apk.includes("br.com.apois.parceiro.CourierLocationService"));
  assert.ok(apk.includes("APOIS_PARTNER_QA_CERT_SHA256"));
});

test("QA280 uses real stationary GPS without modifying Courier or settling rides", () => {
  assert.ok(driver.includes("service = service.replace(stationaryThreshold, '.setMinUpdateDistanceMeters(0f)');"));
  assert.ok(installer.includes('courier.includes(".setMinUpdateDistanceMeters(5f)")'));
  assert.ok(installer.includes('courier.includes(".setMinUpdateDistanceMeters(0f)")'));
  for (const prohibited of ["mockLocation", "ride_settlements", "driver_wallet_transactions"]) {
    assert.ok(!installer.includes(prohibited), "prohibited native installer action: " + prohibited);
  }
});
