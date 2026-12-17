// BHO947: regression of the passenger recovery cycle with the real guard and the
// real transport of the effective composition. No network, no React, no APK.
// Run: node --test passenger-recovery-cycle-bho947.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRecoveryController,recoveryMessage,RECOVERY_SAFE_WINDOW_MS,RECOVERY_MAX_ATTEMPTS} from './passenger-recovery-cycle-bho947.mjs';
import {createRecoveryController as createBho946Controller} from './passenger-recovery-cycle-bho946.mjs';
import {createPendingRideGuard} from './passenger-pending-ride-bho946.mjs';
import {createQuoteClientTransport} from './passenger-quote-transport-bho946.mjs';

const here=dirname(fileURLToPath(import.meta.url));
const AUTH='11111111-1111-4111-8111-111111111111';        // auth account id (session.user.id)
const PASSENGER='22222222-2222-4222-8222-222222222222';   // domain user id (rides.passenger_id)
const KEY='d955b68f-7b9b-4738-a118-5dc1c188c2e5';
const RIDE='761fd5c4-8105-43f9-ab6f-f1ea60968fd7';
const CENTS=1813;
const PENDING='apois.ride.pending.v1.'+AUTH;

// Identical to the BHO923 helper installed in the app.
function classifyReceipt(receipt,row,owner,key){
 if(!owner||!key||receipt?.state!=="committed"||!row||row.id!==receipt.rideId||row.passenger_id!==owner)return "unverified";
 if(!Number.isSafeInteger(receipt.cents)||receipt.cents<=0||typeof row.estimated_price!=="number"||Math.round(row.estimated_price*100)!==receipt.cents)return "unverified";
 if(["finalizada","cancelada_passageiro","cancelada_motorista","expired"].includes(row.status))return "terminal";
 if(!["aguardando_pagamento","procurar_motorista","motorista_a_caminho","motorista_chegou","em_viagem"].includes(row.status))return "unverified";
 return receipt.requestKey===key.toLowerCase()?"current":"previous_active";
}

// Server with the semantics of apois_passenger_request_terminal_v1.
function createServer({receipts={},rides={}}={}){
 const calls=[];
 const state={receipts:{...receipts},rides:{...rides}};
 async function invoke(body,token){
  calls.push({...body});
  if(token!=='a.b.c')return {data:null,error:{context:{status:401}}};
  const key=body.request_key;
  if(body.action==='recover'||body.action==='close_pending'){
   const terminal=state.receipts[key];
   if(terminal){
    if(terminal.state==='closed')return {data:{ok:true,state:'closed',request_key:key},error:null};
    return {data:{ok:true,state:'committed',request_key:key,rideId:terminal.rideId,cents:terminal.cents,reused:true},error:null};
   }
   const saved=Object.values(state.rides).find(r=>r.request_key===key);
   if(saved)return {data:{ok:true,state:'committed',request_key:key,rideId:saved.id,cents:saved.cents,reused:true},error:null};
   if(body.action==='recover')return {data:{ok:true,state:'unresolved',request_key:key},error:null};
   state.receipts[key]={state:'closed'};
   return {data:{ok:true,state:'closed',request_key:key},error:null};
  }
  if(body.action==='create'){
   const terminal=state.receipts[key];
   if(terminal)return {data:{ok:true,state:terminal.state==='closed'?'closed':'committed',request_key:key,rideId:terminal.rideId??null},error:null};
   const id='ride-'+(Object.keys(state.rides).length+1);
   state.rides[id]={id,request_key:key,cents:body.expected_price_cents,status:'procurar_motorista'};
   state.receipts[key]={state:'committed',rideId:id,cents:body.expected_price_cents};
   return {data:{ok:true,rideId:id,status:'procurar_motorista',estimated_price:body.expected_price_cents/100,fare_amount_cents:body.expected_price_cents,request_key:key},error:null};
  }
  return {data:null,error:{context:{status:400}}};
 }
 return {invoke,calls,state};
}

function memoryStorage(){
 const m=new Map();
 return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>{m.set(k,String(v));},removeItem:k=>{m.delete(k);}};
}

function harness({server,storage=memoryStorage(),ride,rowOwner=PASSENGER,getRide,makeGuard,backoffMs,startAt=1_000_000}={}){
 let t=startAt,seq=0;
 const timers=new Map(),snapshots=[],navigations=[],reads=[];
 const session={access_token:'a.b.c',user:{id:AUTH}};
 const transport=createQuoteClientTransport({invoke:server.invoke,getSession:async()=>session,identity:()=>AUTH});
 const guard=createPendingRideGuard({...transport,identity:()=>AUTH,storage,withLock:async(_key,fn)=>fn()});
 const row=ride??{id:RIDE,passenger_id:PASSENGER,status:'finalizada',estimated_price:CENTS/100};
 const deps={
  makeGuard:makeGuard??(()=>guard),
  // Mirrors the pinned service: a row read with any id other than the domain user id fails.
  getRide:async(rideId,userId)=>{reads.push(userId);if(getRide)return getRide(rideId,userId);if(rideId!==row.id)throw Error('not_found');if(row.passenger_id!==userId)throw Error('unauthorized');return row;},
  navigate:async rideId=>{navigations.push(rideId);},
  classifyReceipt,
  hasPending:()=>storage.getItem(PENDING)!==null,
  isEnabled:()=>true,
  getOwner:()=>AUTH,
  getPassengerId:()=>rowOwner,
  notify:s=>snapshots.push(s),
  now:()=>t,
  setTimer:(fn,ms)=>{const id=++seq;timers.set(id,{fn,at:t+ms});return id;},
  clearTimer:id=>{timers.delete(id);},
  ...(backoffMs?{backoffMs}:{})
 };
 const controller=createRecoveryController(deps);
 const flush=async()=>{for(let i=0;i<60;i++)await new Promise(r=>setImmediate(r));};
 const advance=async ms=>{t+=ms;const due=[...timers.entries()].filter(([,v])=>v.at<=t).sort((a,b)=>a[1].at-b[1].at);for(const [id,v] of due){timers.delete(id);v.fn();await flush();}};
 const pending=()=>storage.getItem(PENDING)!==null;
 const actions=()=>server.calls.map(c=>c.action);
 return {controller,deps,storage,snapshots,navigations,reads,flush,advance,pending,actions,last:()=>snapshots.at(-1)};
}

function withPending(storage=memoryStorage()){
 storage.setItem(PENDING,JSON.stringify({cents:CENTS,requestKey:KEY}));
 return storage;
}

test('causa raiz: corrida encerrada é liberada lendo a linha com o id de domínio',async()=>{
 const server=createServer({receipts:{[KEY]:{state:'committed',rideId:RIDE,cents:CENTS}}});
 const h=harness({server,storage:withPending()});
 await h.controller.update(false);await h.flush();
 assert.equal(h.last().phase,'released');
 assert.equal(h.last().blocked,false);
 assert.match(h.last().note,/já terminou/);
 assert.deepEqual(h.reads,[PASSENGER]);
 assert.equal(h.pending(),false);
 assert.deepEqual(h.actions(),['recover','recover']);
 assert.deepEqual(h.navigations,[]);
});

test('causa raiz comprovada: o ciclo BHO946 com o id da conta bloqueia com unknown_error',async()=>{
 const server=createServer({receipts:{[KEY]:{state:'committed',rideId:RIDE,cents:CENTS}}});
 const h=harness({server,storage:withPending()});
 const legacy=createBho946Controller({...h.deps,getOwner:()=>AUTH});
 await legacy.update(false);await h.flush();
 assert.equal(legacy.snapshot().phase,'failed');
 assert.equal(legacy.snapshot().failure,'unknown_error');
 assert.equal(legacy.snapshot().blocked,true);
 assert.equal(h.pending(),true);
});

test('corrida ativa da mesma chave abre a corrida e não cria outra',async()=>{
 const server=createServer({receipts:{[KEY]:{state:'committed',rideId:RIDE,cents:CENTS}}});
 const h=harness({server,storage:withPending(),ride:{id:RIDE,passenger_id:PASSENGER,status:'procurar_motorista',estimated_price:CENTS/100}});
 await h.controller.update(false);await h.flush();
 assert.equal(h.last().phase,'opened');
 assert.deepEqual(h.navigations,[RIDE]);
 assert.deepEqual(h.actions(),['recover']);
 assert.equal(h.pending(),true);
});

for(const status of ['finalizada','cancelada_passageiro','cancelada_motorista','expired']){
 test(`corrida ${status} é reconhecida e liberada`,async()=>{
  const server=createServer({receipts:{[KEY]:{state:'committed',rideId:RIDE,cents:CENTS}}});
  const h=harness({server,storage:withPending(),ride:{id:RIDE,passenger_id:PASSENGER,status,estimated_price:CENTS/100}});
  await h.controller.update(false);await h.flush();
  assert.equal(h.last().phase,'released');
  assert.equal(h.pending(),false);
  assert.deepEqual(h.navigations,[]);
 });
}

test('chave sem recibo espera a janela segura e só então encerra; chave fechada não cria corrida',async()=>{
 const server=createServer();
 // The guard stamps the first sighting with the wall clock, so this case starts on the wall clock.
 const h=harness({server,storage:withPending(),startAt:Date.now()});
 await h.controller.update(false);await h.flush();
 assert.equal(h.last().phase,'waiting');
 assert.equal(h.last().safeWindow,true);
 assert.equal(h.last().retryInMs,RECOVERY_SAFE_WINDOW_MS+250);
 assert.deepEqual(h.actions(),['recover']);
 await h.advance(RECOVERY_SAFE_WINDOW_MS-1000);
 assert.equal(h.last().phase,'waiting');
 assert.deepEqual(h.actions(),['recover']);
 await h.advance(2000);
 assert.equal(h.last().phase,'released');
 // The key is checked again on the server before it is closed.
 assert.deepEqual(h.actions(),['recover','recover','close_pending']);
 assert.equal(h.pending(),false);
 // A closed key can never create a ride again: the guard submits, the server answers closed.
 const guard=createPendingRideGuard({...createQuoteClientTransport({invoke:server.invoke,getSession:async()=>({access_token:'a.b.c',user:{id:AUTH}}),identity:()=>AUTH}),identity:()=>AUTH,storage:h.storage,withLock:async(_k,fn)=>fn()});
 const again=await guard.submit({action:'create',payment_method:'cash',request_key:KEY,expected_price_cents:CENTS,quote_token:'x.'+'y'.repeat(43)});
 assert.equal(again.state,'closed');
 assert.equal(Object.keys(server.state.rides).length,0);
});

test('tentativa com resposta definitiva do servidor é encerrada sem esperar',async()=>{
 const server=createServer();
 const storage=withPending();
 storage.setItem('apois.ride.pending.meta.v1.'+AUTH,JSON.stringify({at:1_000_000-RECOVERY_SAFE_WINDOW_MS,settled:true}));
 const h=harness({server,storage});
 await h.controller.update(false);await h.flush();
 assert.equal(h.last().phase,'released');
 assert.deepEqual(h.actions(),['recover','close_pending']);
});

test('resposta inconclusiva: tentativas limitadas, sem liberar e sem duplicar',async()=>{
 const server=createServer({receipts:{[KEY]:{state:'committed',rideId:RIDE,cents:CENTS}}});
 const h=harness({server,storage:withPending(),getRide:async()=>{throw Error('not_found');}});
 await h.controller.update(false);await h.flush();
 assert.equal(h.last().phase,'waiting');
 for(const ms of [1500,4000,10000])await h.advance(ms);
 assert.equal(h.last().phase,'failed');
 assert.equal(h.last().blocked,true);
 assert.equal(h.reads.length,1+RECOVERY_MAX_ATTEMPTS);
 assert.deepEqual(h.actions(),Array(1+RECOVERY_MAX_ATTEMPTS).fill('recover'));
 assert.equal(h.pending(),true);
 assert.deepEqual(h.navigations,[]);
 assert.equal(h.last().message,recoveryMessage('receipt_unverified').message);
});

test('falha transitória de rede: tentativas limitadas e mensagem simples',async()=>{
 const server=createServer();
 // supabase.functions.invoke answers a fetch failure with an error object, never by throwing.
 server.invoke=async body=>{server.calls.push({...body});return {data:null,error:{name:'FunctionsFetchError',message:'Failed to fetch'}};};
 const h=harness({server,storage:withPending()});
 await h.controller.update(false);await h.flush();
 for(const ms of [1500,4000,10000])await h.advance(ms);
 assert.equal(h.last().phase,'failed');
 assert.equal(h.last().failure,'network_unavailable');
 assert.equal(server.calls.length,1+RECOVERY_MAX_ATTEMPTS);
 assert.equal(h.pending(),true);
 assert.ok(!/Código|unknown_error|network_unavailable/.test(h.last().message));
});

test('falha não transitória não é repetida',async()=>{
 const server=createServer();
 server.invoke=async body=>{server.calls.push({...body});return {data:null,error:{context:{status:401}}};};
 const h=harness({server,storage:withPending()});
 await h.controller.update(false);await h.flush();
 assert.equal(h.last().phase,'failed');
 assert.equal(h.last().failure,'auth_expired');
 assert.equal(server.calls.length,1);
 assert.equal(h.pending(),true);
});

test('ponte sem Web Locks: recovery_unavailable, nunca unknown_error',async()=>{
 const server=createServer({receipts:{[KEY]:{state:'committed',rideId:RIDE,cents:CENTS}}});
 const h=harness({server,storage:withPending(),makeGuard:()=>{throw Error('recovery_unavailable');}});
 await h.controller.update(false);await h.flush();
 assert.equal(h.last().phase,'failed');
 assert.equal(h.last().failure,'recovery_unavailable');
 assert.equal(server.calls.length,0);
});

test('sem chave pendente nada é consultado',async()=>{
 const server=createServer({receipts:{[KEY]:{state:'committed',rideId:RIDE,cents:CENTS}}});
 const h=harness({server});
 await h.controller.update(false);await h.flush();
 assert.equal(h.last().phase,'released');
 assert.equal(h.last().blocked,false);
 assert.equal(server.calls.length,0);
});

test('interface: sem botão intermediário, sem códigos técnicos, id de domínio na leitura',()=>{
 const panel=readFileSync(join(here,'passenger-pending-panel-bho947.tsx'),'utf8');
 for(const removed of ['Tentar novamente','Código:','recoveryMessage','retry()','Encerrar tentativa','Consultar solicitação'])assert.ok(!panel.includes(removed),removed);
 assert.ok(panel.includes('getPassengerId:()=>passenger.current'));
 assert.ok(panel.includes('getRide:(rideId,passengerId)=>activeRideService.getRideById(rideId,passengerId)'));
 assert.ok(panel.includes('getOwner:()=>account.current'));
 const cycle=readFileSync(join(here,'passenger-recovery-cycle-bho947.mjs'),'utf8');
 assert.ok(!cycle.includes('retry: ()'));
 for(const code of ['unknown_error','receipt_unverified','network_unavailable','auth_expired','recovery_unavailable','pending_corrupt','server_rejected']){
  const {message,retry}=recoveryMessage(code);
  assert.equal(typeof retry,'boolean');
  assert.ok(message.length>10&&!message.includes(code)&&!message.includes('Código'),code);
 }
});
