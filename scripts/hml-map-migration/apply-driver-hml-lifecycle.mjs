import fs from "node:fs";import path from "node:path";import {fileURLToPath} from "node:url";import assert from "node:assert/strict";
const root=process.argv[2];assert.ok(root&&fs.realpathSync(root).replaceAll("\\","/").endsWith("/.work/partner-motorista"));
const here=path.dirname(fileURLToPath(import.meta.url)),dest=p=>path.join(root,"src",p),changes=new Map();
function once(s,a,b){assert.equal(s.split(a).length,2,"lifecycle anchor drift: "+a.slice(0,130));return s.replace(a,b);}
function section(s,a,b,r){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,"lifecycle section drift: "+a);return s.slice(0,i)+r+s.slice(j);}
function edit(p,fn){const s=fs.readFileSync(dest(p),"utf8"),n=fn(s);assert.notEqual(s,n,p);changes.set(p,n);}
for(const p of ["hml-driver-lifecycle-core.ts","hml-driver-lifecycle.ts"]){assert.ok(!fs.existsSync(dest("lib/"+p)));changes.set("lib/"+p,fs.readFileSync(path.join(here,p),"utf8"));}
edit("lib/driverRideLifecycle.mobile.ts",()=>[
 ' // HML generated Motorista only: no legacy mutation, RPC or push fallback.',
 'export {createScopedDriverLifecycle,isNoShow,type DriverScope} from "./hml-driver-lifecycle";',''
].join("\n"));
edit("routes/motorista.app.tsx",s=>{
 s=section(s,'import {\n  aceitarCorridaMobile,','import { notifyRideStatus }',[
 'import {createScopedDriverLifecycle,isNoShow,type DriverScope} from "@/lib/driverRideLifecycle.mobile";',
 'import {tokenIdentity} from "@/lib/hml-driver-presence-controller";',
 'import {readDriverProfile} from "@/lib/hml-driver-read";',
 'import {hmlPresenceBlock} from "@/lib/hml-driver-read-contract";',''].join("\n"));
 s=section(s,"  const callAccept   = aceitarCorridaMobile;","  const callRoute    = computeDriverRoute;","");
 s=once(s,'  const [driverId, setDriverId] = useState<string | null>(null);',`  const [driverId, setDriverId] = useState<string | null>(null);
  const [scope,setScope]=useState<DriverScope|null>(null);
  const scopeRef=useRef<DriverScope|null>(null);
  const driverOps=useMemo(()=>scope?createScopedDriverLifecycle(scope):null,[scope]);
  const operations=useCallback(()=>{if(!scope||scopeRef.current!==scope||!driverOps)throw Error("Sessão da corrida indisponível.");return driverOps;},[scope,driverOps]);
  const callAccept=useCallback(({data}:{data:{rideId:string}})=>operations().accept(data.rideId),[operations]);
  const callReject=useCallback(({data}:{data:{rideId:string}})=>operations().reject(data.rideId),[operations]);
  const callArrive=useCallback(({data}:{data:{rideId:string}})=>operations().stage("arrive",data.rideId),[operations]);
  const callStart=useCallback(({data}:{data:{rideId:string;safety_code:string}})=>operations().stage("start",data.rideId,data.safety_code),[operations]);
  const callCancel=useCallback(({data}:{data:{rideId:string;motivo?:string}})=>operations().cancel(data.rideId,data.motivo??"",isNoShow(data.motivo??"")),[operations]);
  const callRate=useCallback(async(_request:unknown)=>{throw Error("Avaliação indisponível nesta homologação.");},[]);
`);
 s=once(s,'  // sessão + aprovação + perfil\n  useEffect(() => {\n    (async () => {','  // sessão + aprovação + perfil\n  useEffect(() => {\n    let alive=true;\n    const {data:subscription}=supabase.auth.onAuthStateChange((event,session)=>{\n      const current=scopeRef.current,identity=session?tokenIdentity(session.access_token):null;\n      if(event==="SIGNED_OUT"||(current&&(!identity||identity.subject!==current.subject||identity.sessionId!==current.sessionId))){\n        scopeRef.current=null;setScope(null);setDriverId(null);setUserId(null);setIncoming(null);setActive(null);setQueuedRide(null);setRatingRide(null);setPassenger(null);\n        activeRef.current=null;incomingRef.current=null;queuedRideRef.current=null;ratingRef.current=null;handledRidesRef.current.clear();clearDriverRouteVisuals();\n        setStatusBlock("Entre novamente para continuar.");\n      }\n    });\n    (async () => {');
 s=once(s,'      if (!u.user) { navigate({ to: "/motorista/login" }); return; }','      if(!alive)return;\n      if (!u.user) { navigate({ to: "/motorista/login" }); return; }\n      const {data:initial,error:initialError}=await supabase.auth.getSession();\n      const identity=initial.session?tokenIdentity(initial.session.access_token):null;\n      if(!alive||initialError||!identity||identity.subject!==u.user.id)return;');
 s=once(s,'      const result = await loadDriverProfile();\n      if (result.ok) {','      const result = await loadDriverProfile();\n      const {data:confirmed,error:confirmedError}=await supabase.auth.getSession();\n      const checked=confirmed.session?tokenIdentity(confirmed.session.access_token):null;\n      if(!alive||confirmedError||checked?.subject!==identity.subject||checked.sessionId!==identity.sessionId)return;\n      if (result.ok) {');
 s=once(s,'        const d = result.profile;\n        setUserId(d.user_id);','        const d = result.profile;\n        const nextScope={subject:identity.subject,sessionId:identity.sessionId,driverId:d.id,userId:d.user_id};scopeRef.current=nextScope;setScope(nextScope);\n        setUserId(d.user_id);');
 // Only the HML GPS control consumes the explicit authorization; document UI remains partial.
 s=section(s,'        if (d.approval_status !== "aprovado") {','      } else if (result.reason === "not_found") {','        setStatusBlock(hmlPresenceBlock(d));\n');
 s=once(s,'    })();\n  }, [navigate]);\n\n  // Realtime: reage a mudanças no próprio cadastro','    })().catch(()=>{if(alive)setStatusBlock("Erro ao carregar cadastro. Tente novamente.");});\n    return()=>{alive=false;subscription.subscription.unsubscribe();scopeRef.current=null;};\n  }, [navigate]);\n\n  // Realtime: reage a mudanças no próprio cadastro');
 // Profile is rechecked through its restricted contract. Never mark partial KYC complete.
 s=section(s,"  // Realtime: reage a mudanças no próprio cadastro","  // estatísticas do dia",`  useEffect(()=>{
    if(!scope)return;
    let alive=true,busy=false;
    const poll=async()=>{if(!alive||busy)return;busy=true;
      try{const profile=await readDriverProfile(scope.subject);
        if(!alive||scopeRef.current!==scope)return;
        const block=profile.id!==scope.driverId||profile.user_id!==scope.userId?"Identidade do cadastro não confirmada.":hmlPresenceBlock(profile);
        setStatusBlock(block);
        if(block&&!activeRef.current)setDesiredOnline(false);
      }catch{if(alive&&scopeRef.current===scope&&!activeRef.current){setStatusBlock("Cadastro não confirmado.");setDesiredOnline(false);}}
      finally{busy=false;}
    };
    const timer=window.setInterval(()=>void poll(),20000);
    return()=>{alive=false;window.clearInterval(timer);};
  },[scope,setDesiredOnline]);

`);
 s=once(s,"  // realtime: ofertas (broadcast) + corrida ativa — canal estável\n  useEffect(() => {\n    if (!userId) return;","  // HML: scoped authenticated offer and ride polling; no PostgREST/realtime fallback.\n  useEffect(() => {\n    if (!scope||!driverOps||!userId||!driverId) return;");
 s=section(s,"      const candidates: string[] = Array.isArray","      const expired = computeOfferCountdown(r) <= 0;","      // Only call presentOffer with an authenticated offered projection.\n      const acceptedDriverId = r.driver_id;\n      const isCandidate = true;\n      const didReject = false;\n");
 s=once(s,"        candidateCount: candidates.length,\n","");
 s=once(s,'      if (r.status !== "procurar_motorista") return;','      if (!online||r.status !== "procurar_motorista") return;');
 s=section(s,'      if (r.status === "finalizada") {','      } else if (r.status === "cancelada_passageiro" || r.status === "cancelada_motorista") {',[
 '      if (r.status === "finalizada") {',
 '        if(activeRef.current?.id===r.id){activeRef.current=null;setActive(null);clearDriverRouteVisuals();}',
 '        handledRidesRef.current.add(r.id);',
 '        toast.success("Finalização operacional confirmada.");',
 ''].join("\n"));
 s=once(s,"        setActive(r);\n      }\n    };","        activeRef.current=r;setActive(r);\n      }\n    };");
 s=section(s,'    if (import.meta.env.DEV) console.log("[APOIS MOTORISTA] escutando corridas:','  // APOIS_ASSIGNED_PASSENGER_V6:',`    let alive=true,busy=false;
    const live=()=>alive&&scopeRef.current===scope;
    const sync=async()=>{
      if(!live()||busy||!navigator.onLine||document.visibilityState==="hidden")return;
      busy=true;
      try{
        const rows=await driverOps.discover();
        if(!live())return;
        const current=rows.find(r=>r.visibility==="accepted");
        const queued=rows.find(r=>r.visibility==="queued");
        const previous=activeRef.current;
        if(previous&&(!current||current.ride.id!==previous.id)){
          const state=await driverOps.recover(previous.id);
          if(!live())return;
          if(!["finalizada","cancelada_passageiro","cancelada_motorista","released"].includes(String(state)))return;
          if(activeRef.current?.id===previous.id){
            if(state==="released"){activeRef.current=null;setActive(null);clearDriverRouteVisuals();}
            else applyActive({...previous,status:state} as RideRow);
          }
        }
        if(current)applyActive(current.ride as unknown as RideRow);
        const oldQueued=queuedRideRef.current;
        if(queued)applyActive(queued.ride as unknown as RideRow);
        else if(oldQueued){
          if(current?.ride.id===oldQueued.id){queuedRideRef.current=null;setQueuedRide(null);}
          else{
            const state=await driverOps.recover(oldQueued.id);
            if(!live())return;
            if(["released","cancelada_motorista","cancelada_passageiro","finalizada"].includes(String(state))&&queuedRideRef.current?.id===oldQueued.id){queuedRideRef.current=null;setQueuedRide(null);}
          }
        }
        const offer=incomingRef.current;
        if(offer&&!rows.some(row=>row.visibility==="offered"&&row.ride.id===offer.id)){
          setIncoming(previous=>previous?.id===offer.id?null:previous);
          if(incomingRef.current?.id===offer.id)incomingRef.current=null;
        }
        if(online){
          const next=rows.find(r=>r.visibility==="offered"&&!handledRidesRef.current.has(String(r.ride.id)));
          if(next)presentOffer(next.ride as unknown as RideRow);
        }
      }catch{if(live()&&incomingRef.current&&computeOfferCountdown(incomingRef.current)<=0){setIncoming(null);incomingRef.current=null;}}
      finally{busy=false;}
    };
    const refresh=()=>void sync();
    refresh();
    const timer=window.setInterval(refresh,4000);
    document.addEventListener("visibilitychange",refresh);
    window.addEventListener("focus",refresh);window.addEventListener("online",refresh);
    window.addEventListener("apois:driver-push",refresh);window.addEventListener("apois:driver-push-open",refresh);
    return()=>{alive=false;window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh);window.removeEventListener("focus",refresh);window.removeEventListener("online",refresh);window.removeEventListener("apois:driver-push",refresh);window.removeEventListener("apois:driver-push-open",refresh);};
  },[scope,driverOps,userId,driverId,featureFlags,online,loadTodayStats]);

`);
 s=section(s,"  // APOIS_ASSIGNED_PASSENGER_V6:","  // countdown da oferta","  // HML scoped projection does not expose passenger identity/contact.\n  useEffect(()=>{passengerIdentityRef.current=null;setPassenger(null);},[scope,active?.id,incoming?.id]);\n\n");
 s=once(s,'      void callReject({ data: { rideId: incoming.id } }).catch((e) => console.error("[APOIS MOTORISTA] erro ao expirar oferta:", e));','      // Expiry is enforced server-side; no automatic mutation for an expired offer.');
 s=once(s,'      const r = await callAccept({ data: { rideId: offer.id } });','      const r = await callAccept({ data: { rideId: offer.id } });\n      if(!scope||scopeRef.current!==scope)return;');
 s=once(s,'      const accepted = r as RideRow;','      const accepted = r as unknown as RideRow;');
 s=once(s,'        setActive(accepted);','        activeRef.current=accepted;setActive(accepted);');
 s=section(s,'  async function handleReject() {','  async function handleDriverCancelRide',`  async function handleReject(){
    const offer=incomingRef.current;if(!offer||!scope)return;
    try{await callReject({data:{rideId:offer.id}});if(scopeRef.current===scope)removeIncomingRequest(offer,"driver_rejected");}
    catch(e){if(scopeRef.current===scope)toast.error(e instanceof Error?e.message:"Recusa não confirmada.");}
  }

  async function finishOperational(rideId:string){
    const owner=scope;if(!owner||scopeRef.current!==owner)throw Error("Sessão indisponível.");
    await operations().finish(rideId);
    if(scopeRef.current!==owner)return;
    handledRidesRef.current.add(rideId);
    if(activeRef.current?.id===rideId){activeRef.current=null;setActive(current=>current?.id===rideId?null:current);clearDriverRouteVisuals();}
    resetSpokenCache();
    void speak("Corrida finalizada.",{dedupKey:rideId+":completed-confirmed",interrupt:true});
    toast.success("Finalização operacional confirmada.",{description:"Valor final e avaliação indisponíveis nesta homologação."});
    window.dispatchEvent(new CustomEvent("apois:driver-push",{detail:{ride_id:rideId,event:"ride.completed"}}));
  }

`);
 s=once(s,'      await callCancel({ data: { rideId: ride.id, motivo } });','      await callCancel({ data: { rideId: ride.id, motivo } });\n      if(!scope||scopeRef.current!==scope)return;');
 s=section(s,'              // Native service may have just confirmed arrival in parallel.','            }\n          }\n          await callStart',[
 '              // Recover the exact ride through the same scoped backend.',
 '              if(await operations().recover(ride.id)!=="motorista_chegou")throw error;',''].join("\n"));
 s=once(s,'          await callStart({data:{rideId:ride.id,safety_code:code}});','          await callStart({data:{rideId:ride.id,safety_code:code}});\n          if(!scope||scopeRef.current!==scope)return;');
 s=section(s,'          onComplete={async () => {\n            const completedRide = await callComplete','        />\n      )}',"          onComplete={()=>finishOperational(active.id)}\n");
 s=section(s,'            onComplete={async () => {\n              const completedRide = await callComplete','            onCancel={handleDriverCancelRide}',"            onComplete={()=>finishOperational(active.id)}\n");
 s=once(s,'              await callStart({ data: { rideId: active.id, safety_code: code } });','              await callStart({ data: { rideId: active.id, safety_code: code } });\n              if(!scope||scopeRef.current!==scope)return;');
 // A server-confirmed transition is not optimistic. Retain official PIN/navigation presentation.
 assert.doesNotMatch(s,/callComplete|driver_accept_ride|driver-rides-\$\{|\.contains\("candidate_driver_ids"/);
 assert.ok(s.includes("APOIS_PARTNER_QA290_COMPACT_INCOMING_OFFER_V1")&&s.includes("data-apois-premium-driver-header"));
 return s;
});
edit("components/ApoisAvailableCalls.tsx",s=>{
 // The broad claim RPC is NOT part of the pilot dispatch contract. Keep the
 // existing dialog, state and visual shell; do not touch Entregas behavior.
 s=once(s,'    if(!online||!open){setCalls([]);return;}','    if(!online||!open){setCalls([]);return;}\n    if(String(role)==="motorista"){setCalls([]);setLoading(false);setMessage("As ofertas autorizadas aparecem na tela principal nesta homologação.");return;}');
 return once(s,'    if(claiming||!online||isStale||remaining(call)===0)return;','    if(String(role)==="motorista"||claiming||!online||isStale||remaining(call)===0)return;');
});
for(const [p,s] of changes)fs.writeFileSync(dest(p),s);
console.log("DRIVER_SCOPED_OPERATIONAL_UI_SOURCE_ONLY");
