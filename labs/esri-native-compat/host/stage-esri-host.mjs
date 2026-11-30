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
assert.match(mg,/defaultConfig\s*\{\s*minSdk\s*=\s*29\s*\}/);
mg+="\ndependencies { implementation 'com.esri:arcgis-maps-kotlin:200.8.3'; implementation 'com.squareup.okhttp3:okhttp:4.12.0'; testImplementation 'com.squareup.okhttp3:mockwebserver:4.12.0' }\n";
write(g,mg);
const root=join(android,'build.gradle');
let rg=read(root);
assert.ok(!rg.includes('esri.jfrog.io'));
const repoAnchor='allprojects {';
assert.ok(rg.includes(repoAnchor));
const i=rg.indexOf(repoAnchor),j=rg.indexOf('repositories {',i);
assert.ok(j>i);
rg=rg.slice(0,j)+rg.slice(j).replace('repositories {','repositories {\n        maven { url "https://esri.jfrog.io/artifactory/arcgis"; content { includeGroup("com.esri") } }');
write(root,rg);
const ag=join(android,'app/build.gradle');
write(ag,once(read(ag),'minSdkVersion 25 // HML compile-only, no production support policy change','minSdkVersion 29 // Esri HML compile-only, no production support policy change'));
for(const kind of ['main','test']){
 const rel='src/'+kind+'/java/br/com/apois/esri/lab';
 const dst=join(module,rel);
 assert.ok(!existsSync(dst));cpSync(join(lab,'probe',rel),dst,{recursive:true});
 if(kind==='main')for(const file of ['EsriHostIngress.kt','EsriSharedSpeech.kt','EsriHostAttachment.kt','EsriRideVerification.kt','EsriHostOpening.kt','EsriPanelMount.kt','EsriNativeTransport.kt','EsriTargetResolver.kt','EsriOriginalHost.kt','EsriLocalVoiceProof.kt'])cpSync(join(lab,'host',file),join(dst,file));
}
const testDir=join(module,'src/test/java/br/com/apois/esri/lab');
cpSync(join(lab,'host','EsriRideVerificationTest.kt'),join(testDir,'EsriRideVerificationTest.kt'));
// Reuse the existing private HttpReads implementation unchanged: add one
// native-only verified-state method in the disposable reviewed source copy.
const readerPath=join(module,'src/main/java/br/com/apois/navigation/lab/NativeSupabaseRideReader.kt');
const readerBytes=readFileSync(readerPath);
const readerBlob=createHash('sha1').update('blob '+readerBytes.length+'\0').update(readerBytes).digest('hex');
assert.equal(readerBlob,'42193427166bb800985582e910d5c93b9b14ba81');
const reader=read(readerPath);
const method=`    internal suspend fun esriIdentity(stamp:NativeDriverReadSource.Stamp):RoutingIdentity? {
        if(!NativeDriverReadSource.current(stamp))return null
        val capture=NativeDriverReadSource.capture()?:return null
        return try {
            val reads=HttpReads(approvedReadBase(capture.base,approvedHost),capture)
            withTimeoutOrNull(5000L){
                val user=reads.userId()?.takeIf{nativeRideUuid.matches(it)}?:return@withTimeoutOrNull null
                val profile=reads.profile()?:return@withTimeoutOrNull null
                if(profile.profileUserId!=user||!nativeRideUuid.matches(profile.driverId)||reads.userId()!=user||
                    !NativeDriverReadSource.current(capture)||!NativeDriverReadSource.current(stamp))return@withTimeoutOrNull null
                RoutingIdentity(user,profile.profileUserId,profile.driverId)
            }
        }catch(e:CancellationException){throw e}catch(_:Exception){null}
    }
    internal suspend fun verifyEsriState(rideId:String,expected:RoutingIdentity,stamp:NativeDriverReadSource.Stamp):br.com.apois.esri.lab.EsriVerifiedState? {
        if(!NativeDriverReadSource.current(stamp))return null
        val capture=NativeDriverReadSource.capture()?:return null
        return try {
            val base=approvedReadBase(capture.base,approvedHost)
            val reads=HttpReads(base,capture)
            withTimeoutOrNull(5_000L) {
                br.com.apois.esri.lab.verifyEsriRideState(reads,rideId,expected,
                    {NativeDriverReadSource.current(capture)&&NativeDriverReadSource.current(stamp)},
                    android.os.SystemClock::elapsedRealtime)
            }
        } catch(e:CancellationException){throw e} catch(_:Exception){null}
    }
`;
write(readerPath,once(reader,'    private class HttpReads(',method+'    private class HttpReads('));
const main=join(native,'MainActivity.java');
let m=read(main);
m=once(m,'static final boolean APOIS_CONFIRMED_NAVIGATION_ENABLED=false;','static final boolean APOIS_CONFIRMED_NAVIGATION_ENABLED=false;\n    static final boolean APOIS_ESRI_NAVIGATION_ENABLED=false;');
m=once(m,'if(APOIS_CONFIRMED_NAVIGATION_ENABLED)registerPlugin(ApoisConfirmedNavigationPlugin.class);',
 'if(APOIS_ESRI_NAVIGATION_ENABLED && !APOIS_CONFIRMED_NAVIGATION_ENABLED && br.com.apois.esri.lab.EsriSdkNetwork.install(this))registerPlugin(ApoisEsriNavigationPlugin.class);\\n        else if(APOIS_CONFIRMED_NAVIGATION_ENABLED && !APOIS_ESRI_NAVIGATION_ENABLED)registerPlugin(ApoisConfirmedNavigationPlugin.class);'.replace('\\n','\n'));
const esriPlugin=join(native,'ApoisEsriNavigationPlugin.java');
assert.ok(!existsSync(esriPlugin));cpSync(join(lab,'host','ApoisEsriNavigationPlugin.java'),esriPlugin);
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
