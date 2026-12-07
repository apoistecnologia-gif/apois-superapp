import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verifyApkBadging } from './verify-android-apk-badging-v1.mjs';
const manifest="package: name='br.com.apois.app' versionCode='1001' versionName='1.1.1' platformBuildVersionName='16'\nsdkVersion:'24'\ntargetSdkVersion:'36'\n";
assert.deepEqual(verifyApkBadging(manifest,'br.com.apois.app','1001','1.1.1'),{id:'br.com.apois.app',code:1001,name:'1.1.1'});
for(const args of [
 [manifest,'br.com.apois.parceiro','1001','1.1.1'],
 [manifest,'br.com.apois.app','1002','1.1.1'],
 [manifest,'br.com.apois.app','1001','1.1.2'],
 [manifest,'br.com.apois.app','001001','1.1.1'],
 [manifest,'br.com.apois.app','1001',''],
 ['', 'br.com.apois.app','1001','1.1.1'],
 [manifest+manifest,'br.com.apois.app','1001','1.1.1']
])assert.throws(()=>verifyApkBadging(...args),/\[FAIL\]/);
const plan=JSON.parse(readFileSync('scripts/android-release-plan.json','utf8'));
assert.equal(plan.releaseEnabled,false);
for(const [role,expected] of [
 ['passenger','verify-android-apk-badging-v1.mjs "$APP_PACKAGE" "$APP_VERSION_CODE" "$APP_VERSION_NAME"'],
 ['driver','verify-android-apk-badging-v1.mjs "$PARTNER_APP_PACKAGE" "$PARTNER_VERSION_CODE" "$PARTNER_VERSION_NAME"']
]){
 const body=plan.roles[role].steps.map(s=>s.script).join('\n');
 assert.ok(body.includes(expected),'release candidate checks package/version');
 assert.ok(body.indexOf('apksigner" verify --verbose')<body.indexOf(expected),'verify certificate before manifest');
}
for(const path of ['.github/workflows/apois-client-android.yml','.github/workflows/apois-partner-android.yml']){
 assert.throws(()=>readFileSync(path,'utf8'),{code:'ENOENT'},'retired QA workflow absent');
}
for(const [path,expected] of [
 ['.github/workflows/cartography-original-passenger-android.yml','verify-android-apk-badging-v1.mjs "$APP_PACKAGE"'],
 ['.github/workflows/vps-driver-signed-ferrostar-apk.yml','verify-android-apk-badging-v1.mjs br.com.apois.parceiro']
]){
 const source=readFileSync(path,'utf8');
 assert.ok(source.includes(expected));
 assert.ok(source.indexOf('verify --print-certs')<source.indexOf(expected));
 assert.ok(source.indexOf(expected)<source.indexOf('upload-artifact@v4'));
 assert.ok(source.includes('openssl cms -encrypt'));
}
console.log('[PASS] Signed APK package/version and private delivery guards preserved; release blocked');
