import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
export function verifyAndroidReleasePlan(root = process.cwd(), options = {}) {
  const read = path => readFileSync(resolve(root,path),'utf8');
  const p = JSON.parse(read('scripts/android-release-plan.json'));
  assert.equal(p.schema,1);
  assert.equal(p.centralRepository,'apoistecnologia-gif/apois-build-center');
  assert.equal(p.status,'MIGRATION_CANDIDATE_NOT_APPROVED');
  assert.equal(p.releaseEnabled,false);
  assert.deepEqual(p.toolchain,{nodeMajor:24,bun:'1.3.14',javaMajor:21,androidApi:36,buildTools:'36.0.0'});
  assert.deepEqual(Object.keys(p.roles).sort(),['driver','passenger']);
  const expected = {passenger:['br.com.apois.app','superapp/shell',['APOIS-Superapp.apk','APOIS-Superapp.aab']],driver:['br.com.apois.parceiro','superapp/partner-shell',['APOIS-Parceiro.apk']]};
  for (const [role,r] of Object.entries(p.roles)) {
    const [pkg,host,artifacts]=expected[role];
    assert.equal(r.package,pkg);assert.equal(r.host,host);assert.deepEqual(r.artifacts,artifacts);
    assert.equal(r.expectedSigningSha1,'98:7C:6A:7A:BE:26:9C:1E:5A:01:B5:B7:98:A9:6D:56:66:D8:5E:69');
    assert.equal(r.versionPolicy,'explicit_monotonic_version_required');
    assert.equal(r.requireVerifiedPins,true);assert.equal(r.strictNativeConfig,true);assert.equal(r.ridesPushEnabled,false);
    const body=r.steps.map(x=>x.script).join('\n');
    const markers=['set -euo pipefail','bash scripts/prepare-official-android-host.sh '+role,'assembleRelease','zipalign','-P 16','apksigner','verify --verbose','EXPECTED_SIGNING_SHA1','APOIS_SIGNING_KEYSTORE_PATH','env:APOIS_SIGNING_STORE_PASSWORD','env:APOIS_SIGNING_KEY_PASSWORD','versionCode','versionName',...artifacts];
    if(role==='passenger')markers.push('npm run audit:static','npm run audit:ui','npm run audit:hardening','npm run audit:play-store','npm run audit:release-integrity','npm run verify:dist','npm run build:corridas','npm run build:entregas','npm run build:shell','bundleRelease','jarsigner','-storepass:env','-keypass:env','FIREBASE_SUPERAPP_GOOGLE_SERVICES_JSON_BASE64','node scripts/validate-superapp-native-config.mjs','node scripts/configure-superapp-android.mjs','node scripts/install-superapp-launcher.mjs','test ! -e superapp/shell/dist/modules/motorista');
    else markers.push('npm run build:partner','FIREBASE_PARTNER_GOOGLE_SERVICES_JSON_BASE64','register_courier_push_device_v2','node scripts/configure-partner-android.mjs','node scripts/install-partner-launcher.mjs','node scripts/install-partner-splash.mjs','drawable/apois_partner_splash.xml','windowSplashScreenBackground','windowSplashScreenAnimatedIcon','google-services.json','android.permission.ACCESS_FINE_LOCATION');
    for(const x of markers) assert.ok(body.includes(x),role+' missing '+x);
    for(const x of ['assembleDebug','APOIS-Motorista.apk','APOIS-Entregador.apk','com.movvi.passenger','git submodule update','git config --global','cmp -s superapp/branding/apois-launcher.png superapp/shell/android']) assert.ok(!body.includes(x),role+' forbidden '+x);
    assert.ok(!/--(?:ks|key)-pass\s+["']?pass:/.test(body),'password in arguments');
  }
  const host=read('scripts/prepare-official-android-host.sh');
  const order=['test ! -e "$directory/android"','cd "$directory"','bun install --lockfile-only','bun install --frozen-lockfile','bunx --no-install cap add android','bunx --no-install cap sync android'];
  let at=-1;for(const m of order){const next=host.indexOf(m,at+1);assert.ok(next>at,'host ordering: '+m);at=next;}
  // No competing APK publishing pipeline in this candidate. A non-publishing
  // driver UI regression workflow remains permitted.
  const wf=resolve(root,'.github/workflows');
  const names=existsSync(wf)?readdirSync(wf).filter(n=>/\.ya?ml$/i.test(n)).sort():[];
  assert.deepEqual(names,['apois-driver-offer-premium-qa.yml']);
  const qa=read('.github/workflows/apois-driver-offer-premium-qa.yml');
  for(const m of ['assembleRelease','assembleDebug','apksigner','jarsigner','upload-artifact','google-services.json'])assert.ok(!qa.includes(m),'QA workflow publishes or signs: '+m);
  if(options.requireRelease)throw new Error('Release blocked: private central integration and operational QA not approved');
  return p;
}
