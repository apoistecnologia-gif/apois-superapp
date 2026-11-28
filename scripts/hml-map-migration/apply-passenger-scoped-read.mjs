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
 s=once(s,'import { supabase } from "@/integrations/supabase/client";','import { readPassengerRide } from "@/lib/hml-passenger-read";');
 const start=s.indexOf("    const { data, error } = await supabase.from",s.indexOf("public async getRideById")),end=s.indexOf("\n  public subscribeToRide",start);
 assert.ok(start>=0&&end>start);
 s=s.slice(0,start)+`    const result = await readPassengerRide(userId, rideId);
    if (!result) throw new Error("not_found");
    return { ...this.normalizeRide(result.ride), ...(result.generation ? { assignment_generation: result.generation } : {}) };
  }

  public async getActiveRide(userId: string): Promise<ActiveRide | null> {
    const result = await readPassengerRide(userId);
    return result ? { ...this.normalizeRide(result.ride), ...(result.generation ? { assignment_generation: result.generation } : {}) } : null;
  }
`+s.slice(end);
 // Reuse existing authoritative polling rather than a legacy WebSocket.
 const begin=s.indexOf("  public subscribeToRide("),finish=s.indexOf("  private normalizeRide(",begin);
 assert.ok(begin>=0&&finish>begin);
 s=s.slice(0,begin)+`  // No subscription is allocated in HML.
  public async unsubscribe(): Promise<void> {}

`+s.slice(finish);
 s=once(s,'import type { RealtimeChannel, RealtimeChannelSendResponse } from "@supabase/supabase-js";\n',"");
 s=once(s,"  private channel: RealtimeChannel | null = null;\n  private lastUpdateTimestamp = 0;\n  private lastStatus: RideStatus | null = null;\n","");
 s=s.replace(/const ACTIVE_STATUSES:[\\s\\S]*?\\n\\];\\n\\n/,"");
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
 s=once(s,"        const message = readErrorMessage(caughtError);\n        if (message", "        if (sequence !== requestSequenceRef.current) return;\n        setIsRealtimeConnected(false);\n        const message = readErrorMessage(caughtError);\n        if (message");
 // The existing UI field name is retained for compatibility, but reflects the
 // status transport (successful authenticated polling), not a WebSocket.
 s=once(s,"          activeRideService.subscribeToRide(rideId, handleUpdate, setIsRealtimeConnected);","          setIsRealtimeConnected(true);");
 s=once(s,"          if (!isRealtimeConnected) {\n            activeRideService.subscribeToRide(\n              activeRide.id,\n              handleUpdate,\n              setIsRealtimeConnected,\n            );\n          }","          setIsRealtimeConnected(true);");
 s=once(s,"        handleUpdate(latestRide, true);","        setIsRealtimeConnected(true);\n        handleUpdate(latestRide, true);");
 s=once(s,"  }, [handleUpdate, isRealtimeConnected, loadRide, ride?.id, userId]);","  }, [handleUpdate, loadRide, ride?.id, userId]);");
 s=once(s,"        console.error(\"[useActiveRide] Recovery error:\", caughtError);","        setIsRealtimeConnected(false);\n        console.error(\"[useActiveRide] Recovery error:\", caughtError);");
 // Use a separate recovery epoch: loadRide advances requestSequenceRef itself.
 s=once(s,"  const recoveryPromiseRef = useRef<Promise<string | null> | null>(null);","  const recoveryPromiseRef = useRef<Promise<string | null> | null>(null);\n  const recoveryEpochRef = useRef(0);");
 s=once(s,"    recoveryPromiseRef.current = null;\n    pollingPromiseRef.current = null;","    recoveryEpochRef.current += 1;\n    recoveryPromiseRef.current = null;\n    pollingPromiseRef.current = null;");
 s=once(s,"    const recovery = (async () => {","    const epoch = recoveryEpochRef.current;\n    const recovery = (async () => {");
 s=once(s,"        const activeRide = await activeRideService.getActiveRide(userId);","        const activeRide = await activeRideService.getActiveRide(userId);\n        if (epoch !== recoveryEpochRef.current) return null;");
 s=once(s,"        return activeRide.id;","        return epoch === recoveryEpochRef.current ? activeRide.id : null;");
 s=once(s,"        setIsRealtimeConnected(false);\n        console.error(\"[useActiveRide] Recovery error:\", caughtError);","        if (epoch !== recoveryEpochRef.current) return null;\n        setIsRealtimeConnected(false);\n        console.error(\"[useActiveRide] Recovery error:\", caughtError);");
 s=once(s,"        setIsRecovering(false);\n        recoveryPromiseRef.current = null;","        if (epoch === recoveryEpochRef.current) { setIsRecovering(false); recoveryPromiseRef.current = null; }");
 s=once(s,"      requestSequenceRef.current += 1;\n      void activeRideService.unsubscribe();","      requestSequenceRef.current += 1;\n      recoveryEpochRef.current += 1;\n      void activeRideService.unsubscribe();");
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
