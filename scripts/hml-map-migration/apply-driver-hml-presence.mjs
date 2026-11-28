// HML-only, executed after the official QA290 hardeners and scoped read adapter.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const [root,transport]=process.argv.slice(2);
assert.ok(root&&transport&&fs.realpathSync(root).replaceAll("\\","/").endsWith("/.work/partner-motorista"));
const dest=p=>path.join(root,p),source=p=>path.join(transport,p);
const changes=new Map();
function once(s,a,b){assert.equal(s.split(a).length,2,"presence anchor drift: "+a.slice(0,150));return s.replace(a,b);}
function edit(p,fn){const s=fs.readFileSync(dest(p),"utf8"),out=fn(s);assert.notEqual(s,out,p);changes.set(p,out);}
function copy(p,fn=s=>s){assert.ok(!fs.existsSync(dest(p)),p);changes.set(p,fn(fs.readFileSync(source(p),"utf8")));}
copy("src/lib/hml-driver-presence.candidate.ts");
copy("src/components/HmlDriverPresenceKeeper.tsx",s=>{
  // The controller publishes ONLINE only after server/native generation agreement.
  // Keep this module scoped to HML; an explicit driver action is required each boot.
  s=once(s,'localStorage.setItem("apois:driver:online","0")','localStorage.setItem("apois:hml:driver:online","0")');
  s=once(s,'const stop=()=>{desired=false;version++;started=false;subject=null;sessionId=null;clear();report(false,false);chain=chain.catch(()=>{}).then(()=>stopNativeDriverLocation()).catch(()=>{});};',
    'const stop=()=>{desired=false;version++;started=false;subject=null;sessionId=null;clear();report(false,false);chain=chain.catch(()=>{}).then(()=>stopNativeDriverLocation()).catch(()=>{});};');
  return s;
});
edit("src/lib/driverNativeLocation.ts",s=>{
 const next=fs.readFileSync(source("src/lib/driverNativeLocation.ts"),"utf8");
 assert.ok(next.includes('refreshToken: hml ? "" : data.session.refresh_token'));
 return next;
});
edit("src/routes/__root.tsx",s=>{
 s=once(s,'import { DriverPresenceKeeper } from "../components/DriverPresenceKeeper";','import { HmlDriverPresenceKeeper } from "../components/HmlDriverPresenceKeeper";');
 return once(s,'{APP_ROLE === "driver" ? <DriverPresenceKeeper /> : null}','{APP_ROLE === "driver" ? <HmlDriverPresenceKeeper /> : null}');
});
edit("src/hooks/useDriverBroadcast.ts",s=>{
 // HML native service owns all presence mutations. Keep the exported hook/type
 // contract, not the previous duplicate browser writer or legacy background RPC.
 const i=s.indexOf("export type DriverTelemetry = {"),j=s.indexOf("\n};",i);
 assert.ok(i>=0&&j>i);
 return s.slice(i,j+3)+'\n\n// HML presence is exclusively owned by the root native keeper.\nexport function useDriverBroadcast(_userId: string | null, _online: boolean, _position: DriverTelemetry | null): void {}\n';
});
edit("src/routes/motorista.app.tsx",s=>{
 const i=s.indexOf("  const [online, setOnline] = useState(() => {"),j=s.indexOf("  const [statusBlock, setStatusBlock]",i);
 assert.ok(i>=0&&j>i);
 s=s.slice(0,i)+`  const [online, setOnline] = useState(false);
  const [presencePending, setPresencePending] = useState(false);
  const setDesiredOnline = useCallback((value: boolean) => {
    if(!value)setOnline(false);
    setPresencePending(value);
    window.dispatchEvent(new CustomEvent("apois:driver-presence-change", { detail: { online: value } }));
  }, []);
  useEffect(()=>{
    const listener=(e:Event)=>{
      const state=(e as CustomEvent<{online:boolean;pending:boolean}>).detail;
      setOnline(state?.online===true);
      setPresencePending(state?.pending===true);
    };
    window.addEventListener("apois:hml-driver-presence-result",listener);
    return()=>window.removeEventListener("apois:hml-driver-presence-result",listener);
  },[]);
`+s.slice(j);
 s=once(s,"  const toggleOnline = useCallback(() => {","  const toggleOnline = useCallback(() => {\n    if (presencePending) { stopDriverWatch(); setDesiredOnline(false); return; }");
 // Retain original native GPS permission/request and map positioning logic, but
 // prevent synthetic coordinates from enabling availability even in debug.
 s=once(s,'      if (!isBrazilCoordinate(lat, lng)) {\n        if (import.meta.env.DEV) console.warn("[APOIS MOTORISTA] activate ignorado','      if (isTest || !isBrazilCoordinate(lat, lng)) {\n        if (import.meta.env.DEV) console.warn("[APOIS MOTORISTA] activate ignorado');
 const t=s.indexOf("  async function ativarLocalizacaoTesteBrasil() {"),end=s.indexOf("\n  }",t);
 assert.ok(t>=0&&end>t);
 s=s.slice(0,t)+'  async function ativarLocalizacaoTesteBrasil() { return; }'+s.slice(end+4);
 // Exact dependency anchor varies only by the official hardener's additions.
 const start=s.indexOf("  const toggleOnline = useCallback(() => {"),finish=s.indexOf("\n  }, [",start);
 assert.ok(finish>start);
 s=s.slice(0,finish)+s.slice(finish).replace("\n  }, [","\n  }, [presencePending, ",);
 s=once(s,"          online={online}\n          disabled={","          online={online}\n          presencePending={presencePending}\n          disabled={");
 // Do not advertise the synthetic GPS control.
 const a=s.indexOf("          canUseTestLocation={"),b=s.indexOf("          onUseTestLocation=",a);
 assert.ok(a>=0&&b>a);
 s=s.slice(0,a)+"          canUseTestLocation={false}\n"+s.slice(b);
 s=once(s,"driverName, online, disabled, toggleOnline, stats, gpsMessage, loading,","driverName, online, disabled, toggleOnline, stats, gpsMessage, loading, presencePending = false,");
 s=once(s,"driverName: string; online: boolean; disabled: boolean;","driverName: string; online: boolean; disabled: boolean; presencePending?: boolean;");
 s=once(s,'{loading ? "Obtendo localização..." : online ? "Ficar offline" : "Ficar online"}','{loading ? "Obtendo localização..." : presencePending ? "Cancelar disponibilidade" : online ? "Ficar offline" : "Ficar online"}');
 assert.ok(s.includes("data-apois-premium-driver-header")&&s.includes("APOIS_PARTNER_QA290_COMPACT_INCOMING_OFFER_V1"));
 return s;
});
for(const [p,c] of changes)fs.writeFileSync(dest(p),c);
console.log("DRIVER_OFFICIAL_HML_SINGLE_PRESENCE_WRITER_WEB_SOURCE_QA_ONLY");
