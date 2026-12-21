// APOIS_CORRIDAS_WORKSPACE=<composed .work/corridas> node --test passenger-payments89.test.mjs
// Exercise the pinned Supabase JS/PostgREST and React Query clients offline.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import test from 'node:test';

const require = createRequire(join(resolve(process.env.APOIS_CORRIDAS_WORKSPACE || '.work/corridas'), 'package.json'));
const ts = require('typescript');
const {createClient} = require('@supabase/supabase-js');
const {QueryClient, InfiniteQueryObserver} = require('@tanstack/react-query');
const file = 'passenger-payments89.ts';
const source = readFileSync(new URL(file, import.meta.url), 'utf8');
const js = ts.transpileModule(source, {fileName: file,
  compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS}}).outputText;
const owner = '10000000-0000-4000-8000-000000000001';
const other = '10000000-0000-4000-8000-000000000002';
const date = '2026-07-10T12:00:00.000Z';
function ride(id, payment_method = 'cash', fields = {}) {
  return {id, passenger_id:owner, status:'finalizada', created_at:date, completed_at:date,
    origin_name:'Origem', destination_name:'Destino', payment_method, final_price:24.25, ...fields};
}
function cash(ride_id, fields = {}) {
  return {ride_id, passenger_id:owner, payment_method:'cash', status:'settled', currency:'BRL',
    paid_at:date, settled_at:date, payment_status:'cash_confirmed', passenger_charge:24.25,
    refunded_amount:0, cash_amount:24.25, wallet_amount:0, payment_provider:null, provider_payment_id:null, ...fields};
}
function fee(id, status, fields = {}) {
  return {id, passenger_id:owner, ride_id:id, status, amount:2, reason:'Cancelamento', created_at:date, ...fields};
}

// Supply the query options to real observers. The fetch replacement never
// delegates to the network and the tests inspect the SDK's actual REST URLs.
function harness(t, routes = {}) {
  const calls = [];
  const supabase = createClient('http://127.0.0.1:1', 'offline-test-only', {
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
    global:{fetch:async (request,init) => {
      const url = new URL(request);
      const table = url.pathname.split('/').at(-1);
      const params = Object.fromEntries(url.searchParams);
      const call = {table, params, method:init.method, signal:init.signal};
      calls.push(call);
      const source = routes[table] ?? [];
      const result = typeof source === 'function' ? await source(call) : source;
      if (result instanceof Response) return result;
      const rows = result.slice(Number(params.offset ?? 0), Number(params.offset ?? 0) + Number(params.limit ?? result.length));
      const headers = {'Content-Type':'application/json', 'Content-Range':`0-${rows.length}/${result.length}`};
      return new Response(JSON.stringify(rows), {status:200,headers});
    }},
  });
  const client = new QueryClient();
  const live = new Map();
  const hooks = {useQueryClient:() => client, useInfiniteQuery:options => {
    const section = options.queryKey.at(-1);
    let entry = live.get(section);
    if (!entry) {
      const observer = new InfiniteQueryObserver(client, options);
      entry = {observer, stop:observer.subscribe(()=>{})};
      live.set(section,entry);
    } else entry.observer.setOptions(options);
    return entry.observer.getCurrentResult();
  }};
  const exports = {};
  new Function('exports','require',js)(exports, k => {
    if (k === '@tanstack/react-query') return hooks;
    if (k === '@/integrations/supabase/client') return {supabase};
    throw new Error(`Unexpected import: ${k}`);
  });
  const render = (id=owner) => exports.usePassengerPayments89(id);
  const finished = async (id=owner) => {
    render(id);
    for(let i=0; i<80 && client.isFetching(); i++) await new Promise(r=>setImmediate(r));
    assert.equal(client.isFetching(), 0);
    return render(id);
  };
  t.after(()=>{
    for (const entry of live.values()) entry.stop();
    client.clear();
    for (const {method,table,params} of calls) {
      assert.equal(method,'GET');
      assert.ok(['rides','ride_settlements','ride_pix_payments','cancellation_fees'].includes(table));
      assert.ok([`eq.${owner}`,`eq.${other}`].includes(params.passenger_id));
      assert.doesNotMatch(params.select,/\*|balance|estimated_price|share_token|security_code|br_code/);
    }
  });
  return {render,finished,calls,available:exports.availableMethods89,summary:exports.historyFinancialEvidence};
}

test('catálogo: só dinheiro e Pix direto ativos e habilitados, independente dos métodos históricos', t=>{
  const {available} = harness(t);
  const active = code => ({code,enabled:true,isActive:true});
  const historical = ['credit','wallet','pix','pix_direct','debit'].map(active);
  const cash = active('cash'), pix = active('pix_direct_apois');
  assert.deepEqual(available([cash,pix,...historical]), [cash,pix]);
  assert.deepEqual(available([cash,{...pix,enabled:false}]), [cash]);
  assert.deepEqual(available([{...cash,isActive:false},{...pix,enabled:'true'}]), []);
});

test('consulta autenticada por domínio, ordenação estável, lote por página e paginação sem duplicatas', async t=>{
  const rows = Array.from({length:14}, (_,i)=>ride(`r${i}`));
  const {calls,finished} = harness(t,{rides:rows});
  const first = await finished();
  assert.equal(first.history.state,'ready');
  assert.equal(first.history.items.length,10);
  assert.equal(first.history.hasMore,true);
  assert.equal(first.fees.items.length,0);
  const query = calls.find(c => c.table==='rides').params;
  assert.equal(query.order,'created_at.desc,id.desc');
  assert.equal(query.status,'eq.finalizada');
  assert.equal(query.limit,'11');
  for (const c of calls.filter(c => c.table.startsWith('ride_'))) {
    assert.match(c.params.ride_id,/^in\.\(r0,r1,.*r9\)$/);
  }
  rows.unshift(ride('new'));
  first.history.loadMore(); first.history.loadMore();
  const next = await finished();
  assert.equal(next.history.hasMore,false);
  assert.equal(next.history.items.length,14);
  assert.equal(calls.filter(c=>c.table==='rides').length,2);
  assert.equal(calls.filter(c=>c.table==='rides')[1].params.offset,'10');
  next.refresh();
  const reset = await finished();
  assert.equal(reset.history.items[0].id,'new');
  assert.equal(reset.history.items.length,10);
});

test('nunca converte estimativa em valor final, cria saldo, link externo ou situação sem prova', async t=>{
  const {finished} = harness(t,{rides:[
    ride('a','wallet',{final_price:null,estimated_price:40,receipt_url:'javascript:fake',created_at:null,completed_at:'invalid'}),
    ride('b','__proto__',{final_price:-5}), ride('c','pix_direct_apois',{final_price:0}),
    ride('d','pix',{final_price:'9.90'}),ride('e','cash',{final_price:9.999}),
  ]});
  const {history} = await finished();
  assert.deepEqual(history.items.map(i=>i.amount),[null,null,0,null,null]);
  assert.deepEqual(history.items.map(i=>i.method),['Pagamento legado',null,'Pix direto ao motorista','Pix','Dinheiro']);
  assert.equal(history.items[0].date,null);
  assert.ok(history.items.every(i=>i.status===null && i.receipt===null));
  assert.doesNotMatch(JSON.stringify(history.items),/carteira|saldo|javascript|wallet|estimated_price/i);
});

test('recebimento declarado pelo motorista não é confirmação bancária; conflitos não comprovam quitação', async t=>{
  const direct = {payment_method:'pix_direct_apois',payment_status:'confirmed',cash_amount:0};
  const ids = ['a','b','c','d','e','f','g','h'];
  const {finished} = harness(t,{
    rides:ids.map(id=>ride(id,id==='b'||id==='g' ? direct.payment_method : 'cash')),
    ride_settlements:[cash('a'),cash('b',direct),cash('c',{refunded_amount:1}),cash('d'),cash('d'),
      cash('e',{passenger_charge:19}),cash('f',{currency:'USD'}),cash('g',{...direct,payment_provider:'unexpected'}),
      cash('h',{payment_status:'pending'})],
  });
  const {history} = await finished();
  assert.deepEqual(history.items.map(i=>i.status),['Recebimento em dinheiro registrado',
    'Recebimento informado pelo motorista','Registro de reembolso; não representa quitação atual.',null,null,null,null,null]);
});

test('pagamentos eletrônicos antigos exigem evidência financeira coerente sem vazar identificadores', async t=>{
  const proof = {passenger_id:owner,status:'confirmed',amount_cents:2425,paid_at:date,
    provider:'processor-only',provider_payment_id:'never-show'};
  const pay = {payment_provider:proof.provider,provider_payment_id:proof.provider_payment_id,
    cash_amount:0,payment_method:'pix',payment_status:'confirmed'};
  const {finished} = harness(t,{
    rides:[ride('a','pix'),ride('b','pix'),ride('c','credit_card'),ride('d','pix'),ride('e','pix')],
    ride_settlements:[cash('a',pay),cash('b',{...pay,provider_payment_id:'divergent'}),
      cash('c',{...pay,payment_method:'credit_card'})],
    ride_pix_payments:[{...proof,ride_id:'a'},{...proof,ride_id:'b'},{...proof,ride_id:'d',status:'refunded'},
      {...proof,ride_id:'e',amount_cents:2424}],
  });
  const {history} = await finished();
  assert.deepEqual(history.items.map(i=>i.status),['Pagamento confirmado',null,'Pagamento confirmado',
    'Registro de reembolso; não representa quitação atual.',null]);
  assert.doesNotMatch(JSON.stringify(history),/processor-only|never-show|divergent/);
});

test('taxas apenas do registro financeiro; status pago exige provedor, data e mesmo valor', async t=>{
  const proof = {paid_at:date,provider:'processor-only',provider_payment_id:'never-show'};
  const fees = [fee('a','pending'),fee('b','pending',{amount:0}),fee('c','cancelled'),fee('d','paid',proof),
    fee('e','paid'),fee('f','unknown'),fee('g','paid',proof)];
  const {finished,calls} = harness(t,{cancellation_fees:({params})=>params.id
    ? [fees[3],fees[4],{...fees[6],amount:300}]
    : fees});
  const result = await finished();
  assert.equal(result.fees.state,'ready');
  assert.deepEqual(result.fees.items.map(f=>f.status),['Pendente',null,'Cancelada','Paga',null,null,null]);
  assert.deepEqual(result.fees.items.filter(f=>f.pending).map(f=>f.id),['a']);
  assert.doesNotMatch(JSON.stringify(result.fees),/processor-only|never-show/);
  assert.equal(calls.filter(c=>c.table.startsWith('ride_')).length,0);
});

const failed = () => new Response('{"message":"offline"}',{status:403});
test('falha de taxas não equivale a nenhuma taxa; evidência parcial nunca confirma uma tarifa', async t=>{
  const {finished} = harness(t,{rides:[ride('a')], cancellation_fees:failed, ride_settlements:()=>
    new Response(JSON.stringify([cash('a')]),{headers:{'Content-Range':'0-0/2'}})});
  const {history,fees} = await finished();
  assert.equal(fees.state,'failed');
  assert.equal(history.state,'ready');
  assert.equal(history.items[0].amount,24.25);
  assert.equal(history.items[0].status,null);
});

test('isola conta mesmo com linhas inconsistentes e resposta tardia de outra sessão', async t=>{
  let release;
  const late = new Promise(resolve=>{release=resolve});
  const {render,finished,calls} = harness(t,{
    rides:({params})=>params.passenger_id===`eq.${owner}` ? late : [ride('other','cash',{passenger_id:other})],
    cancellation_fees:[fee('a','pending')],
  });
  render(null);
  assert.equal(calls.length,0);
  render(owner);
  await new Promise(r=>setImmediate(r));
  const old = calls.find(c=>c.table==='rides');
  assert.ok(old);
  assert.deepEqual(render(other).history.items,[]);
  assert.equal(old.signal.aborted,true);
  release([ride('first-owner')]);
  const {history,fees} = await finished(other);
  assert.deepEqual(history.items.map(i=>i.id),['other']);
  assert.equal(fees.state,'failed');
  assert.deepEqual(fees.items,[]);
  assert.deepEqual(render(null).history.items,[]);
});

test('falha na próxima página conserva os registros já visíveis e permite tentar outra vez',async t=>{
  const rows = Array.from({length:11}, (_,i)=>ride('r'+i));
  let unavailable=true;
  const {finished} = harness(t,{rides:({params})=>params.offset==='10'&&unavailable ? failed() : rows});
  (await finished()).history.loadMore();
  const prev = await finished();
  assert.equal(prev.history.state,'ready');
  assert.equal(prev.history.items.length,10);
  assert.equal(prev.history.moreFailed,true);
  unavailable=false;
  prev.history.loadMore();
  const next = await finished();
  assert.equal(next.history.moreFailed,false);
  assert.equal(next.history.items.length,11);
});

test('Corridas e Pagamentos não confirmam valores divergentes, reembolsos ou registros de outra conta', async t=>{
  const rides = [ride('a'),ride('b','credit_card'),ride('c'),ride('d','pix_direct_apois'),ride('e','pix')];
  const settlements = [cash('a',{passenger_charge:30}),cash('b',{payment_provider:'test',provider_payment_id:'test',
    payment_status:'confirmed',payment_method:'credit_card',passenger_charge:19}),cash('c',{status:'refunded'}),
    cash('d',{payment_method:'pix_direct_apois',payment_status:'confirmed',cash_amount:0})];
  const pix = {ride_id:'e',passenger_id:owner,status:'confirmed',amount_cents:2425,paid_at:date,
    provider:'test',provider_payment_id:'test'};
  const {summary,finished} = harness(t,{rides,ride_settlements:settlements,ride_pix_payments:[pix,pix]});
  const {history} = await finished();
  const summaries = rides.map(r=>summary(r,settlements.filter(s=>s.ride_id===r.id),r.id==='e'?[pix,pix]:[],[]));
  for (const i of [0,1,4]) {
    assert.equal(history.items[i].status,null);
    assert.doesNotMatch(summaries[i],/Recebimento|Pagamento confirmado/);
  }
  assert.match(summaries[2],/Registro de reembolso/);
  assert.equal(summaries[2],history.items[2].status);
  assert.match(summaries[3],/Recebimento informado pelo motorista: .*24,25.*extrato/);
  assert.match(summary(ride('a'),[cash('a',{passenger_id:other})],[],[]),/indisponível/);
  assert.match(summary(ride('a'),[cash('other-ride')],[],[]),/indisponível/);
});

test('Corridas: taxa registrada prevalece sobre indicação zerada; ausência nunca confirma isenção',t=>{
  const {summary} = harness(t);
  const cancelled = ride('r','cash',{status:'cancelada_passageiro',cancellation_fee:0});
  const registered = fee('abcdef09-1234','pending',{ride_id:'r'});
  assert.match(summary(cancelled,[],[],[registered]),/Ref\. ABCDEF09 · Pendente: .*2,00/);
  assert.match(summary(cancelled,[],[],[]),/Sem registro financeiro de taxa disponível/);
  assert.match(summary({...cancelled,cancellation_fee:8},[],[],[]),/Valor indicado na corrida: .*8,00.*Sem registro/);
  assert.match(summary(cancelled,[],[],[registered,registered]),/divergentes/);
  const paid = {...registered,status:'paid'};
  assert.doesNotMatch(summary(cancelled,[],[],[paid]),/Paga/);
  assert.match(summary(cancelled,[],[],[{...paid,paid_at:date,provider:'test',provider_payment_id:'test'}]),/Paga:/);
  assert.match(summary({...cancelled,status:'expired'},[],[],[registered]),/Pendente/);
});
