// BHO1188: Pix direto da corrida. Nenhuma credencial, chave ou declaração em storage.
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const evp = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const primary = 'min-h-11 rounded-xl bg-[#B91C1C] px-3 py-2 text-sm font-bold text-white disabled:opacity-50';
const secondary = 'min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-800 disabled:opacity-50';
const field = 'min-h-11 w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-base text-slate-950';

type KeyInfo = {state:'none'|'pending'|'verified'|'disabled'; masked_key:string|null};
type Registration = 'status'|'register'|'disable';
const keyLabels = {
  none:'Nenhuma chave cadastrada', pending:'Aguardando validação da titularidade',
  verified:'Chave habilitada para corridas', disabled:'Chave desativada',
};

function keyInfo(data: unknown): KeyInfo {
  const k = data as KeyInfo;
  if (!k || !['none','pending','verified','disabled'].includes(k.state) ||
      (k.masked_key !== null && (typeof k.masked_key !== 'string' || !/^••••[\da-f]{4}$/i.test(k.masked_key))) ||
      (['pending','verified'].includes(k.state) !== Boolean(k.masked_key))) throw Error('key_status');
  return {state:k.state, masked_key:k.masked_key};
}

export function DriverPixKey88({authId}: {authId:string}) {
  const [info, setInfo] = useState<KeyInfo|null>(null);
  const [mode, setMode] = useState<Registration>('status');
  const [value, setValue] = useState('');
  const [consent, setConsent] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [closed, setClosed] = useState(false);
  const allowed = useRef(false), current = useRef<AbortController|null>(null);
  function edit(next: Registration) {
    setValue(''); setConsent(false); setMode(next);
  }
  async function refresh(action:Registration) {
    if (!allowed.current || current.current) return;
    const key = value.trim().toLowerCase();
    if (action==='register' && (!evp.test(key) || !consent)) return;
    const controller = new AbortController();
    current.current = controller;
    const timer = window.setTimeout(()=>controller.abort(),10000);
    setBusy(true); setNote(''); edit('status');
    try {
      const {data:session} = await supabase.auth.getSession();
      if (!allowed.current || current.current !== controller || controller.signal.aborted || session.session?.user.id!==authId) throw Error('session');
      const {data,error} = await supabase.rpc('apois_driver_pix_key_v1' as never, {
        _action:action, _key:action==='register' ? key : null,
      } as never).abortSignal(controller.signal);
      if (!allowed.current || current.current !== controller) return;
      if (error || controller.signal.aborted) throw Error('key_status');
      setInfo(keyInfo(data));
    } catch {
      if (!allowed.current || current.current !== controller) return;
      setInfo(null);
      setNote(action==='status' ? 'Não foi possível consultar a chave.' : 'Alteração não confirmada. Atualize antes de tentar de novo.');
    } finally {
      clearTimeout(timer);
      if (current.current===controller) { current.current=null; setBusy(false); }
    }
  }
  useEffect(()=>{
    allowed.current=true;
    const stop=()=>{ allowed.current=false; current.current?.abort(); current.current=null; };
    const {data:auth} = supabase.auth.onAuthStateChange((event,session)=>{
      if (event==='SIGNED_OUT' || (session && session.user.id!==authId)) {
        stop(); edit('status'); setInfo(null); setClosed(true);
      }
    });
    const visibility=()=>{ if(document.hidden) edit('status'); else void refresh('status'); };
    document.addEventListener('visibilitychange',visibility);
    void refresh('status');
    return ()=>{ stop(); auth.subscription.unsubscribe(); document.removeEventListener('visibilitychange',visibility); };
  },[authId]);
  if (closed) return null;
  const hasKey = info?.state==='verified' || info?.state==='pending';
  const valid = evp.test(value.trim());
  return <section data-apois-pix-key88="true" aria-label="Pix das corridas" className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-950 shadow-sm">
    <h2 className="text-base font-bold">Minha chave Pix</h2>
    <p className="text-slate-600">Para receber direto do passageiro, use uma chave aleatória da sua conta.</p>
    <p role="status">{busy ? 'Consultando…' : note || (info && keyLabels[info.state])} {!busy && info?.masked_key && <strong>{info.masked_key}</strong>}</p>
    {mode==='status' && <div className="flex flex-wrap gap-2">
      {info && <button className={primary} type="button" disabled={busy} onClick={()=>edit('register')}>{hasKey?'Alterar chave':'Cadastrar chave'}</button>}
      {hasKey && <button className={secondary} type="button" disabled={busy} onClick={()=>edit('disable')}>Desativar</button>}
      <button className={secondary} type="button" disabled={busy} onClick={()=>void refresh('status')}>Atualizar</button>
    </div>}
    {mode==='register' && <>
      <label className="block font-semibold">Chave aleatória do seu banco
        <input className={field} value={value} type="text" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} maxLength={64}
          onChange={e=>{setValue(e.target.value); setConsent(false);}} placeholder="Cole sua chave Pix" aria-invalid={!!value&&!valid}/>
      </label>
      {value && !valid && <p role="alert" className="text-[#991B1B]">Use a chave aleatória de 36 caracteres com hífens, não o código de pagamento.</p>}
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="h-5 w-5 shrink-0" checked={consent} disabled={!valid} onChange={e=>setConsent(e.target.checked)}/>
        Confirmo que esta chave é da minha conta e que os dados estão corretos.</label>
      <p className="text-xs text-slate-600">Uma nova chave precisa de validação antes de receber corridas Pix.</p>
    </>}
    {mode==='disable' && <p>Desativar esta chave para novas corridas Pix?</p>}
    {mode!=='status' && <div className="flex flex-wrap gap-2">
      <button type="button" className={primary} disabled={busy || (mode==='register' && !(valid && consent))} onClick={()=>void refresh(mode)}>{mode==='register'?'Enviar para validação':'Sim, desativar'}</button>
      <button type="button" className={secondary} onClick={()=>edit('status')}>Cancelar</button>
    </div>}
  </section>;
}

type RideState='offer'|'presented'|'reported'|'received'|'expired'|'review'|'cancelled';
type Offer={state:RideState; offer_id:string; amount_cents:number; extended:boolean; deadline:number; timed_out:boolean};
type Ride={id:string; payment_method:string; status:string; driver_id:string|null};
type Operation={offer:Offer; cents:number};
const messages:Record<RideState,string>={
  offer:'O passageiro ainda não confirmou o embarque.', presented:'O passageiro está com o código Pix.',
  reported:'O passageiro informou o pagamento. Confira o crédito no banco e confirme antes do prazo.',
  received:'Recebimento declarado por você.', expired:'Prazo encerrado. Atualizando a corrida…',
  review:'Pagamento em análise. Não solicite outro Pix. Procure o suporte.',
  cancelled:'Corrida cancelada. Não solicite outro Pix.',
};

function parseOffer(data:unknown, requestTime:number):Offer {
  const v=data as Offer & {expires_at:string; server_now:string; bank_verified:boolean};
  if (!v || typeof v.state!=='string' || !Object.hasOwn(messages,v.state) || v.bank_verified!==false ||
      typeof v.timed_out!=='boolean' || (v.timed_out && v.state!=='expired' && v.state!=='review') ||
      (v.state==='expired' && !v.timed_out) ||
      typeof v.offer_id!=='string' || !uuid.test(v.offer_id) || !Number.isSafeInteger(v.amount_cents) || v.amount_cents<=0 ||
      typeof v.extended!=='boolean' || typeof v.expires_at!=='string' || typeof v.server_now!=='string') throw Error('offer');
  const remaining=Date.parse(v.expires_at)-Date.parse(v.server_now);
  if (!Number.isFinite(remaining) || remaining>(v.extended?180001:120001)) throw Error('deadline');
  return {state:v.state,offer_id:v.offer_id,amount_cents:v.amount_cents,extended:v.extended,
    timed_out:v.timed_out,deadline:requestTime+Math.max(0,remaining)};
}

function parseAmount(text:string){
  const match=/^(0|[1-9]\d{0,7})(?:[,.](\d{1,2}))?$/.exec(text.trim());
  return match?Number(match[1])*100+Number((match[2]??'').padEnd(2,'0')):null;
}

function resync(){window.dispatchEvent(new Event('apois:driver-resync-964'));}

// Only a current server response for this precise driver and ride can end the wait.
// This UI condition is additional to the transactional arrival and PIN guards in Corridas.
export function useDriverPix88(active:Ride|null,driverId:string|null){
  const applies=active?.payment_method==='pix_direct_apois' &&
    (active.status==='motorista_a_caminho'||active.status==='motorista_chegou');
  const ride=applies && driverId && active.driver_id===driverId ? active.id : null;
  const scope=ride?driverId+':'+ride:null;
  const [result,setResult]=useState<{scope:string;offer:Offer|null;note:string;saving:boolean}|null>(null);
  const current=scope && result?.scope===scope ? result : null;
  const sync=useRef<(op?:Operation)=>void>(()=>{});
  useEffect(()=>{
    setResult(null);
    if (!scope || !ride) return;
    let closed=false, actor:string|undefined, previous:Offer|null=null;
    let request:AbortController|null=null, timer:number|undefined, failures=0, posting=false;
    const stop=()=>{closed=true;clearTimeout(timer);request?.abort();};
    const expire=()=>{stop();setResult(null);resync();};
    const refresh=async(op?:Operation)=>{
      if(closed || document.hidden || previous?.state==='received')return;
      if(op && (op.offer!==previous || op.offer.state!=='reported' || op.cents!==op.offer.amount_cents)) return;
      if(op && performance.now()>=op.offer.deadline){void refresh();return;}
      if(posting || (request && !op)) return;
      request?.abort();
      posting=!!op;
      clearTimeout(timer);
      const deadline=new AbortController(); request=deadline;
      const timeout=window.setTimeout(()=>deadline.abort(),9500);
      if(op)setResult({scope,offer:op.offer,note:'',saving:true});
      const started=performance.now();
      try {
        const {data,error}=await supabase.rpc('apois_ride_pix_v1' as never,{
          _ride_id:ride, _action:op?'receive':'status', _offer_id:op?.offer.offer_id??null, _amount_cents:op?.cents??null,
        } as never).abortSignal(deadline.signal);
        if(closed || request!==deadline)return;
        if(error || deadline.signal.aborted)throw Error('pix');
        const offer=parseOffer(data,started);
        if(previous && (previous.offer_id!==offer.offer_id || previous.amount_cents!==offer.amount_cents))throw Error('changed');
        previous=offer; failures=0;
        setResult({scope,offer,note:'',saving:false});
        if(offer.timed_out||offer.state==='cancelled')resync();
      } catch {
        if(closed || request!==deadline)return;
        failures=Math.min(3,failures+1);
        setResult({scope,offer:null,saving:false,note:op?'Declaração não confirmada. Consulte o estado antes de continuar.':
          'Não foi possível consultar o Pix. Aguarde a atualização.'});
        resync();
      } finally {
        clearTimeout(timeout);
        if(request===deadline){
          request=null;posting=false;
          if(!closed && !document.hidden && previous?.state!=='received') {
            const delay=failures?2000*(2**failures):previous?.state==='review'&&!previous.timed_out?12000:3500;
            timer=window.setTimeout(()=>void refresh(),delay);
          }
        }
      }
    };
    sync.current=refresh;
    const resume=()=>{if(document.hidden)clearTimeout(timer);else void refresh();};
    const {data:auth}=supabase.auth.onAuthStateChange((event,session)=>{
      if(event==='SIGNED_OUT' || (actor && session && session.user.id!==actor))expire();
      else if(session) actor=session.user.id;
    });
    document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);
    void refresh();
    return ()=>{stop();auth.subscription.unsubscribe();sync.current=()=>{};
      document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);};
  },[scope,ride]);
  return {blocked:applies && current?.offer?.state!=='received', offer:current?.offer??null,
    note:current?.note??'',saving:!!current?.saving,refresh:(op?:Operation)=>sync.current(op)};
}

function Countdown({offer,onDeadline}:{offer:Offer;onDeadline:()=>void}){
  const [now,setNow]=useState(()=>performance.now());
  const ticked=useRef('');
  const seconds=Math.max(0,Math.ceil((offer.deadline-now)/1000));
  const revision=offer.offer_id+':'+String(offer.extended);
  useEffect(()=>{
    if(seconds===0){
      if(ticked.current!==revision){ticked.current=revision;resync();onDeadline();}
      return;
    }
    const t=window.setTimeout(()=>setNow(performance.now()),Math.min(1000,Math.max(100,offer.deadline-performance.now())));
    return ()=>clearTimeout(t);
  },[now,seconds,revision,offer.deadline]);
  return <p className="text-xs font-semibold text-slate-600">
    {seconds>0?<><span className="tabular-nums">{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</span> restantes</>:'Verificando o prazo…'}
    {offer.extended && <span role="status" className="ml-2 text-amber-800">Prazo prorrogado +1 min</span>}
  </p>;
}

function Declare({offer,saving,send}:{offer:Offer;saving:boolean;send:(op:Operation)=>void}){
  const [text,setText]=useState('');
  const [confirmed,setConfirmed]=useState(false);
  const cents=parseAmount(text);
  const matches=cents===offer.amount_cents;
  const canSend=matches && confirmed && !saving && offer.deadline>performance.now();
  return <form className="mt-2 space-y-2" onSubmit={event=>{
    event.preventDefault();
    if(canSend && cents!==null)send({offer,cents});
  }}>
    <label className="block text-xs font-semibold">Valor recebido em reais
      <input className={field} type="text" autoComplete="off" inputMode="decimal" maxLength={11} placeholder="0,00" disabled={saving}
        value={text} onChange={e=>{setText(e.target.value);setConfirmed(false);}}/>
    </label>
    {text && !matches && <p role="alert" className="text-xs text-red-800">O valor não confere. Verifique seu extrato. Não peça novo pagamento.</p>}
    <label className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" className="h-5 w-5 shrink-0" checked={confirmed}
      disabled={!matches||saving} onChange={e=>setConfirmed(e.target.checked)}/>Conferi o crédito no meu banco.</label>
    <button className={primary+' w-full'} type="submit" disabled={!canSend}>{saving?'Registrando…':'Declarar recebimento'}</button>
    <p className="text-xs text-slate-600">A APOIS não verifica o crédito no banco.</p>
  </form>;
}

export function DriverPixWait88({pix,onCancel}:{pix:ReturnType<typeof useDriverPix88>;onCancel:()=>Promise<void>}){
  const {offer,note,refresh,saving}=pix;
  const cancelLock=useRef(false);
  const [cancelling,setCancelling]=useState(false);
  const waiting=offer?.state==='offer'||offer?.state==='presented';
  const timeoutReview=offer?.timed_out && offer.state==='review';
  return <section data-apois-driver-pix88="true" aria-label="Pix direto da corrida"
    className="absolute z-40 space-y-1 overflow-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-3 text-sm text-slate-950 shadow-lg"
    style={{left:'max(8px,env(safe-area-inset-left))',top:'max(8px,env(safe-area-inset-top))',
      width:'min(22rem, calc(100% - 86px - env(safe-area-inset-right) - env(safe-area-inset-left)))',maxHeight:'calc(100% - 76px - env(safe-area-inset-top) - env(safe-area-inset-bottom))'}}>
    <div className="flex flex-wrap items-center justify-between gap-1 font-bold">
      <h2 className="text-[#B91C1C]">Pix direto</h2>
      {offer && <strong className="tabular-nums">{currency.format(offer.amount_cents/100)}</strong>}
    </div>
    {(!offer || waiting || offer.state==='reported') && <p className="font-semibold leading-tight">Aguarde o pagamento antes de se deslocar.</p>}
    <p role="status" className="text-sm leading-snug">{note || (timeoutReview ? 'Prazo encerrado. Não se desloque. Se houve crédito, confira o extrato e procure o suporte.' : offer ? messages[offer.state] : 'Consultando…')}</p>
    {(waiting || offer?.state==='reported') && <Countdown offer={offer} onDeadline={refresh}/>}
    {offer?.state==='reported' && <Declare key={offer.offer_id} offer={offer} saving={saving||cancelling} send={refresh}/>}
    <div className="flex flex-wrap justify-between gap-1 text-xs font-bold">
      <button className="min-h-11 px-1 text-slate-700" type="button" disabled={saving} onClick={()=>refresh()}>Atualizar</button>
      <button className="min-h-11 px-1 text-[#991B1B]" type="button" disabled={saving||cancelling||offer?.timed_out||offer?.state==='cancelled'} onClick={async()=>{
        if(saving||cancelLock.current)return;
        setCancelling(true);cancelLock.current=true;
        try{await onCancel();}catch{resync();}finally{cancelLock.current=false;setCancelling(false);}
      }}>Cancelar corrida</button>
    </div>
  </section>;
}
