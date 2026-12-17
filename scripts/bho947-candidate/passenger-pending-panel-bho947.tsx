import {useEffect,useRef,useState} from "react";
import {useNavigate} from "@tanstack/react-router";
import {useAuth} from "@/hooks/use-auth";
import {useRideRequest} from "@/hooks/rides/use-ride-request";
import {activeRideService} from "@/services/rides/active-ride-service";
import {passengerPendingGuard,signedRecoveryEnabled} from "./passenger-quote-browser-bho459";
import {classifyReceipt} from "./passenger-fresh-receipt-bho923.mjs";
import {createRecoveryController,type RecoverySnapshot} from "./passenger-recovery-cycle-bho947.mjs";
// BHO947: automatic bounded recovery. The passenger only uses "Solicitar corrida":
// no intermediate button and no technical codes. The checkout stays visible and
// inert until the server confirms the state of the previous attempt; a finished,
// cancelled or expired ride is released in place and the next request uses a new key.
// The account id identifies the pending attempt (guard and session check); the
// domain user id identifies the ride row (rides.passenger_id).
export function PendingRideRecoveryPanel({submitting,children}:{submitting:boolean;children?:import("react").ReactNode}){
 const {user,profile}=useAuth(),navigate=useNavigate();
 const {resetRequest}=useRideRequest();
 const reset=useRef(resetRequest);reset.current=resetRequest;
 const lastPhase=useRef("idle");
 const account=useRef(user?.id??null);account.current=user?.id??null;
 const passenger=useRef(profile?.id??null);passenger.current=profile?.id??null;
 const nav=useRef(navigate);nav.current=navigate;
 const pendingKey=()=>{try{return !!account.current&&window.localStorage.getItem("apois.ride.pending.v1."+account.current.toLowerCase())!==null}catch{return true}};
 const [state,setState]=useState<RecoverySnapshot>(()=>{const stored=pendingKey();return {phase:stored?"checking":"released",failure:null,note:null,retryInMs:0,blocked:stored,safeWindow:false,message:stored?"Confirmando sua solicitação anterior…":null}});
 useEffect(()=>{
  const cycle=createRecoveryController({
   makeGuard:()=>passengerPendingGuard(()=>account.current),
   getRide:(rideId,passengerId)=>activeRideService.getRideById(rideId,passengerId),
   navigate:async rideId=>{await nav.current({to:"/corrida/$rideId",params:{rideId},replace:true})},
   classifyReceipt,
   hasPending:pendingKey,
   isEnabled:signedRecoveryEnabled,
   getOwner:()=>account.current,
   getPassengerId:()=>passenger.current,
   setTimer:(fn,ms)=>window.setTimeout(fn,ms),
   clearTimer:id=>window.clearTimeout(id as number),
   notify:s=>{if(s.phase==="released"&&(lastPhase.current==="checking"||lastPhase.current==="waiting"||lastPhase.current==="failed"))reset.current();lastPhase.current=s.phase;setState(s)}
  });
  void cycle.update(submitting);
  return()=>{cycle.dispose()};
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[user?.id,profile?.id,submitting]);
 const stored=pendingKey();
 if(!signedRecoveryEnabled()||!user?.id||submitting||!stored||!state.blocked)return <>{state.note&&<p role="status" className="mb-2 rounded-xl border border-[#D7DBE0] bg-white p-3 text-sm text-[#171B23]">{state.note}</p>}{children}</>;
 return <><section data-apois-pending-recovery="auto" className="mb-2 rounded-xl border border-[#D7DBE0] bg-white p-3 text-[#171B23]">
  <p role="status" className="text-sm">{state.message??"Confirmando sua solicitação anterior…"}</p>
 </section><fieldset disabled aria-disabled="true" className="m-0 min-w-0 border-0 p-0 opacity-60">{children}</fieldset></>;
}
