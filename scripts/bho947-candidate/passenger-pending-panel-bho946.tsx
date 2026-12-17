import {useEffect,useRef,useState} from "react";
import {useNavigate} from "@tanstack/react-router";
import {useAuth} from "@/hooks/use-auth";
import {useRideRequest} from "@/hooks/rides/use-ride-request";
import {activeRideService} from "@/services/rides/active-ride-service";
import {passengerPendingGuard,signedRecoveryEnabled} from "./passenger-quote-browser-bho459";
import {classifyReceipt} from "./passenger-fresh-receipt-bho923.mjs";
import {createRecoveryController,recoveryMessage,type RecoverySnapshot} from "./passenger-recovery-cycle-bho946.mjs";
// BHO946: automatic recovery with a verified cycle. No Consultar/Encerrar buttons.
// The panel only renders the state decided by the recovery controller: it keeps the
// checkout visible and inert until the pending attempt is resolved, shows the real
// category of a failure, and releases a new request only after the server confirms.
// When the server confirms the attempt ended, the checkout key is retired so the
// next request is a new one and never reuses a key the server already closed.
export function PendingRideRecoveryPanel({submitting,children}:{submitting:boolean;children?:import("react").ReactNode}){
 const {user}=useAuth(),navigate=useNavigate();
 const {resetRequest}=useRideRequest();
 const reset=useRef(resetRequest);reset.current=resetRequest;
 const lastPhase=useRef("idle");
 const account=useRef(user?.id??null);account.current=user?.id??null;
 const nav=useRef(navigate);nav.current=navigate;
 const controller=useRef<ReturnType<typeof createRecoveryController>|null>(null);
 const pendingKey=()=>{try{return !!account.current&&window.localStorage.getItem("apois.ride.pending.v1."+account.current.toLowerCase())!==null}catch{return true}};
 const [state,setState]=useState<RecoverySnapshot>(()=>{const stored=pendingKey();return {phase:stored?"checking":"released",failure:null,note:null,retryInMs:0,blocked:stored}});
 useEffect(()=>{
  const cycle=createRecoveryController({
   makeGuard:()=>passengerPendingGuard(()=>account.current),
   getRide:(rideId,owner)=>activeRideService.getRideById(rideId,owner),
   navigate:async rideId=>{await nav.current({to:"/corrida/$rideId",params:{rideId},replace:true})},
   classifyReceipt,
   hasPending:pendingKey,
   isEnabled:signedRecoveryEnabled,
   getOwner:()=>account.current,
   setTimer:(fn,ms)=>window.setTimeout(fn,ms),
   clearTimer:id=>window.clearTimeout(id as number),
   notify:s=>{if(s.phase==="released"&&(lastPhase.current==="checking"||lastPhase.current==="waiting"||lastPhase.current==="failed"))reset.current();lastPhase.current=s.phase;setState(s)}
  });
  controller.current=cycle;
  void cycle.update(submitting);
  return()=>{cycle.dispose();if(controller.current===cycle)controller.current=null};
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[user?.id,submitting]);
 const stored=pendingKey();
 if(!signedRecoveryEnabled()||!user?.id||submitting||!stored||!state.blocked)return <>{state.note&&<p role="status" className="mb-2 rounded-xl border border-[#D7DBE0] bg-white p-3 text-sm text-[#171B23]">{state.note}</p>}{children}</>;
 const info=state.failure?recoveryMessage(state.failure):null;
 return <><section data-apois-pending-recovery="auto" className="mb-2 rounded-xl border border-[#D7DBE0] bg-white p-3 text-[#171B23]">
  <p role="status" className="text-sm">{info?info.message:state.phase==="waiting"?"Aguardando o servidor concluir a solicitação anterior. Pode levar até 2 minutos.":"Confirmando sua solicitação anterior…"}</p>
  {info&&<p className="mt-1 text-xs text-[#586272]">Código: {state.failure} · categoria: {info.category}</p>}
  {info&&info.retry&&<button type="button" className="mt-2 min-h-11 rounded-lg border px-3 text-sm font-bold" onClick={()=>{void controller.current?.retry()}}>Tentar novamente</button>}
 </section><fieldset disabled aria-disabled="true" className="m-0 min-w-0 border-0 p-0 opacity-60">{children}</fieldset></>;
}
