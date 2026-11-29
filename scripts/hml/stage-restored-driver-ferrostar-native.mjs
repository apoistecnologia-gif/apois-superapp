// Compile-only integration for a disposable restored Partner host. Hard-disabled.
// No registration at runtime, no release, no provider calls, no courier edits.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,cpSync,existsSync,mkdirSync,realpathSync,statSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const [stageArg,labArg,assetsArg]=process.argv.slice(2);
const stage=realpathSync(stageArg),lab=realpathSync(labArg),assets=realpathSync(assetsArg);
const temp=realpathSync(process.env.RUNNER_TEMP);
assert.equal(stage,join(temp,'apois-qa290-web'));
assert.equal(assets,join(temp,'apois-vale-runtime-assets'));
const android=join(stage,'superapp/partner-shell/android'),app=join(android,'app/src/main');
const j=join(app,'java/br/com/apois/parceiro');
const read=p=>readFileSync(p,'utf8'),write=(p,s)=>writeFileSync(p,s);
const sha=b=>createHash('sha256').update(b).digest('hex');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'anchor: '+a);return s.replace(a,()=>b)};
const module=join(android,'navigation-probe');
assert.ok(!existsSync(module));
const protectedFiles=['AndroidManifest.xml','java/br/com/apois/parceiro/CourierLocationService.java','java/br/com/apois/parceiro/CourierLocationPlugin.java','java/br/com/apois/parceiro/APOISExternalNavigationPlugin.java','java/br/com/apois/parceiro/APOISReturnBubble.java','assets/capacitor.plugins.json'];
const protectedHashes=Object.fromEntries(protectedFiles.map(p=>[p,sha(readFileSync(join(app,p)))]));
assert.match(read(join(android,'build.gradle')),/com\.android\.tools\.build:gradle:8\.13\.0/);
const vars=read(join(android,'variables.gradle'));
assert.match(vars,/minSdkVersion\s*=\s*24/);
cpSync(join(lab,'android/probe'),module,{recursive:true});
const {execFileSync}=await import('node:child_process');
execFileSync(process.execPath,[join(dirname(new URL(import.meta.url).pathname),'stage-restored-driver-finish-controls.mjs'),module],{stdio:'inherit'});
execFileSync(process.execPath,[join(dirname(new URL(import.meta.url).pathname),'stage-restored-driver-voice-proof.mjs'),module],{stdio:'inherit'});
execFileSync(process.execPath,[join(dirname(new URL(import.meta.url).pathname),'stage-restored-driver-pin-handoff.mjs'),module],{stdio:'inherit'});
let mg=read(join(module,'build.gradle'));
mg=once(mg,"id 'com.android.library' version '9.0.1'","id 'com.android.library'");
mg=once(mg,"id 'org.jetbrains.kotlin.plugin.compose' version '2.3.20'","id 'org.jetbrains.kotlin.android' version '2.3.20'\n id 'org.jetbrains.kotlin.plugin.compose' version '2.3.20'");
mg+="\nkotlin { compilerOptions { jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17 } }\ndependencies {\n implementation 'io.github.rallista:valhalla-mobile:0.6.3'\n implementation 'io.github.rallista:valhalla-models:0.5.2'\n implementation 'io.github.rallista:valhalla-models-config:0.5.2'\n implementation 'com.stadiamaps:osrm-openapi:0.0.10'\n}\n";
write(join(module,'build.gradle'),mg);
const settings=join(android,'settings.gradle');
assert.ok(!read(settings).includes('pluginManagement'));
write(settings,"pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }\n"+read(settings)+"\ninclude ':navigation-probe'\n");
const gradle=join(android,'app/build.gradle');
let g=read(gradle);
g=once(g,'minSdkVersion rootProject.ext.minSdkVersion','minSdkVersion 25 // HML compile-only, no production support policy change');
assert.ok(!g.includes('coreLibraryDesugaringEnabled'));
g=once(g,'    defaultConfig {','    compileOptions { coreLibraryDesugaringEnabled true }\n    defaultConfig {');
g=once(g,'dependencies {',"dependencies {\n    coreLibraryDesugaring 'com.android.tools:desugar_jdk_libs:2.1.5'\n    implementation project(':navigation-probe')");
write(gradle,g);
const native=join(module,'src/main/java/br/com/apois/navigation/lab');
for(const [dir,file] of [['launch-vale','ValeOfflineResolver.kt'],['launch-vale','ValeRuntimePack.kt'],['launch-vale','ValeNativeHostLifecycle.kt'],['pack-store','OfflinePackStore.kt']]){
 const target=join(native,file);assert.ok(!existsSync(target));cpSync(join(lab,dir,file),target);
}
const pins={
 'apois-regional/manifest.json':'367c0104a8a5de7f11bdf2c965eb91a73e1cf21b5a3809f78f53e7170b7cdebb',
 'apois-regional/vale.pmtiles':'18dc74cfea6ab6a8365b48df0731173b794825b108ed1f72db740ed16c3490fe',
 'apois-vale-data/graph.tar':'38cf6df5fdd080ac4feb5c053a417fb4b814119765bc8214ad7593da985a1433',
 'apois-vale-data/search.json':'9864919ce496184b917818f56d00406ef367c1987cdf37f24cc524c324bc08fa'
};
const data=new Map();
function collect(name,hash,bytes){
 assert.match(name,/^(apois-regional\/(?:manifest\.json|vale\.pmtiles|style\.json|OSM-NOTICE\.txt|LICENSE-Open-Sans\.txt|glyphs\/Open Sans Regular\/\d+-\d+\.pbf)|apois-vale-data\/(?:graph\.tar|search\.json))$/);
 const file=join(assets,name);assert.equal(file,realpathSync(file));assert.ok(statSync(file).size<=16*1024*1024);
 const b=readFileSync(file);assert.equal(sha(b),hash);if(bytes!==undefined)assert.equal(b.length,bytes);data.set(name,b);
}
for(const [name,hash] of Object.entries(pins))collect(name,hash);
const m=JSON.parse(data.get('apois-regional/manifest.json'));
assert.equal(m.pack_id,'8b27746f727f258c8180c0d3a1c917c62f14a94c083025767eef4ec7682dba40');
assert.ok(Array.isArray(m.files)&&m.files.length<=36);
for(const f of m.files)collect('apois-regional/'+f.path,f.sha256,f.bytes);
assert.ok([...data.values()].reduce((n,b)=>n+b.length,0)<=32*1024*1024);
for(const [name,b] of data){const dest=join(app,'assets',name);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,b,{flag:'wx'});}
const {confirmedOnlyPlugin}=await import(pathToFileURL(join(lab,'host-compat/confirmed-only-plugin.mjs')).href);
const rename=s=>once(s,'package br.com.apois.navigation.compat.lab;','package br.com.apois.parceiro;');
const confirmedPlugin=once(rename(confirmedOnlyPlugin(read(join(lab,'host-compat/ApoisNavigationLabPlugin.java')))), '}, () -> call.reject("Confirmed navigation opening not acknowledged"));','}, () -> call.reject("Confirmed navigation opening not acknowledged"),getBridge().getWebView());');
writeFileSync(join(j,'ApoisConfirmedNavigationPlugin.java'),confirmedPlugin,{flag:'wx'});
writeFileSync(join(j,'ConfirmedNavigationRequest.java'),rename(read(join(lab,'host-compat/ConfirmedNavigationRequest.java'))),{flag:'wx'});
const mainPath=join(j,'MainActivity.java');let main=read(mainPath);
assert.ok(!main.includes('void onDestroy('));
main=once(main,'public class MainActivity extends BridgeActivity {','public class MainActivity extends BridgeActivity {\n    static final boolean APOIS_CONFIRMED_NAVIGATION_ENABLED=false;\n    private br.com.apois.navigation.lab.ValeNativeHostLifecycle.Attachment navigation;');
main=once(main,'        super.onCreate(savedInstanceState);','        if(APOIS_CONFIRMED_NAVIGATION_ENABLED)registerPlugin(ApoisConfirmedNavigationPlugin.class);\n        super.onCreate(savedInstanceState);\n        navigation=br.com.apois.navigation.lab.ValeNativeHostLifecycle.attach(this,APOIS_CONFIRMED_NAVIGATION_ENABLED,"fixture.invalid");');
const end=main.lastIndexOf('}');assert.ok(end>0);
main=main.slice(0,end)+'    @Override public void onDestroy(){\n        if(navigation!=null){navigation.close();navigation=null;}\n        super.onDestroy();\n    }\n'+main.slice(end);
write(mainPath,main);
// Passive GPS attachment stays completely inactive until a separately reviewed gate.
const {instrumentDriverService}=await import(pathToFileURL(join(lab,'host-compat/instrument-driver-gps.mjs')).href);
const gpsPath=join(j,'DriverLocationService.java');const raw=read(gpsPath);
let gps=instrumentDriverService(raw);
gps=once(gps,'    private void labGpsBegin() {','    private void labGpsBegin() {\n        if (!MainActivity.APOIS_CONFIRMED_NAVIGATION_ENABLED) return;');
assert.equal(raw.split('requestLocationUpdates(').length,gps.split('requestLocationUpdates(').length);
write(gpsPath,gps);
// Reuse the exact voice Java emitted by the successful restored web build.
// This is an explicit HML candidate replacement, not an official host change.
// Preserve the native plugin name and one existing engine, and verify the
// lab-reviewed generated bytes before adapting ONLY their Java package.
const voicePath=join(j,'DriverVoicePlugin.java');
const previousVoice=read(voicePath);
assert.ok(previousVoice.includes('@CapacitorPlugin(name = "DriverVoice")'));
assert.ok(previousVoice.includes('public void speak(PluginCall call)')&&previousVoice.includes('public void stop(PluginCall call)'));
assert.ok(!previousVoice.includes('SharedGuidanceAudio'));
const emitted=join(stage,'.work/partner-motorista/android-motorista/app/src/main/java/com/apois/motorista');
const voiceSource=read(join(emitted,'DriverVoicePlugin.java'));
const generationSource=read(join(emitted,'VoiceGeneration.java'));
assert.equal(sha(voiceSource),'8cb0ab1d7e186892a4bc6a523d91c86f0720a17f440c172a89385ee078b81843');
assert.equal(sha(generationSource),'73ba988496603b52c44154325a966cce9bf7116c8c625517534c56a10f0a5cc1');
const toPartner=s=>once(s,'package com.apois.motorista;','package br.com.apois.parceiro;');
const voice=toPartner(voiceSource),generation=toPartner(generationSource);
assert.deepEqual([...voice.matchAll(/@PluginMethod\s+public void (\w+)\(/g)].map(m=>m[1]).sort(),['prime','speak','stop']);
assert.equal((voice.match(/@CapacitorPlugin\(name = "DriverVoice"\)/g)||[]).length,1);
assert.equal((voice.match(/new TextToSpeech\(/g)||[]).length,2);
assert.equal((main.match(/registerPlugin\(DriverVoicePlugin.class\)/g)||[]).length,1);
for(const marker of ['generation.accepts(ticket)','SharedGuidanceAudio.INSTANCE.beforeLegacySpeech(this)','SharedGuidanceAudio.INSTANCE.stopForLegacy(this)','SharedGuidanceAudio.INSTANCE.uninstall(this)','result.put("stopped", stopped)','2200L','new Locale("pt", "BR")'])assert.ok(voice.includes(marker),marker);
write(voicePath,voice);
writeFileSync(join(j,'VoiceGeneration.java'),generation,{flag:'wx'});
// Exercise the generation guard in the actual target package, not just the lab.
const testDir=join(temp,'restored-partner-voice-test');
mkdirSync(testDir);
writeFileSync(join(testDir,'VoiceGenerationTest.java'),rename(read(join(lab,'host-compat/VoiceGenerationTest.java'))));
execFileSync('javac',['-d',testDir,join(j,'VoiceGeneration.java'),join(testDir,'VoiceGenerationTest.java')],{stdio:'inherit'});
execFileSync('java',['-cp',testDir,'br.com.apois.parceiro.VoiceGenerationTest'],{stdio:'inherit'});
const voiceReport={prime:true,stopAck:true,sharedEngine:true,pluginId:'DriverVoice',sourceSha256:sha(voiceSource),partnerSha256:sha(voice),generationSha256:sha(generation),physicalAudioValidated:false};
for(const [p,h] of Object.entries(protectedHashes))assert.equal(sha(readFileSync(join(app,p))),h,p);
assert.equal(read(join(android,'variables.gradle')),vars);
for(const marker of ['registerPlugin(DriverVoicePlugin.class)','registerPlugin(DriverLocationPlugin.class)','registerPlugin(CourierLocationPlugin.class)','registerPlugin(APOISExternalNavigationPlugin.class)','APOIS_ANDROID_WEBVIEW_OVERSCROLL_V1','APOISReturnBubble.show','APOISReturnBubble.externalNavigationClosed'])assert.ok(main.includes(marker),marker);
console.log('RESTORED_FULL_NATIVE_HOST_STAGED',JSON.stringify({assets:data.size,enabled:false,voiceReport,protectedFiles:protectedFiles.length,api25HmlOnly:true}));
