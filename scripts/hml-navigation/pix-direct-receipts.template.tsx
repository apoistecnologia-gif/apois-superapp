import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { confirmDirectPixReceipt, type ReceiptResult } from "@/lib/pixDirectReceipt";
type Pending = { id: string; origin_name: string; destination_name: string; final_price: number | null; estimated_price: number | null; payment_status: string | null };
async function owner() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("session");
  const authId = data.user.id;
  const { data: profile, error: pe } = await supabase.from("users").select("id").eq("auth_user_id", authId).maybeSingle();
  if (pe || !profile) throw new Error("profile");
  const { data: driver, error: de } = await supabase.from("drivers").select("id").eq("user_id", profile.id).maybeSingle();
  if (de || !driver) throw new Error("driver");
  return { authId, driverId: driver.id };
}
export function PixDirectReceipts({ rideId }: { rideId?: string }) {
  const [rows,setRows] = useState<Pending[]>([]);
  const [error,setError] = useState("");
  const [loading,setLoading] = useState(true);
  const [armed,setArmed] = useState<string|null>(null);
  const [busy,setBusy] = useState(false);
  const generation=useRef(0);
  const scope=useRef("");
  const observedAuth=useRef<string|null>(null);
  const lock=useRef(false);
  const reload=useCallback(async () => {
    const n=++generation.current;
    scope.current="";
    setRows([]);setArmed(null);setLoading(true);setError("");
    try {
      const current=await owner();
      let query=supabase.from("rides").select("id,origin_name,destination_name,final_price,estimated_price,payment_status").eq("driver_id",current.driverId).eq("payment_method","pix_direct").eq("status","finalizada");
      if(rideId) query=query.eq("id",rideId);
      else query=query.eq("payment_status","pending");
      const {data,error:qe}=await query.order("completed_at",{ascending:false}).limit(20);
      if(qe)throw qe;
      const {data:latest,error:sessionError}=await supabase.auth.getSession();
      if(n!==generation.current)return;
      if(sessionError||latest.session?.user.id!==current.authId)throw new Error("session_changed");
      observedAuth.current=current.authId;
      scope.current=current.authId;
      setRows((data??[]) as Pending[]);
    } catch { if(n===generation.current)setError("Não foi possível consultar os recebimentos. Tente novamente."); }
    finally {if(n===generation.current)setLoading(false);}
  },[rideId]);
  useEffect(()=>{
    void reload();
    const refresh=()=>{if(!lock.current)void reload();};
    window.addEventListener("online",refresh);
    window.addEventListener("focus",refresh);
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      const next=session?.user.id??null;
      if(event==="SIGNED_OUT"||(event==="SIGNED_IN"&&observedAuth.current!==null&&next!==observedAuth.current)){
        ++generation.current;scope.current="";observedAuth.current=next;setRows([]);setArmed(null);setError("");setLoading(false);
      }
    });
    return()=>{++generation.current;scope.current="";subscription.unsubscribe();window.removeEventListener("online",refresh);window.removeEventListener("focus",refresh);};
  },[reload]);
  async function declare(id:string) {
    if(lock.current||armed!==id||!rows.some(row=>row.id===id&&row.payment_status==="pending"))return;
    const n=generation.current,authId=scope.current;
    if(!authId)return;
    lock.current=true;setBusy(true);setError("");
    try {
      const current=await owner();
      if(n!==generation.current||current.authId!==authId)throw new Error("session");
      const rpc=supabase as unknown as {rpc(name:string,args:{_ride_id:string}):PromiseLike<{data:unknown;error:unknown}>};
      const result:ReceiptResult=await confirmDirectPixReceipt(id, (name,args)=>rpc.rpc(name,args));
      if(n!==generation.current)return;
      if(result.payment_status!=="paid")throw new Error("receipt");
      await reload();
    }catch{if(n===generation.current){setError("Recebimento não confirmado. Confira a conexão e tente novamente. Se já confirmou, atualize o registro.");setArmed(null);}}
    finally{lock.current=false;setBusy(false);}
  }
  if(!rideId&&!loading&&!error&&!rows.length)return null;
  return <section className="my-3 min-w-0 space-y-2 rounded-xl border border-border bg-background p-3 text-sm text-foreground" aria-label="Pix direto ao motorista">
    <strong>Pix direto ao motorista</strong>
    <p className="text-xs">Confira o crédito na sua própria conta bancária antes de declarar o recebimento. A APOIS não processa nem verifica o Pix.</p>
    {loading&&<p role="status">Consultando recebimentos…</p>}
    {error&&<p role="alert">{error} <button type="button" className="underline" disabled={busy} onClick={()=>void reload()}>Atualizar</button></p>}
    {!loading&&rideId&&!rows.length&&!error&&<p>Registro indisponível. Consulte o histórico.</p>}
    {rows.map(row=><div key={row.id} className="space-y-2 border-t border-border pt-2">
      {!rideId&&<p className="break-words">{row.origin_name} → {row.destination_name}</p>}
      {typeof(row.final_price??row.estimated_price)==="number"&&<p>Valor da corrida: {(row.final_price??row.estimated_price)!.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</p>}
      {row.payment_status==="paid"?<p>Recebimento declarado pelo motorista (sem verificação bancária).</p>:row.payment_status==="pending"?armed===row.id?<><p>Você confirma que recebeu o Pix diretamente na sua conta?</p><button type="button" disabled={busy} className="rounded-lg bg-primary px-3 py-2 text-primary-foreground" onClick={()=>void declare(row.id)}>{busy?"Registrando…":"Sim, recebi o Pix"}</button> <button type="button" disabled={busy} onClick={()=>setArmed(null)}>Cancelar</button></>:<button type="button" disabled={busy} className="rounded-lg border border-border px-3 py-2" onClick={()=>setArmed(row.id)}>Declarar recebimento</button>:<p>Situação do recebimento indisponível.</p>}
    </div>)}
    {!rideId&&rows.length===20&&<p className="text-xs">Mostrando até 20 pendências. Atualize após confirmar ou consulte os detalhes no histórico.</p>}
  </section>;
}
