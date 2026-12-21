// APOIS_CORRIDAS_WORKSPACE=<generated .work/corridas> node --test passenger-pix88.test.mjs
// No keys, sessions, backend, real transfers or native build required.
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import test from 'node:test';
import {passengerChanges} from './passenger-ride86.mjs';
import {passengerChat} from './ride-chat86.mjs';
import {pixChanges} from './passenger-pix88.mjs';
import * as qr from './vendor/qrcode-generator-2.0.4.mjs';

const root = resolve(process.env.APOIS_CORRIDAS_WORKSPACE || '.work/corridas');
const require = createRequire(join(root, 'package.json'));
const ts = require('typescript');
const files = new Map(passengerChanges(root).map(({file, after}) => [file,after]));
const get = file => files.get(file) ?? readFileSync(join(root, 'src', file),'utf8');
const page = 'routes/_authenticated.corrida.$rideId.tsx';
const trip = 'components/rides/active/ApoisTripInProgressPremium.tsx';
const [active, inTrip] = passengerChat(get(page), get(trip));
files.set(page, active);
files.set(trip, inTrip);
const changes = pixChanges(root, files);
for (const {file, after} of changes) files.set(file, after);

function evaluate(file, mocks = {}, globals = {}, extra = '', signed = true) {
  const source = get(file).replaceAll('import.meta.env', `({VITE_APOIS_RIDE_QUOTE_HML:"${signed}"})`);
  const output = ts.transpileModule(source + extra, {fileName: file.replace(/\.mjs$/,'.js'),
    compilerOptions: {target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX}});
  const args = {exports:{},require:name => mocks[name] ?? (name === 'react/jsx-runtime' ? require(name) : {}),...globals};
  new Function(...Object.keys(args),output.outputText)(...Object.values(args));
  return args.exports;
}

const pix = 'pix_direct_apois';
const owner = '10000000-0000-4000-8000-000000000001';
const rideId = '20000000-0000-4000-8000-000000000002';
const offerId = '30000000-0000-4000-8000-000000000003';
const requestKey = '40000000-0000-4000-8000-000000000004';
const session = {user:{id:owner}, access_token:'fixture',scope:'scope-1'};
const token = 'test.'+'q'.repeat(43);
const body = {action:'create',payment_method:pix,quote_token:token,request_key:requestKey,expected_price_cents:2425};
const windowTimers = {setTimeout, clearTimeout, setInterval, clearInterval};
const next = () => new Promise(resolve => setImmediate(resolve));
const contract = evaluate('lib/passenger-pix-contract88.ts');

test('receita completa: mesmo chat, PIN protegido, tela fechada não mantém a transição de saída com um Pix antigo', () => {
  assert.equal(changes.length,27);
  assert.throws(() => pixChanges(join(root,'..')));
  assert.match(get(page), /<RideChat86 key=\{scope1012\}/);
  assert.match(get(trip), /<RideChat86 /);
  assert.match(get(page), /key=\{pixDirect88\?pixScope88\?\?"pix-closed"/);
  assert.match(get(page), /if\(!scope1012\|\|!allowedPin88\)return;/);
  assert.match(get(page), /const passengerPin=allowedPin88 && scope1012/);
  assert.match(get(page), /pixDirect88&&screenState==="active"&&scope1012/);
  assert.match(get(page), /apois_pix_timeout/);
  assert.match(get('routes/_authenticated.tsx'), /<PaymentMethodsProvider>\s*<PricingProvider>/);
  assert.match(get('hooks/use-pricing.tsx'), /payment_method: selectedMethod/);
  assert.match(get('hooks/rides/use-ride-request.tsx'), /verifiedRide\.payment_method!==selectedMethod/);
  assert.doesNotMatch(get('components/PassengerPix88.tsx'), /fetch\(|https?:\/\/|console\.|localStorage|sessionStorage|payment_method/);
});

test('só true do RPC habilita Pix: erro, null e string não removem dinheiro nem mudam uma escolha Pix para dinheiro', async () => {
  const methods = evaluate('services/payments/pix-direct-methods.mjs');
  const cash = {code:'cash',id:'id',enabled:true,is_active:true,requires_balance:false};
  for (const response of [{data:true},{data:false},{data:null},{data:'true'},{data:true,error:{}},{offline:true}]) {
    const supabase = {rpc(name) {
      if (name === 'get_passenger_payment_methods') return Promise.resolve({data:[cash,{...cash,code:'pix'}]});
      assert.equal(name,'apois_ride_pix_enabled_v1');
      return {abortSignal:async () => { if (response.offline) throw Error(); return response; }};
    }};
    const {paymentService} = evaluate('services/payments/payment-service.ts',{
      '@/integrations/supabase/client':{supabase}, './pix-direct-methods.mjs':methods
    },{window:windowTimers});
    const list = await paymentService.getPaymentMethods();
    assert.deepEqual(list.map(x => x.code),['cash',pix]);
    assert.equal(methods.availablePaymentChoice(list,null),'cash');
    assert.equal(methods.availablePaymentChoice(list,pix),response.data === true && !response.error ? pix : null);
    assert.equal(methods.isNewRidePaymentAllowed('pix'),false);
    assert.equal(methods.isNewRidePaymentAllowed('pix_direct'),false);
  }
});

test('escopo do preço e revisão diferenciam Pix de dinheiro para a mesma conta e trajeto', () => {
  const {reviewScope,reviewedSnapshotCents} = evaluate('lib/passenger-review-scope-bho464.mjs');
  const input = {owner,session:requestKey,category:{id:'car',code:'carros'},pickup:'a',
    route:{origin:{lat:1,lng:1},destination:{lat:2,lng:2}}};
  const scope = reviewScope({...input,method:pix});
  assert.ok(scope);
  assert.equal(reviewedSnapshotCents({scope,cents:2425},scope),2425);
  assert.equal(reviewedSnapshotCents({scope,cents:2425},reviewScope({...input,method:'cash'})),null);
  assert.equal(reviewScope({...input,method:'pix'}),null);
});

test('cotação Pix chama apenas passenger-pricing-estimate-pix, com método na raiz e preço assinado; dinheiro fica intocado', async () => {
  const calls = [];
  const supabase = {auth:{getSession:async () => ({data:{session}})},functions:{invoke:async (name,{body}) => {
    calls.push({name,body});
    return {data:{ok:true,currency:'BRL',estimates:[{categoryId:'a',category_key:'carros',available:true,
      pricingVersion:'test',estimatedPrice:24.25,total:24.25,originalPrice:24.25,quoteToken:token,quoteExpiresAt:Date.now()+45000}]}};
  }}};
  const service = enabled => evaluate('services/pricing/pricing-service.ts',{
    '@/lib/passenger-official-pricing-bho462.mjs':evaluate('lib/passenger-official-pricing-bho462.mjs'),
    '@/integrations/supabase/client':{supabase}
  },{window:windowTimers},'',enabled).pricingService;
  const cash = {categoryIds:['a']}, direct = {...cash,payment_method:pix};
  const pricing = service(true);
  await pricing.estimateFares(cash,owner);
  const estimate = await pricing.estimateFares(direct,owner);
  assert.equal(estimate.estimates[0].quoteToken,token);
  await assert.rejects(service(false).estimateFares(direct,owner), /pix_quote_required/);
  assert.deepEqual(calls,[{name:'passenger-pricing-estimate',body:{...cash,action:'estimate'}},
    {name:'passenger-pricing-estimate-pix',body:{...direct,action:'estimate'}}]);
});

function pendingHarness(reply) {
  const calls = [], data = new Map();
  const window = {...windowTimers,localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}};
  const supabase = {auth:{getSession:async () => ({data:{session}})},functions:{invoke:async (name,{body})=>{
    calls.push({name,body});
    return reply(body);
  }}};
  const {passengerPendingGuard} = evaluate('lib/passenger-quote-browser-bho459.ts',{
    '@/integrations/supabase/client':{supabase},
    './passenger-pending-ride-bho456.mjs':evaluate('lib/passenger-pending-ride-bho456.mjs'),
    './passenger-quote-transport-bho458.mjs':evaluate('lib/passenger-quote-transport-bho458.mjs')
  }, {window,navigator:{locks:{request:(key,options,fn)=>fn()}}});
  return {guard:()=>passengerPendingGuard(()=>owner),calls,data};
}
const committed = {ok:true,request_key:requestKey,rideId,payment_method:pix,status:'procurar_motorista',fare_amount_cents:2425,estimated_price:24.25};

test('Pix: criação idempotente, referências locais mínimas e recuperação original sem QR, credenciais ou nova criação', async () => {
  const {guard,calls,data} = pendingHarness(input=>({data:input.action==='create'?committed:{...committed,state:'committed',cents:2425}}));
  const first = await guard().submit(body);
  assert.equal(first.state,'committed');
  assert.deepEqual(calls[0],{name:'request-ride-pix',body});
  assert.deepEqual(JSON.parse(data.get('apois.ride.pending.v1.'+owner)),{requestKey,cents:2425,pix:true});
  const second = await guard().submit({...body,request_key:owner,payment_method:'cash'});
  assert.deepEqual(second,first);
  await guard().acknowledge(first);
  assert.equal(data.size,0);
  assert.deepEqual(calls.slice(1),Array(2).fill({name:'request-ride',body:{action:'recover',request_key:requestKey}}));
});

test('Pix: não tolera nem um centavo nem outro método; close_pending usa o endpoint original, sem fallback', async () => {
  for (const variation of [{fare_amount_cents:2426,estimated_price:24.26},{payment_method:'cash'}]) {
    const {guard,calls} = pendingHarness(input=>({data:input.action==='create'?{...committed,...variation}:
      {...committed,state:input.action==='recover'?'unresolved':'closed'}}));
    const active = guard();
    assert.deepEqual(await active.submit(body),{state:'unresolved'});
    assert.deepEqual(await active.abandon(),{state:'closed'});
    assert.deepEqual(calls.map(({name,body})=>[name,body.action]),[
      ['request-ride-pix','create'],['request-ride','recover'],['request-ride','close_pending']]);
  }
  const {guard} = pendingHarness(input => ({data:input.action==='create'?{...committed,fare_amount_cents:2426,estimated_price:24.26}:
    {...committed,state:'committed',cents:2426}}));
  await assert.rejects(guard().submit(body),/fare_diverged/);
  await assert.rejects(guard().recover(),/receipt_unverified/);
});

test('recuperação após prazo ou cancelamento confirma somente o recibo anterior e permite uma nova corrida Pix', async () => {
  const {createRecoveryController} = evaluate('lib/passenger-recovery-cycle-bho947.mjs');
  const {classifyReceipt} = evaluate('lib/passenger-fresh-receipt-bho923.mjs');
  const {report08RideDecision} = evaluate('hooks/rides/use-active-ride.tsx',{react:{createContext:()=>({})}},
    {},'\nexport {report08RideDecision};');
  const previous = {id:rideId,status:'motorista_a_caminho',driver_id:offerId,passenger_id:owner,estimated_price:24.25,
    updated_at:'2026-12-21T14:00:01.000001Z',payment_method:pix};
  for (const reason of ['apois_pix_timeout','apois_pix_timeout_review','apois_pix_driver_cancel','cancelada_passageiro']) {
    const row = {...previous,status:reason==='cancelada_passageiro'?reason:'expired',cancellation_reason:reason,
      updated_at:'2026-12-21T14:02:01.000002Z'};
    assert.equal(report08RideDecision(previous,row,false),'accept');
    assert.equal(report08RideDecision(previous,row,true),'accept');
    assert.equal(report08RideDecision(row,previous,false),'ignore');
    const {guard,calls,data} = pendingHarness(input=>({data:input.action==='create' ?
      {...committed,request_key:input.request_key,rideId:input.request_key===requestKey?rideId:offerId}:
      {...committed,state:'committed',cents:2425}}));
    await guard().submit(body);
    const recovery = createRecoveryController({makeGuard:guard,getRide:async()=>row,navigate:()=>assert.fail('terminal ride'),
      classifyReceipt,hasPending:()=>data.size>0,isEnabled:()=>true,getOwner:()=>owner,getPassengerId:()=>owner,notify:()=>{}});
    await recovery.update(false);
    assert.equal(recovery.snapshot().phase,'released');assert.equal(data.size,0);recovery.dispose();
    const result = await guard().submit({...body,request_key:offerId});
    assert.equal(result.rideId,offerId);
    assert.deepEqual(calls.map(x=>[x.name,x.body.action]),[
      ['request-ride-pix','create'],['request-ride','recover'],['request-ride','recover'],['request-ride-pix','create']]);
  }
});

test('redespacho repete a intenção Pix sem passar por request-ride; dinheiro não altera o corpo', async () => {
  const source = get('hooks/rides/use-active-ride.tsx');
  const action = source.slice(source.indexOf('  const redispatchPix88 ='),source.indexOf('  const scopeChanged ='));
  for (const method of [pix,'cash']) {
    const calls = [];
    const run = new Function('ride','userId','useEffect','document','navigator','supabase','window',action);
    run({payment_method:method,status:'procurar_motorista',passenger_id:owner,id:rideId},owner,fn=>fn(),
      {visibilityState:'visible'},{onLine:true},{functions:{invoke:async(name,{body})=>{calls.push({name,body});return {};}}},
      {setInterval:()=>1});
    await next();
    assert.deepEqual(calls,[{name:method===pix?'request-ride-pix':'request-ride',
      body:{action:'redispatch',ride_id:rideId,...(method===pix?{payment_method:pix}:{})}}]);
  }
});

test('dinheiro: preserva endpoint, tolerância e formato local; rejeita métodos antigos e cotação ausente', async () => {
  const {guard,calls,data} = pendingHarness(()=>({data:{...committed,payment_method:'cash',fare_amount_cents:2426,estimated_price:24.26}}));
  for (const invalid of [{payment_method:'pix'},{payment_method:'pix_direct'},{quote_token:''}]) {
    await assert.rejects(guard().submit({...body,...invalid}),/invalid_submission/);
  }
  const result = await guard().submit({...body,payment_method:'dinheiro'});
  assert.equal(result.cents,2426);
  assert.deepEqual(calls,[{name:'request-ride',body:{...body,payment_method:'cash'}}]);
  assert.deepEqual(JSON.parse(data.get('apois.ride.pending.v1.'+owner)),{cents:2425,requestKey});
});

const offer = {state:'offer',offer_id:offerId,amount_cents:2425,server_now:'2026-12-21T14:00:00.000Z',
  expires_at:'2026-12-21T14:02:00.000+00:00',extended:false,timed_out:false,recipient_name:'MOTORISTA TESTE',bank_verified:false,txid:null};
const sample = '00020126580014br.gov.bcb.pix013600000000-0000-4000-8000-000000000000520400005303986540524.255802BR5915MOTORISTA TESTE6009PETROLINA62290525AAAAAAAAAAAAAAAAAAAAAAAAA63048483';
const presented = {...offer,state:'presented',txid:'A'.repeat(25),br_code:sample};

// Independent CRC-16/CCITT-FALSE implementation for changed-but-valid fixtures.
function checksum(text) {
  let crc = 0xffff;
  for (const byte of Buffer.from(text,'ascii')) {
    let x = (crc >> 8) ^ byte;
    x ^= x >> 4;
    crc = ((crc << 8) ^ (x << 12) ^ (x << 5) ^ x) & 65535;
  }
  return crc.toString(16).toUpperCase().padStart(4,'0');
}
test('BR Code: QR local aprovado só na apresentação, titular e centavos vinculados à oferta, sem outra chave ou campo', () => {
  const {parseOffer} = contract;
  const valid = parseOffer(offer,2425,null);
  assert.equal(valid.remainingMs,120000);
  assert.equal(parseOffer(presented,2425,valid).br_code,sample);
  assert.equal(checksum('123456789'),'29B1');
  assert.equal(checksum(sample.slice(0,-4)),sample.slice(-4));
  for (const diff of [{state:'received'},{state:'offer'},{state:'reported'},{state:'review'},{state:'cancelled'},
    {amount_cents:2426},{amount_cents:'2425'},{offer_id:owner},{recipient_name:'OUTRO'},{bank_verified:true},
    {expires_at:'2026-12-21T14:03:00Z'},{br_code:null},{br_code:sample.slice(0,-1)+'0'},{txid:'B'.repeat(25)}]) {
    assert.equal(parseOffer({...presented,...diff},2425,valid),null);
  }
  for (const [from,to] of [['24.25','24.26'],['br.gov.bcb.pix','br.net.bcb.pix'],['-4000-','-0000-'],
    ['5802BR','5802US'],['5303986','5303840'],['PETROLINA','PETR0LINA'],['000201','000201010212'],
    ['5915MOTORISTA TESTE','5915MOTORISTA FALSO'],['2658','2659'],['6304','6304EXTRA']]) {
    const code = sample.slice(0,-4).replace(from,to);
    assert.equal(parseOffer({...presented,br_code:code+checksum(code)},2425,valid),null);
  }
  const qrCode = qr.qrcode(0,'M');
  qrCode.addData(sample,'Byte'); qrCode.make();
  assert.ok(qrCode.getModuleCount()>40 && qrCode.getModuleCount()<90);
});

test('consentimento, aviso e prorrogação só usam a oferta atual; após prazo não se cria outro código', () => {
  const {parseOffer,pixArgs} = contract;
  const ready = parseOffer(offer,2425,null), shown = parseOffer(presented,2425,ready);
  const extended = parseOffer({...presented,extended:true,expires_at:'2026-12-21T14:03:00Z'},2425,shown);
  assert.equal(extended.remainingMs,180000);
  const expected = action => ({_ride_id:rideId,_action:action,_offer_id:offerId,_amount_cents:2425});
  assert.deepEqual(pixArgs(rideId,'status',shown),{...expected('status'),_offer_id:null,_amount_cents:null});
  assert.deepEqual(pixArgs(rideId,'present',ready),expected('present'));
  assert.equal(pixArgs(rideId,'present',shown),null);
  assert.equal(pixArgs(rideId,'report',ready),null);
  assert.deepEqual(pixArgs(rideId,'report',shown),expected('report'));
  assert.deepEqual(pixArgs(rideId,'extend',ready),expected('extend'));
  assert.deepEqual(pixArgs(rideId,'extend',shown),expected('extend'));
  assert.equal(pixArgs(rideId,'extend',extended),null);
  for (const state of ['reported','received','review','expired','cancelled']) {
    const terminal = parseOffer({...offer,state,timed_out:state==='expired',server_now:'2026-12-21T14:10:00Z'},2425,shown);
    assert.equal(terminal.br_code,null);
    for (const action of ['present','extend','report']) assert.equal(pixArgs(rideId,action,terminal),null);
  }
});

function pixHarness() {
  let id = 0, now = 0, refreshes = 0;
  const queue = new Map(), replies = [], listeners = new Map(), signals = [];
  const target = {addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name)};
  const window = {...target,setTimeout(fn,delay){queue.set(++id,{fn,at:now+delay});return id;},clearTimeout:i=>queue.delete(i)};
  const document = {...target,hidden:false}, navigator = {onLine:true}, performance = {now:()=>now};
  const advance = async ms => {
    now+=ms;
    for (const [i,{fn,at}] of [...queue].sort((a,b)=>a[1].at-b[1].at)) {
      if (at<=now && queue.delete(i)) fn();
    }
    await next();
  };
  const state = {scope:'ride-session-driver',session};
  const supabase = {auth:{getSession:async()=>({data:{session:state.session}})},rpc(name,args){
    assert.equal(name,'apois_ride_pix_v1');
    return {abortSignal:signal=>new Promise(resolve=>{signals.push(signal);replies.push({args,resolve});})};
  }};
  const slots = [], effects = [];
  let index = 0;
  const react = {
    useState(value){const i=index++; slots[i]??={value}; return [slots[i].value,x=>{slots[i].value=x;}];},
    useRef(current){const i=index++; return slots[i]??={current};},
    useLayoutEffect(fn,deps){
      const i=index++,old=slots[i];
      if(old&&deps.every((x,j)=>Object.is(x,old.deps[j])))return;
      effects.push(()=>{old?.cleanup?.(); slots[i]={deps,cleanup:fn()};});
    }
  };
  const {usePassengerPix88} = evaluate('components/PassengerPix88.tsx',{
    react,'@/lib/passengerReadModel':{ratingSessionScope:s=>s?.scope},'@/integrations/supabase/client':{supabase},
    '@/lib/passenger-pix-contract88':contract,'@/lib/qrcode-generator-2.0.4.mjs':qr
  },{window,document,navigator,performance});
  const refresh = async()=>{refreshes++;};
  const render = () => {index=0;const view=usePassengerPix88(state.scope,'scope-1',rideId,2425,refresh);effects.splice(0).forEach(fn=>fn());return view;};
  const answer = async(data,error=null,req=replies.at(-1)) => {req.resolve({data,error});await next();return render();};
  const hide = async hidden => {document.hidden=hidden;listeners.get('visibilitychange')();await next();return render();};
  const dispose = () => {slots.forEach(s=>s.cleanup?.());assert.equal(listeners.size,0);assert.equal(queue.size,0);};
  return {advance,replies,signals,render,answer,hide,state,dispose,refreshes:()=>refreshes};
}

test('duplo toque, pausa para o banco, uma extensão de 60 s, informe e leitura do recebimento antes do PIN', async () => {
  const h = pixHarness(); h.render(); await next();
  assert.equal(h.replies[0].args._action,'status');
  const first = await h.answer(offer);
  first.run('present');first.run('present');await next();
  assert.equal(h.replies.length,2);
  const view = await h.answer(presented);
  assert.equal(view.view.offer.br_code,sample);
  view.run('extend');await next();
  const extended = {...presented,extended:true,expires_at:'2026-12-21T14:03:00Z'};
  (await h.answer(extended)).run('extend');await next();
  assert.equal(h.replies.length,3);
  assert.equal((await h.hide(true)).view.offer,null);
  await h.advance(40000);assert.equal(h.replies.length,3);
  await h.hide(false);assert.equal(h.replies.at(-1).args._action,'status');
  const back = await h.answer({...extended,server_now:'2026-12-21T14:00:40Z'});
  back.run('report');await next();
  const paid = {...offer,extended:true,expires_at:extended.expires_at,server_now:'2026-12-21T14:01:00Z'};
  const reported = await h.answer({...paid,state:'reported'});
  assert.equal(reported.view.offer.br_code,null);assert.equal(reported.received,false);
  await h.advance(3500);
  const confirmed = await h.answer({...paid,state:'received'});assert.equal(confirmed.received,true);
  assert.equal((await h.hide(true)).received,false);
  h.dispose();
});

test('cancelar, trocar motorista ou sessão aborta a consulta antiga e descarta a resposta atrasada', async () => {
  const h = pixHarness();h.render();await next();
  await h.answer(presented);
  await h.advance(6000);const pending = h.replies.at(-1);
  h.state.scope='other-driver';assert.equal(h.render().view,null);await next();
  assert.ok(h.signals[1].aborted);
  assert.equal((await h.answer(presented,null,pending)).view,null);
  h.state.session={...session,scope:'scope-2'};
  assert.equal((await h.answer(presented)).view.offer,null);
  h.state.scope=null;assert.equal(h.render().view,null);
  h.dispose();
});

test('um toque válido interrompe apenas a consulta automática, nunca duplica a prorrogação', async () => {
  const h = pixHarness();h.render();await next();
  await h.answer(presented);
  await h.advance(6000);const pending = h.replies.at(-1);
  const view = h.render();view.run('extend');view.run('extend');await next();
  assert.equal(h.replies.length,3);
  assert.deepEqual(h.replies.map(x=>x.args._action),['status','status','extend']);
  assert.equal(h.signals[1].aborted,true);
  await h.answer({...presented,extended:true,expires_at:'2026-12-21T14:03:00Z'});
  assert.equal((await h.answer(presented,null,pending)).view.offer.extended,true);
  h.dispose();
});

test('prazo expira durante uma leitura; oculta o código, pede estado ao servidor e atualiza a corrida', async () => {
  const h = pixHarness();h.render();await next();
  await h.answer({...presented,server_now:'2026-12-21T14:01:52Z'});
  await h.advance(6000); assert.equal(h.replies.length,2);
  await h.advance(2000); assert.equal(h.replies.length,3);
  assert.equal(h.render().view.offer,null); assert.ok(h.signals[1].aborted);
  const expired = await h.answer({...offer,state:'expired',timed_out:true,server_now:'2026-12-21T14:02:01Z'});
  assert.equal(expired.view.offer.br_code,null);
  expired.run('present');await next();assert.equal(h.replies.length,3);
  assert.equal(h.refreshes(),1);h.dispose();
});

test('perda de resposta ao avisar: oculta o código, consulta somente status, nunca reenvia a declaração', async () => {
  const h = pixHarness();h.render();await next();
  (await h.answer(presented)).run('report');await next();
  await h.advance(7500);assert.equal(h.render().view.offer,null);
  await h.advance(6000);assert.deepEqual(h.replies.map(x=>x.args._action),['status','report','status']);
  await h.answer({...offer,state:'reported'});h.dispose();
});

test('informado mantém prazo: review não expirou por si só; timed_out confirma a liberação sem novo Pix', async () => {
  const h = pixHarness();h.render();await next();
  await h.answer({...offer,state:'reported',server_now:'2026-12-21T14:01:58.000Z'});
  await h.advance(2000);
  assert.equal(h.render().view.offer,null);
  const review = await h.answer({...offer,state:'review'});
  assert.equal(h.refreshes(),0);assert.equal(review.received,false);
  review.run('status');await next();
  const timed = await h.answer({...offer,state:'review',timed_out:true,server_now:'2026-12-21T14:02:01Z'});
  assert.equal(h.refreshes(),1);assert.equal(timed.received,false);assert.equal(timed.view.offer.br_code,null);
  timed.run('report');timed.run('present');timed.run('extend');await next();
  assert.deepEqual(h.replies.map(x=>x.args._action),['status','status','status']);h.dispose();
});

// Browser and temporary directory are explicit to avoid touching a real profile.
if (process.env.APOIS_PIX_CHROME) test('React offline: confirmação explícita, QR local, cópia, extensão única e transição ao recebimento', async () => {
  const {APOIS_PIX_CHROME:chrome,APOIS_PIX_PLAYWRIGHT:pw,APOIS_PIX_TEMP:temp} = process.env;
  const scratch = mkdtempSync(join(temp,'pix88-'));
  const {chromium} = await import(pathToFileURL(pw).href);
  const code = `import {createRoot} from 'react-dom/client';
    import {PassengerPix88,usePassengerPix88} from '@/components/PassengerPix88';
    const root=createRoot(document.getElementById('root'));
    function Screen({scope}) {
      const pix=usePassengerPix88(scope,'test-session','trip',2425,async()=>{window.refreshes++;});
      return scope?<><PassengerPix88 pix={pix}/>{pix.received&&<p>PIN liberado</p>}</>:<p>Cancelada</p>;
    }
    window.show=scope=>root.render(<Screen scope={scope}/>);
    window.show('session-driver');`;
  const fixture = `export const ratingSessionScope=s=>s.scope;
    window.refreshes=0;window.actions=[];window.state='offer';window.extended=false;
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async code=>{window.copied=code}}});
    export const supabase={auth:{getSession:async()=>({data:{session:{scope:'test-session'}}})},
      rpc:(name,args)=>({abortSignal:async()=>{
        window.actions.push(args._action);
        if(args._action==='present')window.state='presented';
        if(args._action==='report')window.state='reported';
        if(args._action==='extend')window.extended=true;
        const item=window.state==='presented'?${JSON.stringify(presented)}:${JSON.stringify(offer)};
        return {data:{...item,state:window.state,extended:window.extended,
          expires_at:window.extended?'2026-12-21T14:03:00Z':item.expires_at}};
      }})};`;
  const {outputFiles} = await require('esbuild').build({
    stdin:{contents:code,resolveDir:root,loader:'tsx'},bundle:true,write:false,jsx:'automatic',platform:'browser',
    define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'fixture',setup(build){
      build.onResolve({filter:/^@\//},({path})=>{
        if (/PassengerPix88$/.test(path)) return {path:'components/PassengerPix88.tsx',namespace:'apois'};
        if (/passenger-pix-contract88$/.test(path)) return {path:'lib/passenger-pix-contract88.ts',namespace:'apois'};
        if (/qrcode-generator/.test(path)) return {path:'lib/qrcode-generator-2.0.4.mjs',namespace:'apois'};
        return {path:'fixture',namespace:'apois'};
      });
      build.onLoad({filter:/.*/,namespace:'apois'},({path})=>({contents:path==='fixture'?fixture:get(path),
        resolveDir:root, loader:path.endsWith('.tsx')?'tsx':path.endsWith('.ts')?'ts':'js'}));
    }}]
  });
  const tw = await require('tailwindcss').compile(get('styles.css').replace('@import "tailwindcss";',
    readFileSync(join(root,'node_modules/tailwindcss/index.css'),'utf8')));
  const css = tw.build([...get('components/PassengerPix88.tsx').matchAll(/(?:className=|const (?:primary|secondary) = )"([^"]+)"/g)].flatMap(m=>m[1].split(/\s+/)));
  const context = await chromium.launchPersistentContext(join(scratch,'profile'),{
    executablePath:chrome,headless:true,offline:true,serviceWorkers:'block',downloadsPath:join(scratch,'downloads'),
    artifactsDir:join(scratch,'artifacts'),env:{...process.env,TEMP:scratch,TMP:scratch,TMPDIR:scratch},
    args:['--disable-background-networking','--disable-component-update','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND']
  });
  try {
    const browser = await context.newPage(), errors = [];
    browser.on('pageerror',err=>errors.push(err.message));
    await browser.setContent('<!doctype html><meta charset="utf-8"><div id="root" style="max-height:52dvh;overflow:auto;padding:0 16px"></div>');
    await browser.evaluate(()=>Object.defineProperty(navigator,'onLine',{get:()=>true}));
    await browser.addStyleTag({content:css});
    await browser.addScriptTag({content:outputFiles[0].text});
    const button = name => browser.getByRole('button',{name});
    const qrSvg = browser.locator('svg[aria-label="QR Code Pix do motorista"]');
    await browser.setViewportSize({width:320,height:568});
    await button(/Estou pronto/).waitFor();
    assert.equal(await qrSvg.count(),0);assert.equal(await button(/Copiar código/).count(),0);
    await button(/Estou pronto/).click();
    await button(/Copiar código/).click();assert.equal(await browser.evaluate(()=>window.copied),sample);
    await button('Mostrar QR Code').click();await qrSvg.waitFor();
    for (const [width,height] of [[320,568],[390,844],[568,320]]) {
      await browser.setViewportSize({width,height});
      const box = await qrSvg.boundingBox();
      assert.ok(box.width>165 && box.x>=0 && box.x+box.width<=width);
      assert.ok(await browser.evaluate(()=>document.getElementById('root').scrollWidth<=innerWidth));
    }
    await browser.setViewportSize({width:320,height:568});
    const extend = button(/Problema no banco/);
    await extend.click();await extend.waitFor({state:'detached'});
    await button(/Já fiz/).click();await button(/Sim, avisar/).click();
    await browser.getByText(/Motorista avisado/).waitFor();
    assert.equal(await qrSvg.count(),0);assert.equal(await browser.getByText(/PIN liberado/).count(),0);
    await browser.evaluate(()=>{window.state='received';});
    await button('Atualizar situação').click();await browser.getByText(/PIN liberado/).waitFor();
    assert.deepEqual(await browser.evaluate(()=>window.actions.filter(a=>a!=='status')),['present','extend','report']);
    await browser.evaluate(()=>{window.state='presented';window.show('next-driver');});
    await button(/Mostrar QR/).click();await qrSvg.waitFor();
    await browser.evaluate(()=>window.show(null));await browser.getByText('Cancelada').waitFor();
    assert.equal(await qrSvg.count(),0);assert.equal(await button(/Copiar código/).count(),0);
    assert.deepEqual(errors,[]);
  } finally { await context.close(); }
});
