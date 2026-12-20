// Apply to the final disposable production-private workspace, after BHO973.
import assert from 'node:assert/strict';
import {readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

function once(s, before, after) {
  assert.equal(s.split(before).length, 2, 'BHO1155 anchor changed: '+before);
  return s.replace(before, () => after);
}

export function keeper(s) {
  // Never compete with the screen for the native ticket or start a second
  // (browser) presence publisher when Android fails closed. Keep web fallback.
  const begin='      if (isNativeAndroidDriverLocation()) {';
  const end='      if (typeof navigator === "undefined" || !("geolocation" in navigator) || !desiredOnlineRef.current) return;';
  assert.equal(s.split(begin).length,2);
  assert.equal(s.split(end).length,2);
  assert.ok(s.indexOf(begin)<s.indexOf('await startNativeDriverLocation()') && s.indexOf('await startNativeDriverLocation()')<s.indexOf(end));
  s=s.slice(0,s.indexOf(begin))+s.slice(s.indexOf(end));
  s=once(s,'  startNativeDriverLocation,\n','');
  s=once(s,'  const nativeRef = useRef(false);\n','');
  const start='  const startTracking = useCallback(async () => {';
  s=once(s,start,start+'\n    if (isNativeAndroidDriverLocation()) return; // BHO1155: useDriverBroadcast owns Android');
  // Logout and explicit offline still have to work away from the map. A React
  // cleanup on its own is not a driver request to terminate an active ride.
  s=once(s,'  const stopTracking = useCallback(() => {','  const stopTracking = useCallback((dispose = false) => {');
  s=once(s,'    if (nativeRef.current) {\n      nativeRef.current = false;', '    if (!dispose && isNativeAndroidDriverLocation()) {');
  s=once(s,'      stopTracking();\n      latestRef.current = null;\n      pendingSyncRef.current = null;',
           '      stopTracking(true);\n      latestRef.current = null;\n      pendingSyncRef.current = null;');
  assert.doesNotMatch(s,/startNativeDriverLocation|nativeRef/);
  return s;
}

export function broadcast(s) {
  for (const marker of ['APOIS_BHO968_PRESENCE','background_location_unavailable_offline_unconfirmed','apois:driver-home-presence-confirmed','SIGNED_OUT']) assert.ok(s.includes(marker),marker);
  s=once(s,'  startNativeDriverLocation,','  startNativeDriverLocation,\n  ownsNativeGps973,');
  s=once(s,'      void startNativeDriverLocation()',`      const ticket1155 = {revision: 0, sent: false};
      const current1155 = () => nativeLifecycleVersionRef.current === lifecycleVersion;
      void startNativeDriverLocation(ticket1155, current1155)`);
  s=once(s,'            if (started) await stopNativeDriverLocation().catch(() => undefined);',
           '            if (started) await stopNativeDriverLocation(ticket1155).catch(() => undefined);');
  s=once(s,'          if (!started) {','          if (!ownsNativeGps973(ticket1155)) return;\n          if (!started) {');
  s=once(s,'        .catch(async (error: unknown) => {\n          if (nativeLifecycleVersionRef.current === lifecycleVersion) {',
           '        .catch(async (error: unknown) => {\n          if (current1155() && ownsNativeGps973(ticket1155)) {');
  assert.equal(s.split('            const offlineConfirmed = await setPresence(false, null);').length,3);
  return s.replaceAll('            const offlineConfirmed = await setPresence(false, null);',`            const offlineConfirmed = await setPresence(false, null);
            if (!current1155() || !ownsNativeGps973(ticket1155)) return;`);
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const root=realpathSync(process.argv[2]);
  assert.ok(root.endsWith(join('.work','partner-motorista')));
  function file(relative) {
    const p=join(root,'src',relative);
    assert.equal(realpathSync(p),p);
    return p;
  }
  const k=file('components/DriverPresenceKeeper.tsx'), b=file('hooks/useDriverBroadcast.ts');
  const n=readFileSync(file('lib/driverNativeLocation.ts'),'utf8');
  for (const marker of ['APOIS_BHO973_NATIVE_OWNER','ownsNativeGps973','ready973 && !ready973()', 'result.started === true']) assert.ok(n.includes(marker),marker);
  const k2=keeper(readFileSync(k,'utf8')), b2=broadcast(readFileSync(b,'utf8'));
  writeFileSync(k,k2);
  writeFileSync(b,b2);
  console.log('BHO1155_SINGLE_DRIVER_ANDROID_START');
}
