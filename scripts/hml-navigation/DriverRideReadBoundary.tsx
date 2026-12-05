import {useEffect,useState,type ReactNode} from "react";
import {supabase} from "@/integrations/supabase/client";
import {initialReadScope,observeReadOwner,retryReadScope,rideReadKey} from "./driver-ride-read-scope";
export function DriverRideReadBoundary({rideId="",refreshOnOnline=true,children}:{rideId?:string;refreshOnOnline?:boolean;children:(owner:string,key:string,retry:()=>void)=>ReactNode}){
 const [scope,setScope]=useState(initialReadScope);
 const [ready,setReady]=useState(false);
 useEffect(()=>{
  let active=true;
  // The callback is synchronous: never call another Supabase auth method here.
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
   if(!active)return;
   const owner=event==="SIGNED_OUT"?null:session?.user?.id??null;
   setScope(previous=>observeReadOwner(previous,owner));
   setReady(true);
  });
  return ()=>{active=false;subscription.unsubscribe();};
 },[]);
 const retry=()=>setScope(retryReadScope);
 useEffect(()=>{
  // A fresh read after transport recovery, with no replay of ride mutations.
  if(!refreshOnOnline)return;
  window.addEventListener("online",retry);
  return ()=>window.removeEventListener("online",retry);
 },[refreshOnOnline]);
 if(!ready)return <div role="status" className="p-5 text-center">Verificando sessão…</div>;
 if(!scope.owner)return <div role="alert" className="p-5 text-center">Entre na sua conta para consultar suas corridas.</div>;
 return children(scope.owner,rideReadKey(scope,rideId),retry);
}
