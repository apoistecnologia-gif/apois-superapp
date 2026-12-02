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
h='import {createPilotRideClient,eligible,PilotError,type PilotPrepared,type PilotQuote} from "@/lib/pilot-ride-client";\n'+h;
h=one(h,'  requestKey: string | null;','  requestKey: string | null;\n  navigationQuote?: PilotQuote | null;');
h=one(h,'  const activeSubmissionRef =','  const pilotRef = useRef<{prepared:PilotPrepared;attempted:boolean}|null>(null);\n  const activeSubmissionRef =');
h=one(h,'        requestKey: uuidv4(),','        requestKey: uuidv4(),\n        navigationQuote: null,');
h=one(h,'    if (hasChanged || !request.requestKey) {','    if (hasChanged || !request.requestKey) {\n      pilotRef.current=null;');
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
          old.attempted=true;
          try{data=await client.submit({...payload},old.prepared,current);}
          catch(e){
            if(e instanceof PilotError&&["price_changed","navigation_receipt_invalid","pilot_review_changed"].includes(e.code)){
              pilotRef.current=null;setRequest(previous=>({...previous,navigationQuote:null}));
            }
            throw e;
          }
        }else{
          ({data,error}=await invokeRequestRideWithTimeout(payload));
        }`);
h=one(h,'    activeSubmissionRef.current = null;\n    setRequest({','    activeSubmissionRef.current = null;\n    pilotRef.current=null;\n    setRequest({');
h=one(h,'const message = error instanceof Error && error.message === "request_timeout"','const message = error instanceof PilotError ? (error.code==="price_changed"?"O preço mudou. Confira a nova cotação antes de confirmar.":error.code==="pilot_review_changed"?"Os dados mudaram. Revise a solicitação.":"Não foi possível confirmar a cotação ou corrida. Confira a conexão e tente novamente sem alterar os pontos.") : error instanceof Error && error.message === "request_timeout"');
v='import {pilotScope} from "@/lib/pilot-ride-client";\n'+v;
v=one(v,'  const { error, isSubmitting } = request;','  const { error, isSubmitting } = request;\n  const pilotQuote=request.navigationQuote?.requestKey===request.requestKey?request.navigationQuote:null;');
v=one(v,'  const { orderedStops } = useRideStops();','  const { orderedStops } = useRideStops();\n  const inPilot=pilotScope(import.meta.env["VITE_APOIS_NAVIGATION_PILOT"]==="1",selectedCategory?.code,selectedMethod,orderedStops.length,route?.origin,route?.destination);');
// The final official visual transforms wrap the original currency expression.
const priceAt=v.indexOf('checkout.finalTotal');assert.ok(priceAt>v.indexOf('return ('));
v=one(v,'checkout.finalTotal','(pilotQuote?pilotQuote.cents/100:checkout.finalTotal)');
v=one(v,'<span>Solicitar corrida</span>','<span>{pilotQuote?"Confirmar corrida por "+formatCurrency(pilotQuote.cents/100):inPilot?"Confirmar pontos e consultar preço":"Solicitar corrida"}</span>');
v=one(v,'        {error && (',`        {pilotQuote && (
          <section role="status" className="rounded-2xl border border-[#E2E4E8] bg-white p-4 text-[#111827] shadow-sm">
            <h2 className="font-bold">Preço confirmado pelo servidor</h2>
            <p className="text-sm">{formatCurrency(pilotQuote.cents/100)} · {pilotQuote.distanceKm.toFixed(2)} km · {pilotQuote.durationMin} min</p>
            <p className="text-xs text-[#4B5563]">Confira origem e destino acima. Confirme novamente para solicitar. Se a cotação expirar, será necessário revisar o novo valor.</p>
          </section>
        )}
        {error && (`);
const dest=file('lib/pilot-ride-client.ts');assert.ok(!existsSync(dest));
copyFileSync(resolve(here,'pilot-ride-client.ts'),dest);
writeFileSync(file(hook),h);writeFileSync(file(review),v);
console.log('SIGNED_PILOT_RECEIPT_INTEGRATED_IN_OFFICIAL_PASSENGER_REVIEW_DEFAULT_OFF');
