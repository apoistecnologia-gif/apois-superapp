import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const [root,transport]=process.argv.slice(2);
assert.ok(root&&transport&&fs.realpathSync(root).replaceAll("\\","/").endsWith("/.work/partner-motorista"));
const dir=path.dirname(fileURLToPath(import.meta.url)),dest=p=>path.join(root,p),source=p=>path.join(transport,p),changes=new Map();
function once(s,a,b){assert.equal(s.split(a).length,2,"presence anchor drift: "+a.slice(0,150));return s.replace(a,b);}
function section(s,a,b,r){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,"presence section drift: "+a);return s.slice(0,i)+r+s.slice(j);}
function edit(p,fn){const s=fs.readFileSync(dest(p),"utf8"),out=fn(s);assert.notEqual(s,out,p);changes.set(p,out);}
function add(p,src){assert.ok(!fs.existsSync(dest(p)),p);changes.set(p,fs.readFileSync(path.join(dir,src),"utf8"));}
add("src/lib/hml-presence-state.ts","hml-presence-state.ts");
add("src/lib/hml-driver-presence-controller.ts","hml-driver-presence-controller.ts");
add("src/components/HmlDriverPresenceKeeper.tsx","HmlDriverPresenceKeeper.tsx");
edit("src/lib/driverNativeLocation.ts",s=>{
 let n=fs.readFileSync(source("src/lib/driverNativeLocation.ts"),"utf8");
 n=once(n,'import { HML_ORIGIN } from "./hml-mobile-transport";','import { HML_ORIGIN } from "./hml-mobile-transport";\nimport { tokenIdentity } from "./hml-driver-presence-controller";');
 n=once(n,'export async function startNativeDriverLocation(hmlExplicit=false): Promise<boolean> {','export async function startNativeDriverLocation(hmlExplicit=false,subject?:string,sessionId?:string): Promise<boolean> {');
 n=once(n,'if (!isNativeAndroidDriverLocation() || (hml && !hmlExplicit)) return false;','if (!isNativeAndroidDriverLocation() || !hml || !hmlExplicit || !subject || !sessionId) return false;');
 assert.equal(n.split('permission.location === "granted" || permission.coarseLocation === "granted";').length,3);n=n.replaceAll('permission.location === "granted" || permission.coarseLocation === "granted";','permission.location === "granted";');
 // Only the native writer gets the JWT; refresh stays in JS. Match sub + session_id after refresh.
 n=once(n,'  const result = await DriverLocation.start({','  const identity=tokenIdentity(data.session.access_token);\n  if(data.session.user.id!==subject||identity?.subject!==subject||identity.sessionId!==sessionId)return false;\n  const result = await DriverLocation.start({');
 n=once(n,'refreshToken: hml ? "" : data.session.refresh_token,','refreshToken: "",');
 return n;
});
edit("src/routes/__root.tsx",s=>{
 s=once(s,'import { DriverPresenceKeeper } from "../components/DriverPresenceKeeper";','import { HmlDriverPresenceKeeper } from "../components/HmlDriverPresenceKeeper";');
 return once(s,'{APP_ROLE === "driver" ? <DriverPresenceKeeper /> : null}','{APP_ROLE === "driver" ? <HmlDriverPresenceKeeper /> : null}');
});
edit("src/hooks/useDriverBroadcast.ts",s=>{
 const i=s.indexOf("export type DriverTelemetry = {"),j=s.indexOf("\n};",i);assert.ok(i>=0&&j>i);
 return s.slice(i,j+3)+'\n\n// Only the HML foreground service publishes presence; UI GPS still feeds the map.\nexport function useDriverBroadcast(_userId:string|null,_online:boolean,_position:DriverTelemetry|null):void {}\n';
});
edit("src/routes/motorista.app.tsx",s=>{
 s=once(s,'import { startNativeDriverLocation } from "@/lib/driverNativeLocation";','import { getHmlPresence,subscribeHmlPresence,requestHmlPresence } from "@/lib/hml-driver-presence-controller";');
 s=section(s,"  const [online, setOnline] = useState(() => {","  const [statusBlock, setStatusBlock]",`  const [presence,setPresence]=useState(getHmlPresence);
  const online=presence.known&&presence.online;
  const presencePending=presence.pending;
  const setDesiredOnline=useCallback((value:boolean)=>{void requestHmlPresence(value);},[]);
  useEffect(()=>{setPresence(getHmlPresence());return subscribeHmlPresence(()=>setPresence(getHmlPresence()));},[]);
`);
 s=once(s,'  const toggleOnline = useCallback(() => {','  const toggleOnline = useCallback(() => {\n    if(presencePending){if(presence.desired){stopDriverWatch();setDesiredOnline(false);}return;}');
 s=once(s,'  }, [online, effectiveStatusBlock, activateOnlineWithCoords]);','  }, [online, presencePending, presence.desired, effectiveStatusBlock, activateOnlineWithCoords, stopDriverWatch, setDesiredOnline]);');
 s=once(s,'      if (!isBrazilCoordinate(lat, lng)) {\n        if (import.meta.env.DEV) console.warn("[APOIS MOTORISTA] activate ignorado','      if (isTest || !isBrazilCoordinate(lat, lng)) {\n        if (import.meta.env.DEV) console.warn("[APOIS MOTORISTA] activate ignorado');
 // Retain the official permission flow, but never fall back to a test position.
 s=section(s,'        if (isDevelopmentEnvironment()) {\n          if (import.meta.env.DEV) console.warn("[APOIS MOTORISTA] GPS fora do Brasil','        if (import.meta.env.DEV) console.warn("[APOIS MOTORISTA] GPS fora do Brasil — bloqueando online:','');
 s=section(s,'  async function ativarLocalizacaoTesteBrasil() {','  // Toggle Online/Offline.','  async function ativarLocalizacaoTesteBrasil() { return; }\n\n');
 s=section(s,'          canUseTestLocation={','          onUseTestLocation=','          canUseTestLocation={false}\n');
 // QA290's primary toggle is in the premium header, NOT the older bottom panel.
 s=once(s,'{online ? "Online" : "Offline"}</span>','{presencePending ? "Confirmando…" : presence.failed ? "Não confirmado" : online ? "Online" : presence.known ? "Offline" : "Disponibilidade"}</span>');
 s=once(s,'aria-label={online ? "Ficar offline" : "Ficar online"}','aria-label={presencePending ? "Cancelar disponibilidade" : online ? "Ficar offline" : "Ficar online"}');
 s=once(s,'                disabled={!!effectiveStatusBlock || gpsStatus === "loading"}','                disabled={(!online&&!presencePending&&!!effectiveStatusBlock) || gpsStatus === "loading" || (presencePending&&!presence.desired)}');
 // Existing QA280 ride recovery must use exactly the same native/server confirmation.
 s=section(s,'      const started = await startNativeDriverLocation();','      setPosition({lat:coords.latitude,lng:coords.longitude,',`      if(!await requestHmlPresence(true))throw Error("O servidor não confirmou a localização em segundo plano.");
      if(activeRef.current?.id!==ride.id)return;
      await setApoisOperationalNotification("motorista",true,ride.status==="motorista_a_caminho"?ride.id:undefined,ride.origin_lat,ride.origin_lng,ride.status);
`);
 s=once(s,'  }, [userId,online,qa280Recovering,setDesiredOnline,startWatch]);','  }, [userId,qa280Recovering,startWatch]);');
 // Keep map tracking local; stop the UI watcher if the single writer loses confirmation.
 s=once(s,'  const requestLocation = useCallback(() => {','  useEffect(()=>{if(presence.failed){stopDriverWatch();setGpsStatus("error");setGpsMessage("A disponibilidade não foi confirmada pelo servidor. Verifique o GPS e tente novamente.");}},[presence.failed,stopDriverWatch]);\n\n  const requestLocation = useCallback(() => {');
 // Older retry paths must not infer availability from local storage or synthetic fixes.
 assert.doesNotMatch(s,/rpc\("driver_set_presence"|startNativeDriverLocation\(/);
 assert.ok(s.includes("data-apois-premium-driver-header")&&s.includes("APOIS_PARTNER_QA290_COMPACT_INCOMING_OFFER_V1"));
 return s;
});
edit("src/components/DriverSideMenu.tsx",s=>{
 s=once(s,'import { stopNativeDriverLocation } from "@/lib/driverNativeLocation";','import { requireHmlOffline } from "@/lib/hml-driver-presence-controller";\nimport { readDriverActiveRide } from "@/lib/hml-driver-read";');
 s=section(s,'      const driverId = String(profile?.id ?? "").trim();','      window.location.replace("../../index.html");',`      const {data,error}=await supabase.auth.getSession();
      if(error||!data.session||!profile?.id)throw Error("profile_unavailable");
      const activeRide=await readDriverActiveRide(data.session.user.id,profile.id);
      if(activeRide){setLoadError("Conclua a corrida ativa antes de trocar de perfil.");return;}
      await requireHmlOffline();
`);
 return s;
});
edit("src/routes/motorista.configuracoes.tsx",s=>{
 s=once(s,'import { supabase } from "@/integrations/supabase/client";','import { supabase } from "@/integrations/supabase/client";\nimport { requireHmlOffline } from "@/lib/hml-driver-presence-controller";');
 return section(s,'      const { error: presenceError } = await (supabase as any).rpc("driver_set_presence", {','      if (scope === "global") await unregisterAllDevices();','      await requireHmlOffline();\n\n');
});
edit("src/lib/driverLocalSignOut.ts",s=>{
 s=once(s,'import { supabase } from "@/integrations/supabase/client";','import { supabase } from "@/integrations/supabase/client";\nimport { requireHmlOffline } from "./hml-driver-presence-controller";');
 s=once(s,'  let signOutError: unknown = null;','  const {data}=await supabase.auth.getSession();\n  if(data.session)await requireHmlOffline();\n  let signOutError: unknown = null;');
 return once(s,'  window.localStorage.removeItem("apois:driver:online");\n  window.dispatchEvent(new CustomEvent("apois:driver-presence-change", { detail: { online: false } }));','  window.localStorage.removeItem("apois:hml:driver:online");');
});
for(const [p,c] of changes)fs.writeFileSync(dest(p),c);
console.log("DRIVER_OFFICIAL_HML_SINGLE_PRESENCE_WRITER_WEB_SOURCE_QA_ONLY");
