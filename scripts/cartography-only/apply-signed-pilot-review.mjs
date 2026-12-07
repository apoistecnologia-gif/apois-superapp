// Patch only the original generated Passenger source. Default off.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,copyFileSync,realpathSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
assert.ok(root.replaceAll('\\','/').endsWith('/.work/corridas'));
const file=p=>resolve(root,'src',p),read=p=>readFileSync(file(p),'utf8');
const one=(s,a,b)=>{assert.equal(s.split(a).length,2,'pilot anchor '+a);return s.replace(a,()=>b)};
const hook='hooks/rides/use-ride-request.tsx',review='routes/_authenticated.revisar-solicitacao.tsx';
let h=read(hook),v=read(review);
assert.ok(h.includes('APOIS_REPORT09_SUBMIT_GUARD_V1')&&h.includes('APOIS_STOPS_REQUEST_V2')&&v.includes('APOIS_REPORT09_REVIEW_GUARD_V1'));
h='import {createPilotRideClient,eligible,PilotError,type PilotPrepared,type PilotQuote} from "@/lib/pilot-ride-client";\nimport {decideLegacyFare,readLegacyCounterquote,readLegacyScopeDenial,scopeDenialMessage,type LegacyFareQuote} from "@/lib/legacy-fare-guard.mjs";\n'+h;
h=one(h,'  requestKey: string | null;','  requestKey: string | null;\n  navigationQuote?: PilotQuote | null;\n  legacyQuote?: LegacyFareQuote | null;');
h=one(h,'confirmRide: (comfort?: RideComfortPreferences) =>','confirmRide: (comfort?: RideComfortPreferences, confirmedCents?: number | null) =>');
h=one(h,'async (comfort?: RideComfortPreferences): Promise<RideRequestResponse | null>','async (comfort?: RideComfortPreferences, confirmedCents?: number | null): Promise<RideRequestResponse | null>');
h=one(h,'  const activeSubmissionRef =','  const pilotRef = useRef<{prepared:PilotPrepared;attempted:boolean}|null>(null);\n  const legacyQuoteRef = useRef<LegacyFareQuote|null>(null);\n  useLayoutEffect(()=>{legacyQuoteRef.current=request.legacyQuote??null;},[request.legacyQuote]);\n  const activeSubmissionRef =');
h=one(h,'        requestKey: uuidv4(),','        requestKey: uuidv4(),\n        navigationQuote: null,\n        legacyQuote: null,');
h=one(h,'    if (hasChanged || !request.requestKey) {','    if (hasChanged || !request.requestKey) {\n      pilotRef.current=null;\n      legacyQuoteRef.current=null;');
h=one(h,'        const { data, error } = await invokeRequestRideWithTimeout(payload);',`        // APOIS_PILOT_SIGNED_RECEIPT: only opted-in regional cash car pilot.
        // The original branch remains intact for all other rides.
        let data: unknown;
        let error: unknown;
        if(eligible(import.meta.env["VITE_APOIS_NAVIGATION_PILOT"]==="1",{...payload})){
          const client=createPilotRideClient({key:import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"]??"",session:async()=>{
            const result=await supabase.auth.getSession();return result.error?null:result.data.session;
          }});
          const current=()=>{const live=liveConfirmRef.current;return live.checkout.readiness&&live.route===route&&live.category===selectedCategory.key&&live.method===selectedMethod&&requestDataRef.current.category===selectedCategory.key&&requestDataRef.current.paymentMethod===selectedMethod&&sameCoordinates(route.origin,requestDataRef.current.origin)&&sameCoordinates(route.destination,requestDataRef.current.destination)&&live.stops===stopsSignatureRef.current;};
          const old=pilotRef.current;
          if(old&&old.prepared.signature!==JSON.stringify(payload)&&old.attempted)throw new PilotError("pilot_review_changed");
          if(!old||old.prepared.signature!==JSON.stringify(payload)||(!old.attempted&&old.prepared.expiresAt<=Date.now())){
            const prepared=await client.prepare({...payload},current);
            pilotRef.current={prepared,attempted:false};
            setRequest(previous=>({...previous,isSubmitting:false,error:null,navigationQuote:prepared.quote}));
            return null; // Explicit second press required, no creation here.
          }
          if(confirmedCents!==old.prepared.quote.cents)throw new PilotError("pilot_review_changed");
          old.attempted=true;
          try{data=await client.submit({...payload},old.prepared,current);}
          catch(e){
            if(e instanceof PilotError&&["price_changed","navigation_receipt_invalid","pilot_review_changed"].includes(e.code)){
              pilotRef.current=null;setRequest(previous=>({...previous,navigationQuote:null}));
            }
            throw e;
          }
        }else{
          // The official v33 Edge recomputes the fare and rejects mismatches BEFORE insertion.
          const signature=JSON.stringify(payload);
          const quote=legacyQuoteRef.current;
          const decision=decideLegacyFare({confirmedCents,previewTotal:liveConfirmRef.current.checkout.finalTotal,quote,requestKey:payload.request_key,signature});
          if(!decision.ok){
            legacyQuoteRef.current=null;
            setRequest(previous=>({...previous,isSubmitting:false,legacyQuote:null,error:"Os dados ou valores mudaram. Confira o preço antes de confirmar novamente."}));
            return null;
          }
          ({data,error}=await invokeRequestRideWithTimeout({...payload,expected_price_cents:decision.cents}));
          if(await readLegacyScopeDenial(error)){
            legacyQuoteRef.current=null;
            setRequest(previous=>previous.requestKey!==payload.request_key?previous:({...previous,isSubmitting:false,legacyQuote:null,error:scopeDenialMessage("ride_scope_denied")}));
            return null; // Server denial is authoritative; never reroute to another ride flow.
          }
          const counter=await readLegacyCounterquote(data,error);
          if(counter!==null){
            setRequest(previous=>previous.requestKey!==payload.request_key?previous:({...previous,isSubmitting:false,error:null,legacyQuote:{requestKey:payload.request_key,signature,cents:counter}}));
            return null; // No automatic resubmission: the passenger must see and accept this amount.
          }
        }`);
h=one(h,'    activeSubmissionRef.current = null;\n    setRequest({','    activeSubmissionRef.current = null;\n    pilotRef.current=null;\n    legacyQuoteRef.current=null;\n    setRequest({');
h=one(h,'const message = error instanceof Error && error.message === "request_timeout"','const message = error instanceof PilotError ? (scopeDenialMessage(error.code)??(error.code==="price_changed"?"O preço mudou. Confira a nova cotação antes de confirmar.":error.code==="pilot_review_changed"?"Os dados mudaram. Revise a solicitação.":"Não foi possível confirmar a cotação ou corrida. Confira a conexão e tente novamente sem alterar os pontos.")) : error instanceof Error && error.message === "request_timeout"');
v='import {pilotScope} from "@/lib/pilot-ride-client";\nimport {reviewedCents} from "@/lib/legacy-fare-guard.mjs";\n'+v;
v=one(v,'  const { error, isSubmitting } = request;','  const { error, isSubmitting } = request;\n  const pilotQuote=request.navigationQuote?.requestKey===request.requestKey?request.navigationQuote:null;\n  const legacyQuote=request.legacyQuote?.requestKey===request.requestKey?request.legacyQuote:null;');
v=one(v,'  const { address: pickupAddress } = usePickupAddress();','  const {address:pickupAddress,isLoading:pickupAddressLoading,status:pickupAddressStatus}=usePickupAddress();');
v=one(v,'{pickupAddress || "Carregando..."}','{pickupAddress || (pickupAddressLoading&&pickupAddressStatus!=="error" ? "Identificando endereço…" : "Ponto de embarque no mapa — endereço não identificado")}');
// Preserve readable multi-line pickup, stops and destination rather than clipping.
const addressRows=v.indexOf('{pickupAddress || (pickupAddressLoading');assert.ok(addressRows>0);
const addressStart=v.lastIndexOf('className="',addressRows);assert.ok(addressStart>0&&addressRows-addressStart<350);
const addressEnd=v.indexOf('className="',v.indexOf('{destination?.formattedAddress || destination?.label}',addressRows));
assert.ok(addressEnd>addressRows,'review address section drift');
const addressBlock=v.slice(addressStart,addressEnd);
v=v.slice(0,addressStart)+addressBlock.replaceAll(/\b(?:line-clamp-1|truncate)\b/g,'whitespace-normal break-words')+v.slice(addressEnd);
v=one(v,'  const { orderedStops } = useRideStops();','  const { orderedStops } = useRideStops();\n  const inPilot=pilotScope(import.meta.env["VITE_APOIS_NAVIGATION_PILOT"]==="1",selectedCategory?.code,selectedMethod,orderedStops.length,route?.origin,route?.destination);');
// The final official visual transforms wrap the original currency expression.
const priceAt=v.indexOf('checkout.finalTotal');assert.ok(priceAt>v.indexOf('return ('));
v=one(v,'checkout.finalTotal','(pilotQuote?pilotQuote.cents/100:legacyQuote?legacyQuote.cents/100:checkout.finalTotal)');
v=one(v,'      const response = await confirmRide(comfort);','      const response = await confirmRide(comfort, pilotQuote?.cents ?? legacyQuote?.cents ?? reviewedCents(checkout.finalTotal));');
v=one(v,'[confirmRide, comfort, checkout.readiness, isSubmitting, navigate, recoverActiveRide, walletState]','[confirmRide, comfort, checkout.readiness, checkout.finalTotal, pilotQuote, legacyQuote, isSubmitting, navigate, recoverActiveRide, walletState]');
v=one(v,'<span>Solicitar corrida</span>','<span>{pilotQuote?"Confirmar corrida por "+formatCurrency(pilotQuote.cents/100):legacyQuote?"Confirmar corrida por "+formatCurrency(legacyQuote.cents/100):inPilot?"Confirmar pontos e consultar preço":"Solicitar corrida"}</span>');
// Keep the fare notice next to the actual confirmation button, not below the scroll fold.
// In legacy mode the first call can create a ride; never describe it as a read-only quote.
v=one(v,'<span>Solicitando corrida...</span>','<span>{inPilot&&!pilotQuote?"Consultando preço...":"Validando preço e solicitação..."}</span>');
const confirmAnchor='onClick={() => void handleConfirm()}';
assert.equal(v.split(confirmAnchor).length,2,'review confirm handler drift');
const confirmAt=v.indexOf(confirmAnchor),buttonAt=v.lastIndexOf('<Button',confirmAt);
assert.ok(buttonAt>=0&&confirmAt>buttonAt,'review footer button drift');
const fareStatus=[
 '        {(legacyQuote||pilotQuote)&&(',
 '          <section data-apois-review-fare-notice="true" role="status" aria-live="polite" className="mb-2 rounded-xl border border-[#D7DBE0] bg-white px-3 py-2 text-[#171B23]">',
 '            <p className="text-sm font-bold">{legacyQuote?"Preço atualizado pelo servidor":"Preço confirmado pelo servidor"}: {formatCurrency((pilotQuote?.cents??legacyQuote?.cents??0)/100)}</p>',
 '            {pilotQuote&&<p className="text-xs text-[#586272]">{pilotQuote.distanceKm.toFixed(2)} km · {pilotQuote.durationMin} min</p>}',
 '            <p className="text-xs text-[#586272]">Confira o valor. Ao confirmar, você solicita a corrida. Se o preço mudar novamente, será necessário revisar.</p>',
 '          </section>',
 '        )}',
 '        '
].join('\n');
v=v.slice(0,buttonAt)+fareStatus+v.slice(buttonAt);
assert.ok(v.indexOf('data-apois-review-fare-notice="true"')<v.indexOf(confirmAnchor)&&v.includes('aria-live="polite"'));
assert.ok(h.includes('expected_price_cents:decision.cents')&&h.includes('confirmedCents!==old.prepared.quote.cents')&&h.includes('return null; // No automatic resubmission'));


// BHO7: prevent a previous route/options quote from being displayed or confirmed during debounce.
const pricingHook='hooks/use-pricing.tsx';
let pricing=read(pricingHook);
pricing=one(pricing,"import { pricingService } from \"@/services/pricing/pricing-service\";","import { pricingService } from \"@/services/pricing/pricing-service\";\nimport { quoteStatusForSignature } from \"@/lib/legacy-fare-guard.mjs\";");
pricing=one(pricing,"  const lastRequestRef = useRef(\"\");","  const [settledSignature, setSettledSignature] = useState<string | null>(null);\n  const lastRequestRef = useRef(\"\");");
pricing=one(pricing,"  const calculatePricing = useCallback(async () => {\n    if (!route || categories.length === 0) {\n      requestSequenceRef.current += 1;\n      setEstimates([]);\n      setStatus(\"idle\");\n      setError(null);\n      return;\n    }\n\n    const request: PricingRequest = {","  // Bind visible pricing to the current route and options before the debounce starts.\n  const request = useMemo<PricingRequest | null>(() => {\n    if (!route || categories.length === 0) return null;\n    return {");
pricing=one(pricing,"      serviceDetails,\n    };\n\n    const requestSignature = JSON.stringify(request);\n    if (requestSignature === lastRequestRef.current) return;","      serviceDetails,\n    };\n  }, [categories, orderedStops, route, serviceDetails]);\n  const requestSignature = request ? JSON.stringify(request) : \"\";\n  const calculatePricing = useCallback(async () => {\n    if (!request) {\n      requestSequenceRef.current += 1;\n      lastRequestRef.current = \"\";\n      setSettledSignature(null);\n      setEstimates([]);\n      setStatus(\"idle\");\n      setError(null);\n      return;\n    }\n    if (requestSignature === lastRequestRef.current) return;");
pricing=one(pricing,"      setEstimates(response.estimates);\n      setStatus(\"success\");","      setEstimates(response.estimates);\n      setSettledSignature(requestSignature);\n      setStatus(\"success\");");
pricing=one(pricing,"      setError(\"Não foi possível calcular os valores agora.\");\n      setStatus(\"error\");","      setError(\"Não foi possível calcular os valores agora.\");\n      setSettledSignature(requestSignature);\n      setStatus(\"error\");");
pricing=one(pricing,"  }, [categories, orderedStops, route, serviceDetails]);\n\n  useEffect(() => {\n    if (debounceTimerRef.current","  }, [request, requestSignature]);\n\n  useEffect(() => {\n    if (debounceTimerRef.current");
pricing=one(pricing,"  const selectedEstimate = useMemo(\n    () => estimates.find((estimate) => estimate.categoryId === selectedCategory?.id) ?? null,\n    [estimates, selectedCategory?.id],\n  );","  const visibleStatus = quoteStatusForSignature(requestSignature, settledSignature, status);\n  const visibleEstimates = useMemo(() => visibleStatus === \"success\" ? estimates : [], [visibleStatus, estimates]);\n  const selectedEstimate = useMemo(\n    () => visibleEstimates.find((estimate) => estimate.categoryId === selectedCategory?.id) ?? null,\n    [visibleEstimates, selectedCategory?.id],\n  );");
pricing=one(pricing,"        estimates,\n        selectedEstimate,\n        estimate: selectedEstimate,\n        status,\n        error,","        estimates: visibleEstimates,\n        selectedEstimate,\n        estimate: selectedEstimate,\n        status: visibleStatus,\n        error: visibleStatus === \"error\" ? error : null,");
writeFileSync(file(pricingHook),pricing);

const dest=file('lib/pilot-ride-client.ts');assert.ok(!existsSync(dest));
copyFileSync(resolve(here,'pilot-ride-client.ts'),dest);
for(const name of ['legacy-fare-guard.mjs','legacy-fare-guard.d.mts']){
 const output=file('lib/'+name);assert.ok(!existsSync(output));copyFileSync(resolve(here,name),output);
}
writeFileSync(file(hook),h);writeFileSync(file(review),v);
console.log('SIGNED_PILOT_RECEIPT_INTEGRATED_IN_OFFICIAL_PASSENGER_REVIEW_DEFAULT_OFF');
