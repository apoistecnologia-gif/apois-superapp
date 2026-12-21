// Final production-private Passenger overlay. Cash keeps its existing quote,
// create and recovery contracts. No legacy or fallback transport for Pix.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync, lstatSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
function edit(...changes) {
  return source => changes.reduce((text, [anchor, replacement]) => {
    assert.equal(text.split(anchor).length, 2, 'BHO1188_PIX_DRIFT ' + anchor.slice(0, 60));
    return text.replace(anchor, () => replacement);
  }, source);
}

const catalog = edit(
  ['// BHO437 HML-only new ride catalog.', '// BHO1188 production-private catalog.'],
  ['const pix=Object.freeze({"id":"apois-pay-preview-only","code":"pix","name":"Pix — APOIS PAY","label":"Pix — APOIS PAY","description":"Em breve. Pagamento pelo aplicativo após o aceite do motorista.","icon":"qr-code","isActive":false,"enabled":false,"sortOrder":20,"requiresBalance":false});',
    `const pix=Object.freeze({id:"pix_direct_apois",code:"pix_direct_apois",name:"Pix direto ao motorista",icon:"qr-code",sortOrder:20,requiresBalance:false});`],
  ['directPaymentMethods(rows,error=false)', 'directPaymentMethods(rows,error=false,enabled=false)'],
  ['},{...pix}];', `},{...pix,isActive:enabled===true,enabled:enabled===true,
   description:enabled===true?"Pague pelo banco após o aceite. O motorista confere o Pix antes de sair.":"Pix temporariamente indisponível."}];`],
  ['return methods.some(m=>m.code==="cash"&&m.isActive===true&&m.enabled===true)?"cash":null',
    `const wanted=preferred==="pix_direct_apois"?preferred:"cash";
 return methods.some(m=>m.code===wanted&&m.isActive===true&&m.enabled===true)?wanted:null`],
  ['return method==="cash"}', 'return method==="cash"||method==="pix_direct_apois"}'],
);

const paymentService = edit([
  `    try { const {data,error}=await client.rpc("get_passenger_payment_methods"); return directPaymentMethods(data,!!error); }
    catch { return directPaymentMethods(null,true); }`,
  `    const pixEnabled = async () => {
      if (import.meta.env["VITE_APOIS_RIDE_QUOTE_HML"] !== "true") return false;
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 4500);
      try {
        const {data, error} = await supabase.rpc("apois_ride_pix_enabled_v1" as never).abortSignal(controller.signal);
        return !error && data === true;
      } catch { return false; }
      finally { window.clearTimeout(timer); }
    };
    // A failed capability read must not disable a valid cash catalog.
    const [cash, pix] = await Promise.allSettled([client.rpc("get_passenger_payment_methods"), pixEnabled()]);
    const rows = cash.status === "fulfilled" ? cash.value : null;
    return directPaymentMethods(rows?.data, !rows || !!rows.error, pix.status === "fulfilled" && pix.value);`,
]);

const paymentHook = edit(
  ['  isLoading: boolean;', '  isLoading: boolean;\n  refreshMethods: () => void;'],
  ['state.owner===account&&account?availablePaymentChoice', 'state.owner===account&&account&&state.selected?availablePaymentChoice'],
  ['  const isLoading=state.owner!==account||state.loading;',
   `  const isLoading=state.owner!==account||state.loading;
  const refresh=React.useRef<()=>void>(()=>{});
  const refreshMethods=React.useCallback(()=>refresh.current(),[]);`],
  ['    const load=async()=>{', '    const load=async(keepCurrent=false)=>{'],
  ['      setState({owner:account,methods:[],selected:null,loading:true});',
   `      setState(previous=>keepCurrent&&previous.owner===account?{...previous,loading:true}:{owner:account,methods:[],selected:null,loading:true});`],
  ['        setState({owner:account,methods:data,selected:availablePaymentChoice(data,preference),loading:false});',
   `        setState(previous=>({owner:account,methods:data,
          selected:availablePaymentChoice(data,keepCurrent&&previous.owner===account?previous.selected??preference:preference),loading:false}));`],
  ['    const resume=()=>{if(document.visibilityState==="visible")void load();};',
   `    const resume=()=>{if(document.visibilityState==="visible")void load();};
    refresh.current=()=>{if(!disposed&&account)void load(true);};`],
  ['        selectMethod: handleSelect,', '        selectMethod: handleSelect,\n        refreshMethods,'],
);

const selector = edit(
  ['  const { methods, selectedMethod, selectMethod } = usePaymentMethods();',
   `  const { methods, selectedMethod, selectMethod, refreshMethods, isLoading } = usePaymentMethods();
  // A driver may come online after the passenger has opened the app.
  React.useEffect(()=>{if(isOpen)refreshMethods();},[isOpen,refreshMethods]);`],
  ['          {methods.map((method) => {',
   `          {isLoading && <p role="status" className="pb-2 text-center text-sm text-[#4B5563]">Conferindo formas disponíveis…</p>}
          {methods.map((method) => {`],
  ['method.code !== "cash" /* BHO437_CASH_ONLY */', 'isLoading || (method.code !== "cash" && method.code !== "pix_direct_apois")'],
);

const pricing = edit(
  ['  const { selectedCategory, categories } = useRideCategories();',
   `  const { selectedCategory, categories } = useRideCategories();
  const {selectedMethod} = usePaymentMethods();`],
  ['    if (!route || !routeIsCurrent) return null;',
   `    if (!route || !routeIsCurrent || !selectedMethod) return null;`],
  ['      routeId: route.requestKey,',
   `      ...(selectedMethod === "pix_direct_apois" ? {payment_method: selectedMethod} : {}),
      routeId: route.requestKey,`],
  ['  }, [route, routeIsCurrent, orderedStops, categories, selectedCategory]);',
   '  }, [route, routeIsCurrent, orderedStops, categories, selectedCategory, selectedMethod]);'],
  ['import {localSessionScope as pricingSessionScope}',
   'import {usePaymentMethods} from "@/hooks/use-payment-methods";\nimport {localSessionScope as pricingSessionScope}'],
);

const pending = edit(
  // Existing cash keys keep their exact two-field encoding. Persist only a
  // discriminator for Pix. Never persist a quote, name, key, TXID or QR.
  ["Object.keys(p).sort().join(',')!=='cents,requestKey'", "Object.keys(p).sort().join(',')!==(p.pix===true?'cents,pix,requestKey':'cents,requestKey')"],
  ['r.cents!==p.cents)fail', 'r.cents!==p.cents||r.pix!==p.pix)fail'],
  ['observed.cents!==p.cents)', 'observed.cents!==p.cents||observed.pix!==p.pix)'],
  ['Math.abs(r.cents-p.cents)>Math.max(500,Math.round(p.cents*0.2))',
   '(p.pix?r.cents!==p.cents:Math.abs(r.cents-p.cents)>Math.max(500,Math.round(p.cents*0.2)))'],
  ["body.payment_method!=='dinheiro'", "body.payment_method!=='dinheiro'&&body.payment_method!=='pix_direct_apois'"],
  ["payload.payment_method='cash';", "if(payload.payment_method==='dinheiro')payload.payment_method='cash';"],
  ['cents:payload.expected_price_cents};', "cents:payload.expected_price_cents,...(payload.payment_method==='pix_direct_apois'?{pix:true}:{})};"],
);

const request = edit(
  ['        if(signedQuoteEnabled){',
   `        if(selectedMethod==="pix_direct_apois"&&!signedQuoteEnabled)throw Error("pix_quote_required");
        if(signedQuoteEnabled){`],
  ['          const receiptDecision=classifyReceipt(result,verifiedRide,receiptPassengerId,payload.request_key);',
   `          const receiptDecision=classifyReceipt(result,verifiedRide,receiptPassengerId,payload.request_key);
          if(receiptDecision==="current" && (selectedMethod==="pix_direct_apois" || verifiedRide.payment_method==="pix_direct_apois") &&
              (verifiedRide.payment_method!==selectedMethod || verifiedRide.estimated_price!==accepted.cents/100))throw Error("pix_ride_mismatch");`],
);

const review = edit(
  ['      pix: "PIX",', '      pix: "PIX",\n      pix_direct_apois: "Pix direto ao motorista",'],
  ['if(selectedMethod!=="cash"||bho438Preview', 'if((selectedMethod!=="cash"&&selectedMethod!=="pix_direct_apois")||bho438Preview'],
  ['            {/* BHO437_CASH_ONLY: direct Pix not offered for new rides. */}',
   `            {selectedMethod==="pix_direct_apois"&&<p className="mt-1 text-xs leading-5 text-[#4B5563]">Após o aceite, vocês têm 2 minutos para pagar e confirmar. Antes de avisar o motorista, você pode pedir mais 1 minuto. Sem confirmação, a corrida será cancelada.</p>}`],
  ['"Validando preço…":"Solicitar corrida"', '"Validando preço…":selectedMethod==="pix_direct_apois"?"Solicitar corrida com Pix":"Solicitar corrida"'],
);

const ride = edit(
  ['import { SecurityCodeCard }', 'import { PassengerPix88, usePassengerPix88 } from "@/components/PassengerPix88";\nimport { SecurityCodeCard }'],
  ['  const [answer1012,storePin1012]',
   `  const pixDirect88=ride?.payment_method==="pix_direct_apois";
  const pixCents88=Math.round((ride?.estimated_price??0)*100);
  const pixScope88=pixDirect88&&screenState==="active"&&scope1012&&claim1092?.key===sessionKey1012&&
    ride?.estimated_price===pixCents88/100 ? scope1012+":"+pixCents88 : null;
  const pix88=usePassengerPix88(pixScope88,sessionKey1012,rideId,pixCents88,refreshRide);
  const allowedPin88=!pixDirect88||(pixScope88&&pix88.received);
  const [answer1012,storePin1012]`],
  ['const passengerPin=scope1012 &&', 'const passengerPin=allowedPin88 && scope1012 &&'],
  ['    if(!scope1012)return;', '    if(!scope1012||!allowedPin88)return;'],
  ['  },[rideId,scope1012,retry1012]);', '  },[rideId,scope1012,retry1012,allowedPin88]);'],
  // Only a terminal server snapshot (including Realtime and resumed reads)
  // releases the screen. The local countdown never resets a ride by itself.
  ['  // APOIS_SEARCHING_PREMIUM_QA_V2:',
   `  if(pixDirect88 && screenState==="cancelled") {
    const review=ride.cancellation_reason==="apois_pix_timeout_review";
    const timedOut=review||ride.cancellation_reason==="apois_pix_timeout";
    const driverCancelled=ride.cancellation_reason==="apois_pix_driver_cancel";
    return <main data-apois-closed-pix88 className="flex h-full min-h-0 flex-col overflow-y-auto bg-[#F7F7F8] px-4 py-[max(28px,env(safe-area-inset-bottom))] text-[#111827]">
      <section className="m-auto w-full max-w-sm space-y-4 rounded-3xl border border-[#E2E4E8] bg-white p-5 text-center shadow-sm">
        <h1 className="text-xl font-black">{timedOut?"O prazo do Pix terminou":driverCancelled?"O motorista cancelou":"Corrida encerrada"}</h1>
        <p className="text-sm text-[#4B5563]">{timedOut?"A corrida foi cancelada automaticamente. ":""}{review?"Seu Pix está em análise. Não pague novamente. Confira seu extrato, guarde o comprovante e acione o suporte.":"Não use o código desta corrida. Se já transferiu, guarde o comprovante e reporte o problema."}</p>
        <button type="button" onClick={handleReturnHome} className="min-h-12 w-full rounded-xl bg-[#C9141B] font-bold text-white">Voltar ao início</button>
        <button type="button" onClick={()=>setShowCaseCenter(true)} className="min-h-11 w-full rounded-xl border border-[#CBD5E1] font-bold text-[#374151]">Reportar problema</button>
      </section>
      {showCaseCenter&&<div className="fixed inset-0 z-[999] overflow-y-auto bg-[#F7F7F8]"><ApoisCaseCenter initialRideId={ride.id} onClose={()=>setShowCaseCenter(false)}/></div>}
    </main>;
  }

  // APOIS_SEARCHING_PREMIUM_QA_V2:`],
  ['          {status !== "procurar_motorista" ? <RideStatusHeader',
   `          {pixDirect88 && scope1012 && !pix88.received ? (
            <p role="status" className="rounded-xl bg-white p-3 text-center text-sm font-bold text-[#111827]">Aguardando confirmação do Pix</p>
          ) : status !== "procurar_motorista" ? <RideStatusHeader`],
  ['      <motion.div\n        initial={{ y: 100, opacity: 0 }}',
   `      <motion.div key={pixDirect88?pixScope88??"pix-closed":"normal"}
        initial={{ y: 100, opacity: 0 }}`],
  ['            {(status === "motorista_a_caminho" || status === "motorista_chegou") && (',
   `            {pixScope88 && <PassengerPix88 key={pixScope88} pix={pix88}/>}
            {allowedPin88 && (status === "motorista_a_caminho" || status === "motorista_chegou") && (`],
  ['                    {ride.payment_method}', '                    {apoisPayments[ride.payment_method] || ride.payment_method}'],
  ['  cash: "Dinheiro", money: "Dinheiro", pix: "Pix",', '  cash: "Dinheiro", money: "Dinheiro", pix: "Pix", pix_direct_apois: "Pix direto ao motorista",'],
);

const transforms = {
  'types/payments.ts': edit(['export type PaymentMethodCode = ', 'export type PaymentMethodCode = "pix_direct_apois" | ']),
  'services/payments/pix-direct-methods.mjs': catalog,
  'services/payments/pix-direct-methods.d.mts': edit(['rows:unknown,error?:boolean)', 'rows:unknown,error?:boolean,enabled?:boolean)']),
  'services/payments/payment-config.ts': edit(['  pix: QrCode,', '  pix: QrCode,\n  pix_direct_apois: QrCode,']),
  'services/payments/payment-service.ts': paymentService,
  'components/payments/PaymentMethodSelector.tsx': selector,
  'hooks/use-payment-methods.tsx': paymentHook,
  'hooks/use-checkout-preparation.tsx': edit(['if (selectedMethod !== "cash") blockingReasons.push("payment_method_hml_unavailable"); // BHO437_CASH_ONLY',
    'if (selectedMethod !== "cash" && selectedMethod !== "pix_direct_apois") blockingReasons.push("payment_method_unavailable");']),
  'routes/_authenticated.tsx': edit(
    ['<PricingProvider>\n                      <PaymentMethodsProvider>', '<PaymentMethodsProvider>\n                      <PricingProvider>'],
    ['</PaymentMethodsProvider>\n                    </PricingProvider>', '</PricingProvider>\n                    </PaymentMethodsProvider>']),
  'types/pricing.ts': edit(['export interface PricingRequest {', 'export interface PricingRequest {\n  payment_method?: "pix_direct_apois";']),
  'hooks/use-pricing.tsx': pricing,
  'services/pricing/pricing-service.ts': edit(
    ['    const cacheKey = JSON.stringify(request);', `    const pix = request.payment_method === "pix_direct_apois";
    if (pix && !signed) throw Error("pix_quote_required");
    const cacheKey = JSON.stringify(request);`],
    ['supabase.functions.invoke("passenger-pricing-estimate",{body:body as',
      'supabase.functions.invoke(pix?"passenger-pricing-estimate-pix":"passenger-pricing-estimate",{body:body as']),
  'lib/passenger-review-scope-bho464.mjs': edit(['method!=="cash"', '(method!=="cash"&&method!=="pix_direct_apois")']),
  'lib/passenger-pending-ride-bho456.mjs': pending,
  'lib/passenger-quote-transport-bho458.mjs': edit(
    ['Math.abs(d.fare_amount_cents-body.expected_price_cents)>Math.max(500,Math.round(body.expected_price_cents*0.2))',
      `(body.payment_method==='pix_direct_apois' ? (d.payment_method!=='pix_direct_apois'||d.fare_amount_cents!==body.expected_price_cents) : Math.abs(d.fare_amount_cents-body.expected_price_cents)>Math.max(500,Math.round(body.expected_price_cents*0.2)))`]),
  'lib/passenger-quote-browser-bho459.ts': edit(
    ['   // Official existing request-ride endpoint; no fallback to unsigned creation.',
      `   const request=body as Record<string,unknown>;
   const pix=request["action"]==="create"&&request["payment_method"]==="pix_direct_apois";`],
    ['supabase.functions.invoke("request-ride",{body:', 'supabase.functions.invoke(pix?"request-ride-pix":"request-ride",{body:']),
  'hooks/rides/use-ride-request.tsx': request,
  'hooks/rides/use-active-ride.tsx': edit(
    ['  const searchingRideId = ride?.status', '  const redispatchPix88 = ride?.payment_method === "pix_direct_apois";\n  const searchingRideId = ride?.status'],
    ['await supabase.functions.invoke("request-ride", {\n          body: { action: "redispatch", ride_id: searchingRideId },',
     `await supabase.functions.invoke(redispatchPix88?"request-ride-pix":"request-ride", {
          body: { action: "redispatch", ride_id: searchingRideId, ...(redispatchPix88?{payment_method:"pix_direct_apois"}:{}) },`],
    ['  }, [searchingRideId, userId]);', '  }, [searchingRideId, userId, redispatchPix88]);']),
  'routes/_authenticated.revisar-solicitacao.tsx': review,
  'routes/_authenticated.corrida.$rideId.tsx': ride,
  'components/rides/active/ApoisTripInProgressPremium.tsx': edit(['money:"Dinheiro",pix:"Pix",', 'money:"Dinheiro",pix:"Pix",pix_direct_apois:"Pix direto ao motorista",']),
  'routes/_authenticated.corridas.tsx': edit(
    ['  cancelada_motorista:"Cancelada pelo motorista",', '  cancelada_motorista:"Cancelada pelo motorista",\n  expired:"Encerrada",'],
    // The pinned generated enum predates 'expired'. Fixed filter, no user input.
    ['query=query.in("status",["cancelada_passageiro","cancelada_motorista"]);', 'query=query.filter("status","in","(cancelada_passageiro,cancelada_motorista,expired)");'],
    ['const isCancelled=ride.status==="cancelada_passageiro"||ride.status==="cancelada_motorista";', 'const isCancelled=ride.status==="cancelada_passageiro"||ride.status==="cancelada_motorista"||String(ride.status)==="expired";'],
    ['ride.status!=="cancelada_motorista")return;', 'ride.status!=="cancelada_motorista"&&String(ride.status)!=="expired")return;'],
    ['pix_direct:"Pix direto ao motorista",', 'pix_direct:"Pix direto ao motorista",pix_direct_apois:"Pix direto ao motorista",'],
    [' if(method==="pix_direct"){', ` if(method==="pix_direct_apois")return "Pix direto ao motorista. Para conferir o pagamento, consulte seu extrato bancário.";
 if(method==="pix_direct"){`],
    ['{ride.cancellation_reason}</p>', '{ride.cancellation_reason==="apois_pix_timeout_review"?"Prazo encerrado • Pix em análise. Não pague novamente. Consulte seu extrato e o suporte.":ride.cancellation_reason==="apois_pix_timeout"?"Prazo do Pix encerrado":ride.cancellation_reason==="apois_pix_driver_cancel"?"Cancelamento pelo motorista":ride.cancellation_reason}</p>']),
};

const sources = [
  ['PassengerPix88.tsx', 'src/components/PassengerPix88.tsx'],
  ['passenger-pix-contract88.ts', 'src/lib/passenger-pix-contract88.ts'],
  ['vendor/qrcode-generator-2.0.4.mjs', 'src/lib/qrcode-generator-2.0.4.mjs', 'ea91d7118a5395289170da848b7c6758b996163bfbccf312591ab65a4911b7c0'],
  ['vendor/qrcode-generator-2.0.4.d.mts', 'src/lib/qrcode-generator-2.0.4.d.mts', 'c94cf9e86ea37ee8967743591e62a1b5c7ef6a4fface6787823c3536fa80d7ba'],
  ['vendor/qrcode-generator-2.0.4.LICENSE.txt', 'public/qrcode-generator-2.0.4.LICENSE.txt', '893e08ac2cddfb56fdf496d1e22d1658a40c62cb190c82834304d61d238502b1'],
];
function read(path) {
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && stat.nlink === 1 && stat.size < 4*1024*1024 && realpathSync(path) === path);
  return readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
}

export function pixChanges(dir, prior = new Map()) {
  const root = resolve(dir);
  assert.equal(realpathSync(root), root);
  assert.equal(basename(root), 'corridas');
  assert.equal(basename(dirname(root)), '.work');
  const edits = Object.entries(transforms).map(([file, change]) => {
    const path = join(root, 'src', file);
    const before = prior.get(file) ?? read(path);
    const after = change(before);
    assert.notEqual(before, after, file);
    return {path, file, after, create:false};
  });
  for (const [source, target, pin] of sources) {
    const path = join(root, target);
    assert.equal(realpathSync(dirname(path)), dirname(path));
    assert.ok(!existsSync(path), 'BHO1188_PIX_TARGET_EXISTS');
    const after = read(join(here, source));
    if (pin) assert.equal(createHash('sha256').update(after).digest('hex'), pin);
    edits.push({path, file:target.replace(/^src\//,''), after, create:true});
  }
  return edits;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 3);
  const changes = pixChanges(process.argv[2]);
  for (const {path, after, create} of changes) writeFileSync(path, after, {flag:create?'wx':'w'});
  console.log('BHO1188_PASSENGER_PIX_BOUND', changes.length);
}
