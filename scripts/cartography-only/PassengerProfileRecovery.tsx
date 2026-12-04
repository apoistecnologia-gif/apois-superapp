import {useEffect,useRef,useState} from "react";
import {Capacitor} from "@capacitor/core";
import {supabase} from "@/integrations/supabase/client";
import {requestProfileRecovery} from "@/lib/passenger-profile-recovery";

export function PassengerProfileRecovery({userId}:{userId:string}){
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [sent,setSent]=useState(false);
 const live=useRef(false),running=useRef(false);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 async function request(){
  if(running.current||sent||!live.current)return;
  running.current=true;setBusy(true);setMessage("");
  try{
   const result=await requestProfileRecovery(userId,Capacitor.isNativePlatform(),window.location.origin,{
    current:()=>live.current,
    session:async()=>{const {data,error}=await supabase.auth.getSession();return {session:data.session,error};},
    user:async(token)=>{const {data,error}=await supabase.auth.getUser(token);return {user:data.user,error};},
    request:async(email,redirectTo)=>{const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo});return {error};}
   });
   if(!live.current)return;
   setSent(result==="requested");
   setMessage(result==="requested"?"Solicitação recebida pelo serviço de autenticação. Confira o e-mail cadastrado neste aparelho. A senha só muda depois da validação do link de recuperação.":result==="unsupported"?"O acesso por senha com e-mail confirmado não foi identificado. Se você entra pelo Google, gerencie sua senha na conta Google.":result==="session_changed"?"A sessão mudou ou não pôde ser confirmada. Reabra a tela de segurança.":"Não foi possível confirmar a solicitação. Verifique a conexão e tente novamente.");
  }finally{running.current=false;if(live.current)setBusy(false);}
 }
 return <div className="mt-4 space-y-2">
  <p className="text-sm text-[#4B5563]">Para alterar a senha de acesso por e-mail, solicite um link de segurança para o endereço confirmado desta conta.</p>
  <button type="button" disabled={busy||sent} onClick={()=>void request()} className="min-h-12 w-full rounded-xl border border-[#E51B23] px-3 py-2 text-sm font-bold text-[#C9141B] disabled:opacity-50">
   {busy?"Verificando conta…":sent?"Solicitação registrada":"Solicitar link para alterar senha"}
  </button>
  {message&&<p role="status" aria-live="polite" className="break-words rounded-xl bg-[#F3F4F6] p-3 text-sm text-[#374151]">{message}</p>}
 </div>;
}
