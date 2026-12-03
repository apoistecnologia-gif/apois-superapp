// Only passenger disposable HML workspace. Do not change permission policy,
// notification recipients, Supabase RPCs or ride/financial behavior.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
function one(s,a,b){assert.equal(s.split(a).length,2,'native lifecycle anchor drift: '+a);return s.replace(a,b);}
export function patchPush(s){
 s=one(s,'return mod.PushNotifications;','// APOIS_NATIVE_PUSH_PROXY_WRAPPER_V1: never resolve a Promise with the Capacitor proxy itself.\n  return { plugin: mod.PushNotifications };');
 const anchor='const PushNotifications = await loadPlugin();';
 assert.equal(s.split(anchor).length-1,3,'push loader consumers drift');
 s=s.replaceAll(anchor,'const { plugin: PushNotifications } = await loadPlugin();');
 // The original superapp explicitly disables the module's ride push registration.
 // With the proxy repaired, register() would otherwise reach native Firebase.
 s=one(s,'export const initializePush = async (): Promise<PushState> => {',
  'export const initializePush = async (): Promise<PushState> => {\n  if (import.meta.env["VITE_APOIS_SUPERAPP_RIDES_PUSH_ENABLED"] === "0") {\n    setState({ status: "unsupported", token: null, lastError: null });\n    return state;\n  }');
 return s;
}
function patchPermissionBoundary(s){
 const one=(v,a,b)=>{if(v.split(a).length!==2)throw Error("GPS permission anchor drift: "+a);return v.replace(a,()=>b)};
 // No cached fix on startup; never expose cached coordinates while permission is unconfirmed.
 const cacheStart=s.indexOf("const readCachedLocation = (): LocationData | null => {");
 const cacheEnd=s.indexOf("const classifyLocationError =",cacheStart);
 if(cacheStart<0||cacheEnd<0)throw Error("GPS cache anchor drift");
 s=s.slice(0,cacheStart)+s.slice(cacheEnd);
 s=one(s,"useState<LocationData | null>(() => readCachedLocation())","useState<LocationData | null>(null)");
 // On startup denial the original native hardener explicitly suppressed the error.
 s=one(s,'if (active && mountedRef.current && permission !== "denied") {\n          setError("Permita a localização precisa para mostrarmos seu ponto exato no mapa.");','if (active && mountedRef.current) {\n          setLocation(null);\n          setError(permission === "denied" ? "Localização não autorizada. Permita o acesso nas configurações do aparelho." : "Permita a localização precisa para mostrarmos seu ponto exato no mapa.");');
 // Block the provider's two public aliases while permission is not granted.
 s=one(s,"        location,\n        currentPosition: location,",'        location: permissionState === "granted" ? location : null,\n        currentPosition: permissionState === "granted" ? location : null,');
 return s;
}
export function patchGpsWatch(s){
 const start='  useEffect(() => {\n    mountedRef.current = true;';
 const stop='  }, [checkPermissions, refreshLocation, updateLocationState]);';
 const a=s.indexOf(start),b=s.indexOf(stop,a);
 assert.ok(a>=0&&b>a&&s.indexOf(start,a+1)<0,'location watcher effect drift');
 let effect=s.slice(a,b+stop.length);
 effect=one(effect,start,start+'\n    // APOIS_NATIVE_GPS_WATCH_LEASE_V1: effect-local ownership survives React remounts.\n    let active = true;');
 effect=effect.replaceAll('if (!mountedRef.current','if (!active || !mountedRef.current');
 effect=effect.replaceAll('if (mountedRef.current','if (active && mountedRef.current');
 effect=one(effect,'watchIdRef.current = await Geolocation.watchPosition(','const watchId = await Geolocation.watchPosition(');
 effect=one(effect,'      } catch (watchError) {','        // A registration may finish after cleanup. Release that exact native watch.\n        if (!active || !mountedRef.current) {\n          await Geolocation.clearWatch({ id: watchId }).catch(() => {});\n          return;\n        }\n        watchIdRef.current = watchId;\n      } catch (watchError) {');
 effect=one(effect,'      mountedRef.current = false;','      active = false;\n      mountedRef.current = false;');
 effect=one(effect,'if (watchId) void Geolocation.clearWatch({ id: watchId });','if (watchId) void Geolocation.clearWatch({ id: watchId }).catch(() => {});');
 return s.slice(0,a)+effect+s.slice(b+stop.length);
}
// GPS remains the automatic default. Resume and online events re-check permission
// and restart the native watcher without prompting a second time.
export function patchGpsRecovery(s){
 s=one(s,'  const mountedRef = useRef(true);',`  const mountedRef = useRef(true);
  const startupPermissionAskedRef = useRef(false);
  const [watchEpoch,setWatchEpoch]=useState(0);
  const lastRecoveryRef=useRef(0);
  const permissionRef=useRef<LocationPermissionState>("unknown");
  const latestAcceptedFixRef=useRef(0);
  const publishPermission=useCallback((value:LocationPermissionState)=>{
    permissionRef.current=value;
    setPermissionState(value);
    if(value!=="granted"){
      latestAcceptedFixRef.current=0;
      setLocation(null);
    }
  },[]);`);
 // All actual permission publishers use the same synchronous boundary.
 const before='setPermissionState(';
 const count=s.split(before).length-1;
 assert.ok(count>=6,'GPS permission publisher drift');
 s=s.replaceAll(before,'publishPermission(');
 s=one(s,'permissionRef.current=value;\n    publishPermission(value);','permissionRef.current=value;\n    setPermissionState(value);');
 s=one(s,'    if (!mountedRef.current) return false;','    if (!mountedRef.current || permissionRef.current!=="granted") return false;\n    if (!Number.isFinite(nextLocation.timestamp) || Date.now()-nextLocation.timestamp>30000 || nextLocation.timestamp>Date.now()+5000 || nextLocation.timestamp<latestAcceptedFixRef.current) return false;\n    latestAcceptedFixRef.current=nextLocation.timestamp;');
 s=one(s,'      if (permission === "prompt" || permission === "unknown") {\n        try {','      const allowInitialPrompt=!startupPermissionAskedRef.current;\n      startupPermissionAskedRef.current=true;\n      if ((permission === "prompt" || permission === "unknown") && allowInitialPrompt) {\n        try {');
 s=one(s,'      if (normalized === "granted") {\n        await refreshLocation();','      if (normalized === "granted") {\n        setWatchEpoch(n=>n+1);\n        await refreshLocation();');
 s=one(s,'  }, [checkPermissions, refreshLocation, updateLocationState]);',`  }, [checkPermissions, refreshLocation, updateLocationState, watchEpoch, publishPermission]);

  useEffect(()=>{
    const recover=(event:Event)=>{
      if(document.visibilityState!=="visible")return;
      const now=Date.now();
      if(event.type==="online"&&permissionRef.current==="granted"&&watchIdRef.current&&now-latestAcceptedFixRef.current<=30000)return;
      if(now-lastRecoveryRef.current<1500)return;
      lastRecoveryRef.current=now;
      // Do not expose old coordinates until permission is checked again.
      publishPermission("unknown");
      setWatchEpoch(n=>n+1);
    };
    document.addEventListener("visibilitychange",recover);
    window.addEventListener("online",recover);
    return ()=>{
      document.removeEventListener("visibilitychange",recover);
      window.removeEventListener("online",recover);
    };
  },[publishPermission]);
  useEffect(()=>{
    if(!location||permissionState!=="granted")return;
    const timestamp=location.timestamp;
    const timer=setTimeout(()=>{
      if(latestAcceptedFixRef.current!==timestamp)return;
      setLocation(null);
      if(document.visibilityState==="visible"&&permissionRef.current==="granted")void refreshLocation();
    },Math.max(0,60000-(Date.now()-timestamp)));
    return ()=>clearTimeout(timer);
  },[location,permissionState,refreshLocation]);`);
 // No old persisted coordinates are needed by this provider.
 s=one(s,'    try {\n      window.localStorage.setItem(LAST_LOCATION_KEY, JSON.stringify(nextLocation));\n    } catch {\n      // Location remains usable even when storage is unavailable.\n    }','    // Never persist a physical GPS fix as a future automatic pickup.');
 const cacheKeyLines=[...s.matchAll(/^const LAST_LOCATION_KEY\s*=\s*[^\r\n]+;\s*$/gm)];
 assert.equal(cacheKeyLines.length,1,'GPS storage key declaration drift');
 assert.equal(s.split('LAST_LOCATION_KEY').length,2,'unexpected physical GPS storage key consumer');
 s=s.replace(cacheKeyLines[0][0],'');
 return s;
}
export function patchGps(s){return patchGpsRecovery(patchPermissionBoundary(patchGpsWatch(s)));}
export function apply(root){
 root=realpathSync(root);
 assert.ok(root.replaceAll('\\','/').endsWith('/.work/corridas'));
 const files=[['src/services/push/push-service.ts',patchPush],['src/hooks/use-location.tsx',patchGps]];
 const changes=files.map(([name,fn])=>{const path=resolve(root,name);return [path,fn(readFileSync(path,'utf8'))];});
 for(const [path,source] of changes)writeFileSync(path,source,'utf8');
 console.log('APOIS_PASSENGER_NATIVE_PUSH_AND_GPS_LIFECYCLE_PATCHED');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))apply(process.argv[2]);
