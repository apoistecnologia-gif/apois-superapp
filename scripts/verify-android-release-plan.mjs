import assert from 'node:assert/strict';
import { readFileSync,existsSync,readdirSync } from 'node:fs';
import { resolve } from 'node:path';
export function verifyAndroidReleasePlan(root=process.cwd(),options={}) {
 const read=p=>readFileSync(resolve(root,p),'utf8');
 const plan=JSON.parse(read('scripts/android-release-plan.json'));
 assert.equal(plan.schema,1);assert.equal(plan.releaseEnabled,false);assert.equal(plan.scope,'STATIC_MIGRATION_REFERENCE_NOT_EXECUTABLE');assert.equal(plan.centralRepository,'apoistecnologia-gif/apois-build-center');
 assert.deepEqual(Object.keys(plan.roles).sort(),['driver','passenger']);
 const spec={passenger:['br.com.apois.app','superapp/shell',['APOIS-Superapp.apk','APOIS-Superapp.aab']],driver:['br.com.apois.parceiro','superapp/partner-shell',['APOIS-Parceiro.apk']]};
 for(const [role,r] of Object.entries(plan.roles)){
   const [pkg,host,artifacts]=spec[role];assert.equal(r.package,pkg);assert.equal(r.host,host);assert.deepEqual(r.artifacts,artifacts);assert.equal(r.versionPolicy,'verified_history_and_reserved_version');assert.equal(r.verifyPins,true);assert.equal(r.strictNativeConfig,true);assert.equal(r.ridesPushEnabled,false);
   const body=r.steps.map(s=>s.script).join('\n');
   const required=['set -euo pipefail','bash scripts/prepare-official-android-host.sh '+role,'assembleRelease','zipalign','-P 16','apksigner','verify --verbose','EXPECTED_SIGNING_SHA1','NORMALIZED_EXPECTED_SHA1','APOIS_SIGNING_KEYSTORE_PATH','env:APOIS_SIGNING_STORE_PASSWORD','env:APOIS_SIGNING_KEY_PASSWORD','versionCode','versionName','verify-android-apk-badging-v1.mjs',...artifacts];
   if(role==='passenger')required.push('npm run verify:pins','npm run audit:static','npm run audit:ui','npm run audit:hardening','npm run audit:play-store','npm run audit:release-integrity','npm run verify:release-requirements','npm run verify:dist','npm run build:corridas','npm run build:entregas','npm run build:shell','bundleRelease','jarsigner','-storepass:env','-keypass:env','FIREBASE_SUPERAPP_GOOGLE_SERVICES_JSON_BASE64','node scripts/configure-superapp-android.mjs','node scripts/install-superapp-launcher.mjs','test ! -e superapp/shell/dist/modules/motorista','APOIS_CATEGORY_VEHICLE_SPRITE_V6','APOIS_NATIVE_MAP_FALLBACK_V3','create-merchant-mercadopago-pix','process-superapp-refund');
   else required.push('npm run build:partner','FIREBASE_PARTNER_GOOGLE_SERVICES_JSON_BASE64','register_courier_push_device_v2','node scripts/configure-partner-android.mjs','node scripts/install-partner-launcher.mjs','node scripts/install-partner-splash.mjs','drawable/apois_partner_splash.xml','windowSplashScreenBackground','windowSplashScreenAnimatedIcon','google-services.json','android.permission.ACCESS_FINE_LOCATION','#E51B23','#F7F7F8','identidade dourada antiga permaneceu no bundle Parceiro','mercadopago-oauth-start');
   for(const marker of required)assert.ok(body.includes(marker),role+' missing '+marker);
   for(const marker of ['assembleDebug','APOIS-Motorista.apk','APOIS-Entregador.apk','com.movvi.passenger','git submodule update','git config --global','PROJECT_BUILD_NUMBER','CM_ENV'])assert.ok(!body.includes(marker),role+' forbidden '+marker);
   assert.ok(!/--(?:ks|key)-pass\s+["']?pass:/.test(body),'password in arguments');
 }
 const host=read('scripts/prepare-official-android-host.sh');
 let at=-1;for(const marker of ['test ! -e "$directory/android"','cd "$directory"','bun install --lockfile-only','bun install --frozen-lockfile','bunx --no-install cap add android','bunx --no-install cap sync android']){const n=host.indexOf(marker,at+1);assert.ok(n>at,'host order '+marker);at=n;}
 const inv=JSON.parse(read('docs/build-center-workflow-inventory.json'));assert.equal(inv.releaseApproved,false);
 const actual=readdirSync(resolve(root,'.github/workflows')).filter(n=>/\.ya?ml$/i.test(n)).sort();
 assert.deepEqual(actual,inv.retained.map(x=>x.path.split('/').pop()).concat('build-center-cleanup-contract.yml').sort());
 for(const p of inv.retired)assert.ok(!existsSync(resolve(root,p.path)),'retired workflow returned');
 if(options.requireRelease)throw Error('Release blocked: current HML composition, private runner, version reservation and operational QA not approved');
 return plan;
}
