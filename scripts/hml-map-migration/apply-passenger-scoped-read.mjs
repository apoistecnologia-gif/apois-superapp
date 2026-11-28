import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const root=process.argv[2];assert.ok(root);
const base=path.dirname(fileURLToPath(import.meta.url));
const file=p=>path.join(root,"src",p);
const changes=new Map();
function once(s,a,b){assert.equal(s.split(a).length,2,"anchor drift: "+a);return s.replace(a,b);}
function edit(p,fn){const s=fs.readFileSync(file(p),"utf8");const result=fn(s);assert.notEqual(result,s);changes.set(p,result);}
function add(p,src){assert.ok(!fs.existsSync(file(p)));changes.set(p,fs.readFileSync(path.join(base,src),"utf8"));}
add("lib/hml-passenger-read-contract.ts","hml-passenger-read-contract.ts");
add("lib/hml-passenger-read.ts","hml-passenger-read.ts");
edit("hooks/use-auth.tsx",s=>{
 s=once(s,'import { teardownPush } from "@/services/push/push-service";','import { teardownPush } from "@/services/push/push-service";\nimport { readPassengerProfile } from "@/lib/hml-passenger-read";');
 const start=s.indexOf("      const { data, error: profileError } = await supabase"),end=s.indexOf("\n    }\n\n    if (requestId",start);
 assert.ok(start>=0&&end>start);
 s=s.slice(0,start)+`      // Defer SDK calls outside its onAuthStateChange lock.
      await sleep(0);
      if (requestId !== activeProfileRequest.current) return undefined;
      try {
        const data = await readPassengerProfile(userId);
        if (requestId !== activeProfileRequest.current) return undefined;
        const normalizedProfile = normalizeProfile(data);
        setProfile(normalizedProfile);
        return normalizedProfile;
      } catch {
        if (requestId !== activeProfileRequest.current) return undefined;
      }`+s.slice(end);
 s=once(s,"  const activeProfileRequest = useRef(0);","  const activeProfileRequest = useRef(0);\n  const profileSubject = useRef<string | null>(null);");
 s=once(s,"    activeProfileRequest.current += 1;\n    setSession(null);","    activeProfileRequest.current += 1;\n    profileSubject.current = null;\n    setSession(null);");
 s=once(s,"      setSession(nextSession);","      const subject = nextSession?.user.id ?? null;\n      if (subject !== profileSubject.current) { profileSubject.current = subject; setProfile(null); }\n      setSession(nextSession);");
 return s;
});
edit("types/rides/active-ride.ts",s=>once(s,"  security_code?: string;","  security_code?: string;\n  assignment_generation?: string;"));
edit("services/rides/active-ride-service.ts",s=>{
 s=once(s,'import { supabase } from "@/integrations/supabase/client";','import { supabase } from "@/integrations/supabase/client";\nimport { readPassengerRide } from "@/lib/hml-passenger-read";');
 const start=s.indexOf("    const { data, error } = await supabase.from",s.indexOf("public async getRideById")),end=s.indexOf("\n  public subscribeToRide",start);
 assert.ok(start>=0&&end>start);
 s=s.slice(0,start)+`    const result = await readPassengerRide(userId, rideId);
    if (!result) throw new Error("not_found");
    return { ...this.normalizeRide(result.ride), assignment_generation: result.generation };
  }

  public async getActiveRide(userId: string): Promise<ActiveRide | null> {
    const result = await readPassengerRide(userId);
    return result ? { ...this.normalizeRide(result.ride), assignment_generation: result.generation } : null;
  }
`+s.slice(end);
 // Reuse existing 4-second authenticated polling. Do not open old Realtime channels.
 const begin=s.indexOf("    this.channel = supabase"),finish=s.indexOf("\n  }\n\n  public async unsubscribe",begin);
 assert.ok(begin>=0&&finish>begin);
 s=s.slice(0,begin)+`    // The HML gateway deliberately has no generic Realtime publication.
    void rideId; void onUpdate;
    onConnectionChange?.(false);
    return null;`+s.slice(finish);
 s=once(s,"): RealtimeChannel {","): RealtimeChannel | null {");
 s=s.replace(/const ACTIVE_STATUSES:[\s\S]*?\n\];\n\n/,"");
 // Keep the original unsubscribe interface for existing callers; no channel is allocated.
 s=s.replace(/const STATUS_ORDER:[\s\S]*?\n};/m,m=>m);
 return s;
});
edit("hooks/rides/use-active-ride.tsx",s=>{
 // The existing 4s polling is authoritative. No legacy request-ride redispatch from the handset.
 const start=s.indexOf("  // APOIS_REDISPATCH_POLL_V1"),end=s.indexOf("  const actionAvailability",start);
 assert.ok(start>=0&&end>start);
 s=s.slice(0,start)+"  // HML redispatch is server-owned; never invoke legacy request-ride here.\n"+s.slice(end);
 s=once(s,'import { supabase } from "@/integrations/supabase/client";\n',"");
 // Stale poll responses from a previous account or ride cannot mutate new state.
 s=once(s,"    const rideId = currentRideIdRef.current;\n    const polling", "    const rideId = currentRideIdRef.current;\n    const sequence = requestSequenceRef.current;\n    const polling");
 s=once(s,"        if (currentRideIdRef.current !== rideId) return;\n        handleUpdate(latestRide, true);","        if (currentRideIdRef.current !== rideId || sequence !== requestSequenceRef.current) return;\n        handleUpdate(latestRide, true);");
 s=once(s,"        const message = readErrorMessage(caughtError);\n        if (message", "        if (sequence !== requestSequenceRef.current) return;\n        const message = readErrorMessage(caughtError);\n        if (message");
 return s;
});
edit("routes/_authenticated.corrida.$rideId.tsx",s=>{
 s=once(s,'import { supabase } from "@/integrations/supabase/client";','import { readPassengerPin } from "@/lib/hml-passenger-read";');
 const start=s.indexOf("  const [passengerPin,setPassengerPin]"),end=s.indexOf("  const { clearDestination }",start);
 assert.ok(start>=0&&end>start);
 s=s.slice(0,start)+`  const [pinRecord,setPinRecord]=useState<{key:string;code:string}|null>(null);
  const [pinPending,setPinPending]=useState(false);
  const generation=ride?.assignment_generation;
  const driverId=ride?.driver_id;
  const pinKey=ride?.id===rideId&&generation&&driverId ? rideId+":"+driverId+":"+generation : null;
  const passengerPin=pinKey&&pinRecord?.key===pinKey?pinRecord.code:null;
  useEffect(()=>{
    const controller=new AbortController();
    let timer:number|undefined;
    setPinRecord(null);
    const eligible=status==="motorista_a_caminho"||status==="motorista_chegou";
    if(!pinKey||!generation||!driverId||!eligible){setPinPending(false);return;}
    setPinPending(true);
    const retrieve=async()=>{
      try{
        const code=await readPassengerPin(rideId,driverId,generation,controller.signal);
        if(controller.signal.aborted)return;
        setPinRecord({key:pinKey,code});setPinPending(false);return;
      }catch{}
      if(!controller.signal.aborted)timer=window.setTimeout(()=>void retrieve(),7000);
    };
    void retrieve();
    return ()=>{controller.abort();if(timer!==undefined)window.clearTimeout(timer);};
  },[rideId,status,pinKey,generation,driverId]);
`+s.slice(end);
 return s;
});
for(const [name,content] of changes)fs.writeFileSync(file(name),content);
console.log("PASSENGER_OFFICIAL_SCOPED_READ_AND_PIN_APPLIED_SOURCE_QA_ONLY");
