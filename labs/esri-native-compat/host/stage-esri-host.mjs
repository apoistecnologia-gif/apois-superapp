// Disposable generated original Partner host only. No runtime activation.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,existsSync,realpathSync,cpSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const [stageArg,labArg]=process.argv.slice(2);
const stage=realpathSync(stageArg),lab=realpathSync(labArg),temp=realpathSync(process.env.RUNNER_TEMP);
assert.equal(stage,join(temp,'apois-qa290-web'));
const android=join(stage,'superapp/partner-shell/android'),app=join(android,'app/src/main');
const native=join(app,'java/br/com/apois/parceiro'),module=join(android,'navigation-probe');
const read=p=>readFileSync(p,'utf8'),write=(p,s)=>writeFileSync(p,s);
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Esri anchor: '+a);return s.replace(a,()=>b)};
const protectedPaths=['AndroidManifest.xml','java/br/com/apois/parceiro/CourierLocationService.java','java/br/com/apois/parceiro/CourierLocationPlugin.java','java/br/com/apois/parceiro/APOISExternalNavigationPlugin.java','java/br/com/apois/parceiro/APOISReturnBubble.java','java/br/com/apois/parceiro/DriverVoicePlugin.java','assets/capacitor.plugins.json'];
const pins=Object.fromEntries(protectedPaths.map(p=>[p,hash(join(app,p))]));
const variables=read(join(android,'variables.gradle'));
assert.match(variables,/minSdkVersion\s*=\s*24/);
const g=join(module,'build.gradle');
let mg=read(g);
mg=once(mg,'defaultConfig { minSdk = 25 }','defaultConfig { minSdk = 29 }');
mg=once(mg,'compileSdk = 36','compileSdk = 37');
mg=mg.replaceAll("version '2.3.20'","version '2.3.21'");
assert.match(mg,/defaultConfig\s*\{\s*minSdk\s*=\s*29\s*\}/);
mg+="\ndependencies { implementation 'com.esri:arcgis-maps-kotlin:300.1.0' }\n";
write(g,mg);
const root=join(android,'build.gradle');
let rg=read(root);
rg=once(rg,'com.android.tools.build:gradle:8.13.0','com.android.tools.build:gradle:9.2.1');
assert.ok(!rg.includes('esri.jfrog.io'));
const repoAnchor='allprojects {';
assert.ok(rg.includes(repoAnchor));
const i=rg.indexOf(repoAnchor),j=rg.indexOf('repositories {',i);
assert.ok(j>i);
rg=rg.slice(0,j)+rg.slice(j).replace('repositories {','repositories {\n        maven { url "https://esri.jfrog.io/artifactory/arcgis"; content { includeGroup("com.esri") } }');
write(root,rg);
const ag=join(android,'app/build.gradle');
let appGradle=once(read(ag),'minSdkVersion 25 // HML compile-only, no production support policy change','minSdkVersion 29 // Esri HML compile-only, no production support policy change');
appGradle=once(appGradle,'compileSdk rootProject.ext.compileSdkVersion','compileSdk 37');
write(ag,appGradle);
// Capacitor generated modules still use the legacy AGP DSL and explicit Kotlin plugin.
// Only this disposable compatibility workspace opts out of the AGP 9 defaults.
const properties=join(android,'gradle.properties');
const props=read(properties);
assert.ok(!/^android\.(?:builtInKotlin|newDsl)\s*=/m.test(props));
write(properties,props+'\nandroid.builtInKotlin=false\nandroid.newDsl=false\n');
assert.match(read(ag),/targetSdkVersion rootProject\.ext\.targetSdkVersion/);
for(const kind of ['main','test']){
 const rel='src/'+kind+'/java/br/com/apois/esri/lab';
 const dst=join(module,rel);
 assert.ok(!existsSync(dst));cpSync(join(lab,'probe',rel),dst,{recursive:true});
 if(kind==='main')for(const file of ['EsriHostIngress.kt','EsriSharedSpeech.kt','EsriHostAttachment.kt'])cpSync(join(lab,'host',file),join(dst,file));
}
const main=join(native,'MainActivity.java');
let m=read(main);
m=once(m,'static final boolean APOIS_CONFIRMED_NAVIGATION_ENABLED=false;','static final boolean APOIS_CONFIRMED_NAVIGATION_ENABLED=false;\n    static final boolean APOIS_ESRI_NAVIGATION_ENABLED=false;');
write(main,m);
const loc=join(native,'DriverLocationService.java');
const raw=read(loc);
let s=once(raw,'private long labGpsSource = 0L;','private long labGpsSource = 0L;\n    private long esriGpsSource = 0L;');
s=once(s,'labGpsEnd(); // every START invalidates old account/source epoch','labGpsEnd(); // every START invalidates old account/source epoch\n        esriGpsEnd();');
s=once(s,'if (tracking) labGpsBegin();','if (tracking) labGpsBegin();\n        if (tracking && labGpsSource != 0L && MainActivity.APOIS_ESRI_NAVIGATION_ENABLED && !MainActivity.APOIS_CONFIRMED_NAVIGATION_ENABLED) esriGpsBegin();');
s=once(s,'                labGpsPublish(location);','                labGpsPublish(location);\n                if (MainActivity.APOIS_ESRI_NAVIGATION_ENABLED && tracking && esriGpsSource != 0L) {\n                    try { br.com.apois.esri.lab.EsriHostIngress.publish(esriGpsSource, location); }\n                    catch (RuntimeException | LinkageError ignored) { esriGpsEnd(); }\n                }');
s=once(s,'    private void stopFromDriverAction() {\n        labGpsEnd();','    private void stopFromDriverAction() {\n        esriGpsEnd();\n        labGpsEnd();');
s=once(s,'    public void onDestroy() {\n        labGpsEnd();','    public void onDestroy() {\n        esriGpsEnd();\n        labGpsEnd();');
s=once(s,'    private void labGpsBegin() {',`    private void esriGpsBegin() {
        if (!MainActivity.APOIS_ESRI_NAVIGATION_ENABLED) return;
        try { esriGpsSource = br.com.apois.esri.lab.EsriHostIngress.beginSource(); }
        catch (RuntimeException | LinkageError ignored) { esriGpsEnd(); }
    }
    private void esriGpsEnd() {
        final long old = esriGpsSource;
        esriGpsSource = 0L;
        if (old == 0L) return;
        try { br.com.apois.esri.lab.EsriHostIngress.endSource(old); }
        catch (RuntimeException | LinkageError ignored) { }
    }
    private void labGpsBegin() {`);
// The existing read-source stamp remains tied to the same service epoch. Both engines stay disabled.
s=once(s,'if (!MainActivity.APOIS_CONFIRMED_NAVIGATION_ENABLED) return;','if (!MainActivity.APOIS_CONFIRMED_NAVIGATION_ENABLED && !MainActivity.APOIS_ESRI_NAVIGATION_ENABLED) return;');
assert.ok(s.includes('NativeDriverReadSource.INSTANCE.bind(')&&s.includes('NativeDriverReadSource.INSTANCE.unbind('));
for(const marker of ['requestLocationUpdates(','removeLocationUpdates(','queuePresenceSync(true, location);'])assert.equal(raw.split(marker).length,s.split(marker).length,marker);
write(loc,s);
for(const [p,h] of Object.entries(pins))assert.equal(hash(join(app,p)),h,p);
assert.equal(read(join(android,'variables.gradle')),variables);
assert.ok(m.includes('APOIS_ESRI_NAVIGATION_ENABLED=false')&&m.includes('APOIS_CONFIRMED_NAVIGATION_ENABLED=false'));
console.log('ESRI_ORIGINAL_HOST_STAGED_DISABLED existing_gps_callback_only shared_voice_permit no_registration no_credential');
