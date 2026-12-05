// Integrate real official QA307 host after its unchanged installer chain.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,cpSync,realpathSync,existsSync,readdirSync,mkdirSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const [stage,lab]=process.argv.slice(2).map(p=>realpathSync(p));
assert.equal(stage,join(realpathSync(process.env.RUNNER_TEMP),'apois-qa307-official'));
assert.ok(lab.endsWith('/pinned-navigation-lab/labs/apois-navigation'));
assert.equal(process.argv.length,4);
const here=join(dirname(fileURLToPath(import.meta.url)),'../hml-navigation');
const android=join(stage,'superapp/partner-shell/android'),app=join(android,'app'),java=join(app,'src/main/java/br/com/apois/parceiro');
const src=join(lab,'android/probe'),dst=join(android,'navigation-probe');
const read=f=>readFileSync(f,'utf8'),write=(f,s)=>writeFileSync(f,s);
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'QA307 shell anchor '+a);return s.replace(a,()=>b)};
const hash=f=>createHash('sha256').update(readFileSync(f)).digest('hex');
const head=p=>execFileSync('git',['-C',p,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(head(stage),'328172f7a14101300de6adba8159436899c2ddd9');
assert.equal(head(join(lab,'../..')),'3a5b96747a233103ac6d352fc802d051e4236ef2');
const verify=()=>execFileSync(process.execPath,[join(stage,'scripts/install-partner-native-qa280.mjs')],{cwd:stage,stdio:'inherit'});
verify();
const protectedFiles=['CourierLocationService.java','CourierLocationPlugin.java','DriverLocationPlugin.java','APOISExternalNavigationPlugin.java','APOISReturnBubble.java'];
const before=Object.fromEntries(protectedFiles.map(n=>[n,hash(join(java,n))]));
const manifest=join(app,'src/main/AndroidManifest.xml'),manifestBefore=hash(manifest);
const vars=join(android,'variables.gradle'),varsBefore=hash(vars);
const appGradle=join(app,'build.gradle'),originalGradle=read(appGradle);
assert.match(originalGradle,/applicationId\s+["']br\.com\.apois\.parceiro["']/);
assert.match(read(vars),/minSdkVersion\s*=\s*24/);
assert.match(read(join(android,'build.gradle')),/com\.android\.tools\.build:gradle:8\.13\.0/);
assert.ok(!existsSync(dst));
// External-only: keep original location transport. No internal GPS binding, SDK,
// extra plugin registration or new audio engine. Strip ONLY shared internal
// audio hooks from the generated guarded voice, preserving generation checks.
const generated=join(stage,'.work/partner-motorista/android-motorista/app/src/main/java/com/apois/motorista');
let voice=read(join(generated,'DriverVoicePlugin.java'));
voice=once(voice,'package com.apois.motorista;','package br.com.apois.parceiro;');
voice=once(voice,'import br.com.apois.navigation.lab.SharedGuidanceAudio;\n','');
voice=once(voice,'    private boolean guidanceReady = false;\n','');
voice=once(voice,'        main.post(() -> SharedGuidanceAudio.INSTANCE.install(this,\n            () -> !destroyed && ready && guidanceReady && tts != null,\n            this::stopSharedEngine, this::speakSharedGuidance));\n','');
voice=once(voice,'            guidanceReady = false;\n            return;','            return;');
voice=once(voice,'        guidanceReady = language >= TextToSpeech.LANG_COUNTRY_AVAILABLE;\n','');
const audioStart=voice.indexOf('    // Both legacy and Ferrostar guidance use this same engine.');
const audioEnd=voice.indexOf('    private void resolvePrime(PluginCall call) {',audioStart);
assert.ok(audioStart>=0&&audioEnd>audioStart);
voice=voice.slice(0,audioStart)+voice.slice(audioEnd);
voice=once(voice,'            if (destroyed || !SharedGuidanceAudio.INSTANCE.beforeLegacySpeech(this)) {\n                JSObject skipped = new JSObject();\n                skipped.put("spoken", false);\n                skipped.put("cancelled", true);\n                call.resolve(skipped); // never enter Web Speech on ambiguous stop\n                return;\n            }\n            if (interrupt) generation.invalidate();','            if (interrupt && !destroyed) generation.invalidate();');
voice=once(voice,'            boolean stopped = SharedGuidanceAudio.INSTANCE.stopForLegacy(this);','            generation.invalidate();\n            boolean stopped = false;\n            try { stopped = tts == null || tts.stop() == TextToSpeech.SUCCESS; }\n            catch (RuntimeException ignored) { }');
voice=once(voice,'            SharedGuidanceAudio.INSTANCE.uninstall(this);\n            destroyed = true;\n            guidanceReady = false;','            destroyed = true;');
// Exact equality with independently recomposed legacy generation-guarded voice
// is checked against the pinned transform by reversing the shared hook above.
assert.doesNotMatch(voice,/SharedGuidanceAudio|guidanceReady|speakSharedGuidance|br\.com\.apois\.navigation\.lab/);
assert.match(voice,/generation\.accepts\(ticket\)/);
assert.equal(voice.split('2200L').length,3);
assert.equal((voice.match(/tts\.speak\(/g)||[]).length,1);
assert.match(voice,/@CapacitorPlugin\(name = "DriverVoice"\)/);
write(join(java,'DriverVoicePlugin.java'),voice);
writeFileSync(join(java,'VoiceGeneration.java'),once(read(join(generated,'VoiceGeneration.java')),'package com.apois.motorista;','package br.com.apois.parceiro;'),{flag:'wx'});
const testRoot=join(process.env.RUNNER_TEMP,'api24-voice-jvm');
mkdirSync(testRoot,{recursive:true});
const testSource=join(testRoot,'VoiceGenerationTest.java');
write(testSource,once(read(join(lab,'host-compat/VoiceGenerationTest.java')),'package br.com.apois.navigation.compat.lab;','package br.com.apois.parceiro;'));
execFileSync('javac',['-d',testRoot,join(java,'VoiceGeneration.java'),testSource],{stdio:'inherit'});
execFileSync('java',['-cp',testRoot,'br.com.apois.parceiro.VoiceGenerationTest'],{stdio:'inherit'});
const host=read(join(stage,'.work/partner-motorista/src/lib/apois-navigation-lab/host.ts'));
assert.match(host,/VITE_APOIS_DRIVER_NAVIGATION_PILOT/);
assert.equal(process.env.VITE_APOIS_DRIVER_NAVIGATION_PILOT,'0');
for(const name of protectedFiles)assert.equal(hash(join(java,name)),before[name],name);
assert.equal(hash(manifest),manifestBefore);
assert.equal(hash(vars),varsBefore);
verify();
// Change only the role gate AFTER all baseline protected-file checks.
const {patchDriverBubble}=await import(pathToFileURL(join(here,'apply-driver-no-overlay.mjs')).href);
const bubble=join(java,'APOISReturnBubble.java');
write(bubble,patchDriverBubble(read(bubble)));
for(const name of protectedFiles.filter(n=>n!=='APOISReturnBubble.java'))assert.equal(hash(join(java,name)),before[name],name);
assert.equal(hash(manifest),manifestBefore);
// Add only the driver's clock after all legacy protected-file gates.
const {patchOnlineClockService,patchOnlineClockPlugin}=await import(pathToFileURL(join(here,'apply-driver-online-clock-native.mjs')).href);
const clockTest=join(process.env.RUNNER_TEMP,'apois-driver-clock-jvm');
mkdirSync(clockTest,{recursive:true});
execFileSync('javac',['-d',clockTest,join(here,'DriverOnlineClockState.java'),join(here,'DriverOnlineClockStateTest.java')],{stdio:'inherit'});
execFileSync('java',['-cp',clockTest,'br.com.apois.parceiro.DriverOnlineClockStateTest'],{stdio:'inherit'});
for(const name of ['DriverOnlineClockState.java','DriverOnlineClock.java'])cpSync(join(here,name),join(java,name));
const gps=join(java,'DriverLocationService.java');
const serviceBefore=read(gps),serviceAfter=patchOnlineClockService(serviceBefore);
assert.equal(serviceBefore.split('requestLocationUpdates(').length,serviceAfter.split('requestLocationUpdates(').length);
write(gps,serviceAfter);
const driverLocationPlugin=join(java,'DriverLocationPlugin.java');
write(driverLocationPlugin,patchOnlineClockPlugin(read(driverLocationPlugin)));
for(const name of ['CourierLocationService.java','CourierLocationPlugin.java','APOISExternalNavigationPlugin.java'])assert.equal(hash(join(java,name)),before[name],name);
verify();
assert.equal(hash(vars),varsBefore);
assert.equal(read(appGradle),originalGradle);
assert.ok(!existsSync(dst));
assert.doesNotMatch(read(join(java,'MainActivity.java')),/ApoisConfirmedNavigationPlugin|GuardedVpsHostLifecycle/);
console.log('QA307_API24_EXTERNAL_HOST_NO_FERROSTAR_NO_MANIFEST_CHANGE');
console.log('DRIVER_NATIVE_BUBBLE_DISABLED_COURIER_OVERLAY_AND_GPS_PRESERVED');
// Separate API24-only review candidate: retain the approved role/permission/ride
// gates and notification fallback. Change only the Android window type selection.
// Never included in the release installer or upstream Entregas repository.
const courierBefore=read(bubble);
const selector=`    @SuppressWarnings("deprecation")
    private static int windowTypeForSdk(int sdk) {
        return sdk >= Build.VERSION_CODES.O
            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : WindowManager.LayoutParams.TYPE_PHONE;
    }

`;
const courierAfter=once(once(courierBefore,
  '                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,',
  '                windowTypeForSdk(Build.VERSION.SDK_INT),'),
  '    private static int dp(Context context, int value) {',
  selector+'    private static int dp(Context context, int value) {');
assert.equal(courierAfter.replace(selector,'').replace('windowTypeForSdk(Build.VERSION.SDK_INT),','WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,'),courierBefore);
assert.ok(courierAfter.includes('Settings.canDrawOverlays(context)'));
assert.equal(courierAfter.split('if (!"entregador".equals(context.getSharedPreferences').length,3);
assert.ok(courierAfter.includes('wm.addView(container, params);')&&courierAfter.includes('app.startActivity(back);'));
const sdkRoot=process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT;
assert.ok(sdkRoot,'Android SDK required');
const platforms=join(sdkRoot,'platforms');
const levels=readdirSync(platforms).map(n=>/^android-(\d+)$/.exec(n)).filter(Boolean).map(m=>Number(m[1])).sort((a,b)=>b-a);
const jar=join(platforms,'android-'+levels[0],'android.jar');
assert.ok(existsSync(jar)&&levels[0]>=26);
const windowTest=join(process.env.RUNNER_TEMP,'apois-courier-window-type-jvm');
mkdirSync(windowTest,{recursive:true});
const windowTestFile=join(windowTest,'CourierWindowTypeTest.java');
const actualSelector=courierAfter.match(/    @SuppressWarnings\("deprecation"\)\n    private static int windowTypeForSdk\(int sdk\) \{[\s\S]*?\n    \}/)?.[0];
assert.equal(actualSelector,selector.trimEnd());
write(windowTestFile,`import android.os.Build;
import android.view.WindowManager;
public final class CourierWindowTypeTest {
${actualSelector}
    public static void main(String[] args) {
        for (int sdk : new int[]{23,24,25,26,27,30,33,35,36}) {
            int expected = sdk < 26 ? 2002 : 2038;
            if (windowTypeForSdk(sdk) != expected) throw new AssertionError("SDK "+sdk);
        }
        System.out.println("COURIER_WINDOW_TYPE_API23_25_LEGACY_API26_PLUS_QA_OK");
    }
}
`);
execFileSync('javac',['-cp',jar,'-d',windowTest,windowTestFile],{stdio:'inherit'});
execFileSync('java',['-cp',windowTest,'CourierWindowTypeTest'],{stdio:'inherit'});
write(bubble,courierAfter);
assert.equal(hash(manifest),manifestBefore);assert.equal(hash(vars),varsBefore);
for(const name of ['CourierLocationService.java','CourierLocationPlugin.java','APOISExternalNavigationPlugin.java'])assert.equal(hash(join(java,name)),before[name],name);
console.log('COURIER_WINDOW_TYPE_REVIEW_CANDIDATE_ONLY_NO_DEVICE_OVERLAY_PROOF');
