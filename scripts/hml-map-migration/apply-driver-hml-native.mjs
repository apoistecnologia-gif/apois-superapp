// Compile QA only: adapt the original role Android project inside the recovered
// QA290 workspace. No APK publishing, no modification of production or Entregas.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const [root,transport]=process.argv.slice(2);
assert.ok(root&&transport&&fs.realpathSync(root).replaceAll("\\","/").endsWith("/.work/partner-motorista"));
const base="android-motorista/app/";
const j=base+"src/main/java/com/apois/motorista/";
const manifest=base+"src/main/AndroidManifest.xml",gradle=base+"build.gradle";
const dest=p=>path.join(root,p),source=p=>path.join(transport,p),changes=new Map();
const read=p=>fs.readFileSync(dest(p),"utf8");
function once(s,a,b){assert.equal(s.split(a).length,2,"native anchor drift: "+a.slice(0,100));return s.replace(a,b);}
function edit(p,fn){const s=read(p),n=fn(s);assert.notEqual(s,n,p);changes.set(p,n);}
assert.ok(read(j+"MainActivity.java").includes("registerPlugin(DriverLocationPlugin.class)"));
assert.ok(read(j+"DriverLocationService.java").includes('ACTION_START = "com.apois.motorista.action.START_LOCATION"'));
assert.ok(read(j+"DriverLocationService.java").includes('ACTION_STOP = "com.apois.motorista.action.STOP_LOCATION"'));
assert.ok(fs.existsSync(dest(base+"src/main/res/drawable/ic_stat_apois_notification.xml")));
edit(manifest,s=>{
 s=once(s,'            android:name=".DriverLocationService"\n','            android:name=".DriverLocationService"\n            android:enabled="false"\n');
 return once(s,'        <provider\n','        <service android:name=".HmlDriverLocationService" android:exported="false"\n            android:foregroundServiceType="location" android:stopWithTask="false" />\n\n        <provider\n');
});
edit(gradle,s=>{
 s=once(s,"    buildTypes {\n","    buildTypes {\n        debug {\n            applicationIdSuffix \".hml\"\n            versionNameSuffix \"-hml\"\n        }\n");
 const a=s.indexOf("try {\n    def servicesJSON = file('google-services.json')");
 assert.ok(a>0&&s.slice(a).includes("apply plugin: 'com.google.gms.google-services'"));
 return s.slice(0,a)+'// HML compile candidate: never process the production Firebase configuration.\nlogger.lifecycle("APOIS HML: Firebase push disabled")\n';
});
edit(j+"DriverLocationPlugin.java",s=>{
 let n=fs.readFileSync(source(j+"DriverLocationPlugin.java"),"utf8");
 n=once(n,'        String refreshToken = call.getString("refreshToken", "");\n','');
 n=once(n,'if (hml != HmlDriverLocationService.ORIGIN.equals(supabaseUrl))','if (!hml || !HmlDriverLocationService.ORIGIN.equals(supabaseUrl))');
 n=once(n,'        Intent intent = new Intent(getContext(), hml ? HmlDriverLocationService.class : DriverLocationService.class);\n        intent.setAction(DriverLocationService.ACTION_START);','        Intent intent = new Intent(getContext(), HmlDriverLocationService.class);\n        intent.setAction(DriverLocationService.ACTION_START);');
 n=once(n,'        if (!hml) intent.putExtra(DriverLocationService.EXTRA_REFRESH_TOKEN, refreshToken);\n','');
 n=once(n,'        Intent intent = new Intent(getContext(), hml ? HmlDriverLocationService.class : DriverLocationService.class);\n        intent.setAction(DriverLocationService.ACTION_STOP);','        if (!hml) { call.reject("HML only"); return; }\n        Intent intent = new Intent(getContext(), HmlDriverLocationService.class);\n        intent.setAction(DriverLocationService.ACTION_STOP);');
 assert.doesNotMatch(n,/EXTRA_REFRESH_TOKEN|(?<!Hml)DriverLocationService\.class/); // only HML service
 return n;
});
const service=j+"HmlDriverLocationService.java";
assert.ok(!fs.existsSync(dest(service)));
let n=fs.readFileSync(source(service),"utf8");
n=once(n,'        if(p==null||p.getTime()<=0)return false;','        if(p==null||p.getTime()<=0||!p.hasAccuracy()||!Float.isFinite(p.getAccuracy())||p.getAccuracy()<=0||p.getAccuracy()>65f)return false;');
for(const marker of ['com.apois.motorista.hml','/functions/v1/apois-hml-driver-dispatch','presence_begin','presence_fix','presence_offline','presence_status','setInstanceFollowRedirects(false)','START_NOT_STICKY','isFromMockProvider()','localGeneration'])assert.ok(n.includes(marker),marker);
assert.doesNotMatch(n,/driver_set_presence|refresh_token|SharedPreferences|http:\/\//);
changes.set(service,n);
for(const [p,c] of changes)fs.writeFileSync(dest(p),c);
console.log("DRIVER_HML_NATIVE_ROLE_OVERLAY_SOURCE_QA_ONLY");
