import {useEffect,useState} from "react";
import {supabase} from "@/integrations/supabase/client";
import {RETURN_KEY,INTENT_KEY,readEmailReturn,emailChangeVerified,type EmailReturn,type EmailIntent} from "@/lib/passenger-email-return";
export function takeEmailReturn():EmailReturn|null{
 try{return readEmailReturn(sessionStorage.getItem(RETURN_KEY));}catch{return null;}
}
export function PassengerEmailReturnNotice({result,onContinue}:{result:EmailReturn;onContinue:()=>void}){
 const [message,setMessage]=useState(result.state==="rejected"?"O link é inválido ou expirou. Solicite novas instruções.":result.kind==="confirm"?"Retorno recebido. Entre com seu e-mail e senha para que o servidor confirme o acesso.":"Verificando a alteração no servidor…");
 useEffect(()=>{
  if(result.kind!=="change"||result.state!=="returned")return;
  let active=true;
  void (async()=>{
   try{
    let intent:EmailIntent|null=null;let rawIntent:string|null=null;try{rawIntent=localStorage.getItem(INTENT_KEY);intent=JSON.parse(rawIntent??"null");}catch{}
    const {data,error}=await supabase.auth.getUser();
    const current=await supabase.auth.getSession();
    const valid=!error&&!current.error&&data.user?.id===current.data.session?.user.id&&await emailChangeVerified(intent,data.user);
    if(!active)return;
    if(valid){setMessage("O servidor confirmou o novo e-mail desta conta.");try{if(localStorage.getItem(INTENT_KEY)===rawIntent)localStorage.removeItem(INTENT_KEY);}catch{}}
    else setMessage("A alteração ainda não foi confirmada neste aplicativo. Confira as mensagens de confirmação ou entre na conta que solicitou a alteração.");
   }catch{if(active)setMessage("Não foi possível consultar a alteração. Confira sua conexão e volte ao perfil.");}
  })();
  return()=>{active=false;};
 },[result]);
 return <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-white px-6 text-center text-[#111827]">
  <h1 className="text-xl font-black">{result.kind==="confirm"?"Confirmação de cadastro":"Alteração de e-mail"}</h1>
  <p role="status" className="text-sm leading-6">{message}</p>
  <button type="button" onClick={onContinue} className="min-h-12 rounded-xl bg-[#E51B23] px-6 font-bold text-white">Continuar</button>
 </main>;
}
