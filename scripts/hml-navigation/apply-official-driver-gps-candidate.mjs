// Source-only overlay for the pinned driver service; no APK installation.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
export function patchDriverGps(source){
 assert.match(source,/^package (?:com\.apois\.motorista|br\.com\.apois\.parceiro);/m);
 assert.ok(!source.includes('OfficialDriverGpsBinding'),'already patched');
 const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'anchor drift: '+a);return s.replace(a,()=>b)};
 let s=source;
 const api='br.com.apois.navigation.lab.OfficialDriverGpsBinding';
 // Source may restart on the same instance; stop before replacing credentials.
 s=once(s,'        supabaseUrl = normalizeUrl(intent.getStringExtra(EXTRA_SUPABASE_URL));',
  '        try { '+api+'.stop(this); } catch (RuntimeException | LinkageError ignored) { }\n        supabaseUrl = normalizeUrl(intent.getStringExtra(EXTRA_SUPABASE_URL));');
 // The existing network worker can refresh accessToken. The supplier reads
 // that variable live; volatile visibility prevents a stale main-thread read.
 s=once(s,'    private String accessToken;','    private volatile String accessToken;');
 const token=source.includes('private void loadPersistedSessionTokens()')?'() -> getSharedPreferences(SESSION_PREFS, MODE_PRIVATE).getString(SESSION_ACCESS_KEY, "")':'() -> accessToken';
 s=once(s,'        startLocationUpdates();','        startLocationUpdates();\n        if (tracking) { try { '+api+'.start(this, supabaseUrl, publishableKey, '+token+'); } catch (RuntimeException | LinkageError ignored) { } }');
 // Observe only fresh callbacks, never the saved location buffer or heartbeat.
 const after=source.includes('                qa235CheckPickupArrival(location);')?'                qa235CheckPickupArrival(location);':'                queuePresenceSync(true, location);';
 s=once(s,after,after+'\n                if (tracking) { try { '+api+'.publish(DriverLocationService.this, location); } catch (RuntimeException | LinkageError ignored) { } }');
 s=once(s,'    private void stopFromDriverAction() {','    private void stopFromDriverAction() {\n        try { '+api+'.stop(this); } catch (RuntimeException | LinkageError ignored) { }');
 s=once(s,'    public void onDestroy() {','    public void onDestroy() {\n        try { '+api+'.stop(this); } catch (RuntimeException | LinkageError ignored) { }');
 return s;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const path=realpathSync(process.argv[2]);
 assert.ok(path.endsWith('/pinned-driver-source/android-motorista/app/src/main/java/com/apois/motorista/DriverLocationService.java'),'disposable pinned source required');
 writeFileSync(path,patchDriverGps(readFileSync(path,'utf8')));
 console.log('OFFICIAL_DRIVER_PASSIVE_GPS_SOURCE_OVERLAY_ONLY');
}
