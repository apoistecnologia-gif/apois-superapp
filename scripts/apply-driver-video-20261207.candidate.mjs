// Candidate: apply only to fully composed disposable Motorista, after existing overlays.
// Does not alter Supabase, Entregas, route authority, finish, PIN or rating callbacks.
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {patchOfferMap,usableOfferAddress,offerPickupSeparation,offerPickupPresentation} from './driver-offer-map.candidate.mjs';
const RATING_BODY="  return (\n    <div data-apois-premium-screen=\"driver-rating\" data-apois-driver-rating-readable-v7 data-apois-driver-rating-compact-v1=\"true\" aria-label=\"Avaliação após corrida concluída\">\n      <section role=\"region\" aria-label=\"Avaliar passageiro\">\n        <div className=\"flex items-center gap-2\">\n          <CheckCircle2 aria-hidden=\"true\" className=\"h-5 w-5 shrink-0 text-[#B91C1C]\" />\n          <div className=\"min-w-0 flex-1\">\n            <h2 className=\"text-sm font-bold text-[#111827]\">Corrida concluída</h2>\n            <p className=\"break-words text-xs text-[#475569]\">{submitted ? \"Avaliação enviada\" : \"Como foi o passageiro?\"}</p>\n          </div>\n          <span className=\"shrink-0 text-sm font-bold tabular-nums text-[#111827]\" aria-label={ride.payment_method === \"pix_direct\" ? \"Valor da corrida\" : \"Ganhos da corrida\"}>{formatBRL(total)}</span>\n        </div>\n        {!submitted && (\n          <div data-apois-cv03-rating-stars=\"APOIS_CV03_DRIVER_RATING_V1\" role=\"group\" aria-label=\"Nota do passageiro\" className=\"mt-1 flex flex-wrap items-center justify-center gap-1\">\n            {[1,2,3,4,5].map(n=>(\n              <button key={n} type=\"button\" disabled={submitting} onClick={() => setStars(n)}\n                aria-label={n === 1 ? \"1 estrela\" : n + \" estrelas\"} aria-pressed={stars === n}\n                className=\"inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B91C1C] disabled:opacity-60\">\n                <Star aria-hidden=\"true\" className={n<=stars?\"h-7 w-7 fill-amber-400 text-amber-700\":\"h-7 w-7 text-[#64748B]\"} strokeWidth={1.5}/>\n              </button>\n            ))}\n          </div>\n        )}\n        <details className=\"mt-1 border-t border-[#E5E7EB]\">\n          <summary className=\"cursor-pointer py-2 text-xs font-semibold text-[#475569]\">Detalhes e comentário</summary>\n          <div className=\"space-y-2 pb-2\">\n            <div className=\"flex items-center gap-2\"><Avatar src={passenger?.avatar_url ?? (ride as { passenger_photo_url?: string | null }).passenger_photo_url ?? null} name={passenger?.name ?? \"Passageiro\"} size={32}/><span className=\"min-w-0 break-words text-sm font-semibold\">{passenger?.name ?? \"Passageiro\"}</span><CatIcon className=\"h-4 w-4 shrink-0\"/><span className=\"text-xs\">{category?.label ?? \"CAR\"}</span></div>\n            <div className=\"grid grid-cols-2 gap-2\">\n              <SummaryRow icon={<RouteIcon className=\"h-3.5 w-3.5\"/>} label=\"Distância prevista\" value={distanceLabel}/>\n              <SummaryRow icon={<Clock className=\"h-3.5 w-3.5\"/>} label=\"Tempo previsto\" value={durationLabel}/>\n            </div>\n            <p className=\"break-words text-xs\"><strong>Embarque:</strong> {pickupLabel}</p>\n            <p className=\"break-words text-xs\"><strong>Destino:</strong> {destinationLabel}</p>\n            <p className=\"flex items-center gap-1 text-xs\"><Banknote className=\"h-4 w-4\"/>{paymentLabel}</p>\n            {ride.payment_method === \"pix_direct\" && <PixDirectReceipts rideId={ride.id} />}\n          </div>\n        {!submitted && (\n          <div className=\"border-t border-[#E5E7EB] pt-2\">\n            <label htmlFor=\"apois-driver-rating-comment\" className=\"block text-xs font-semibold text-[#344054]\">Comentário (opcional)</label>\n            <textarea id=\"apois-driver-rating-comment\" value={comment} onChange={(e) => setComment(e.target.value)}\n              disabled={submitting} placeholder=\"Comentário (opcional)\" rows={2}\n              className=\"mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white p-2 text-sm text-[#111827] placeholder:text-[#596372]\"/>\n          </div>\n        )}\n        </details>\n        {errorMessage && <p role=\"alert\" className=\"break-words text-xs font-semibold text-[#B91C1C]\">{errorMessage} Toque em Tentar novamente ou pule esta avaliação.</p>}\n        {submitted ? <DSButton onClick={onDismiss} size=\"lg\" className=\"mt-2 w-full\">Concluir</DSButton> : (\n          <div className=\"mt-1 flex items-center gap-2\">\n            <DSButton type=\"button\" variant=\"ghost\" onClick={onSkip} disabled={submitting} className=\"flex-1 text-xs font-semibold\">Pular avaliação</DSButton>\n            <DSButton disabled={submitting} onClick={onSubmit} size=\"lg\" className=\"flex-1\">{submitting?\"Enviando…\":errorMessage?\"Tentar novamente\":\"Avaliar\"}</DSButton>\n          </div>\n        )}\n      </section>\n    </div>\n  );\n}\n\n";
const CSS_PATCH="\n/* APOIS_DRIVER_VIDEO_20261207_V1 — scoped to the Motorista ride screen only */\n[data-apois-driver-main-map-owner][data-apois-fullscreen-navigation=\"true\"] {\n  position:fixed!important; inset:0!important; width:100%!important;\n  height:100dvh!important; max-height:none!important; margin:0!important; overflow:hidden!important;\n}\n[data-apois-fullscreen-navigation=\"true\"] [data-apois-navigation-map-layer] {\n  position:absolute!important; inset:0!important; width:100%!important; height:100%!important;\n  min-height:0!important; max-height:none!important;\n}\n[data-apois-fullscreen-navigation=\"true\"] :is([data-apois-qa221-pickup-hud],[data-apois-qa221-trip-hud]) {\n  width:min(100%,520px)!important; padding-inline:8px!important;\n  top:max(36px,calc(env(safe-area-inset-top) + 6px))!important;\n}\n[data-apois-fullscreen-navigation=\"true\"] [data-apois-nav-guidance-v2] {\n  background:#9e1119!important; color:#fff!important; border-radius:16px!important;\n  margin:0 0 6px!important; overflow:hidden!important; box-shadow:0 4px 12px #0003!important;\n}\n[data-apois-fullscreen-navigation=\"true\"] [data-apois-nav-guidance-v2] > div:first-child {\n  min-height:60px!important; padding:7px 10px!important; align-items:center!important;\n}\n[data-apois-fullscreen-navigation=\"true\"] [data-apois-nav-guidance-v2] > div:first-child > span {\n  background:transparent!important; font-size:34px!important; color:#fff!important;\n}\n[data-apois-fullscreen-navigation=\"true\"] [data-apois-nav-guidance-v2] > div:first-child > div > p:last-child {\n  font-size:clamp(18px,5vw,22px)!important; line-height:1.15!important; overflow-wrap:anywhere!important;\n}\n[data-apois-fullscreen-navigation=\"true\"] [data-apois-nav-guidance-v2] > div:nth-child(2) {\n  background:#761018!important; color:#fff!important; border-top:1px solid #ffffff40!important;\n}\n[data-apois-fullscreen-navigation=\"true\"] [data-apois-navigation-floating-controls] {\n  background:transparent!important; border:0!important; box-shadow:none!important;\n  backdrop-filter:none!important; -webkit-backdrop-filter:none!important;\n  bottom:max(48px,calc(env(safe-area-inset-bottom) + 8px))!important;\n  max-height:45dvh!important; overflow-y:auto!important; overscroll-behavior:contain;\n  padding:0!important; pointer-events:none!important;\n}\n[data-apois-fullscreen-navigation=\"true\"] [data-apois-navigation-floating-controls] > div {\n  padding:0!important; background:transparent!important; border:0!important; box-shadow:none!important;\n}\n[data-apois-fullscreen-navigation=\"true\"] [data-apois-navigation-floating-controls] :is(button,a,input,textarea,select,label,summary,[role=button],[data-apois-slide-action]) {\n  pointer-events:auto!important;\n}\n[data-apois-fullscreen-navigation=\"true\"] [data-apois-navigation-floating-controls] [data-apois-slide-action] {\n  min-height:54px!important; box-shadow:0 3px 12px #0004!important;\n}\n[data-apois-fullscreen-navigation=\"true\"] [data-apois-navigation-floating-controls] [data-apois-slide-action] > div:first-child {\n  box-shadow:0 4px 14px #0004!important;\n}\n[data-apois-fullscreen-navigation=\"true\"] [data-apois-navigation-floating-controls] [data-apois-slide-action] button {\n  touch-action:none!important; pointer-events:auto!important;\n}\n\n[data-apois-driver-rating-compact-v1] {\n  position:fixed!important; z-index:80!important; inset:auto max(10px,env(safe-area-inset-right)) max(48px,calc(env(safe-area-inset-bottom) + 10px)) max(10px,env(safe-area-inset-left))!important;\n  width:auto!important; margin:0!important; background:transparent!important; pointer-events:none!important;\n  display:flex!important; justify-content:center!important; align-items:flex-end!important;\n  backdrop-filter:none!important;\n}\n[data-apois-driver-rating-compact-v1] > section {\n  pointer-events:auto; width:min(100%,460px); max-height:min(48dvh,360px); overflow-y:auto;\n  overscroll-behavior:contain; box-sizing:border-box; background:#fff; color:#111827;\n  border:1px solid #e5e7eb; border-radius:20px; box-shadow:0 6px 28px #0003; padding:12px;\n}\n[data-apois-driver-rating-compact-v1] :is(button,summary) {min-height:44px;}\n@media(max-height:500px) {\n  [data-apois-fullscreen-navigation=\"true\"] [data-apois-nav-guidance-v2] > div:first-child {min-height:54px!important;padding:6px 10px!important;}\n  [data-apois-fullscreen-navigation=\"true\"] [data-apois-nav-guidance-v2] > div:first-child > div > p:last-child {font-size:18px!important;}\n  [data-apois-driver-rating-compact-v1] > section {max-height:65dvh;}\n}\n\n/* Preserve visible controls on the map without restoring the full-width white sheet. */\n[data-apois-fullscreen-navigation=\"true\"] [data-apois-navigation-floating-controls] :is(button[aria-label=\"Ver perfil do passageiro\"],a[aria-label=\"Ligar para o passageiro\"]) {\n  background:#fff!important; color:#111827!important; border-radius:14px!important; box-shadow:0 2px 8px #0003!important;\n}\n[data-apois-fullscreen-navigation=\"true\"] [data-apois-navigation-floating-controls] button[aria-label=\"Ver perfil do passageiro\"] [class*=\"text-white\"] {color:#111827!important;}\n[data-apois-driver-rating-compact-v1] > section > details:not([open]) > summary {min-height:44px;display:flex;align-items:center;}\n[data-apois-driver-rating-compact-v1] > section > details:not([open]) > summary::after {content:\"+\";margin-left:auto;padding-left:8px;}\n";
// Queue a deliberate retry until the original 12s request interval permits it.
// Consume it only on an actual request, not while hidden or inside the cooldown.
export function patchDriverNavigationRetry(src){
 const exact=(old,value,count=1)=>{if(src.split(old).length!==count+1)throw Error("navigation retry anchor "+old);src=src.replaceAll(old,()=>value)};
 exact('  const [roadRequestBusy,setRoadRequestBusy]=useState(false);',
 '  const [roadRequestBusy,setRoadRequestBusy]=useState(false);\n  useEffect(()=>{\n    if(!roadRetryNonce)return;\n    const timer=window.setTimeout(()=>{if(roadRetrySeen.current!==roadRetryNonce)setRoadPreviewTick(n=>n+1);},12000);\n    return()=>window.clearTimeout(timer);\n  },[roadRetryNonce]);');
 exact('    roadRetrySeen.current=roadRetryNonce;\n    const refreshDue =',
 '    const refreshDue =');
 exact('    const requestEpoch = ++routeRequestEpochRef.current;\n    setRoadRequestBusy(true);',
 '    roadRetrySeen.current=roadRetryNonce;\n    const requestEpoch = ++routeRequestEpochRef.current;\n    setRoadRequestBusy(true);');
 // No retry from an old ride is inherited by a future ride.
 const start=src.indexOf('  // Rota da corrida ativa.'),end=src.indexOf('  // Read-only foreground speech.',start);
 if(start<0||end<=start)throw Error("navigation retry effect boundary");
 const effect=src.slice(start,end),invalidations=effect.match(/routeRequestEpochRef\.current\s*\+=\s*1;setRoadRequestBusy\(false\);/g)||[];
 if(invalidations.length<3)throw Error("navigation retry invalidation anchors");
 const guarded=effect.replace(/routeRequestEpochRef\.current\s*\+=\s*1;setRoadRequestBusy\(false\);/g,m=>m+'roadRetrySeen.current=roadRetryNonce;');
 return src.slice(0,start)+guarded+src.slice(end);
}
function navigationStatusFix(src){
 const exact=(old,value,count)=>{if(src.split(old).length!==count+1)throw Error("navigation status anchor "+old);src=src.replaceAll(old,()=>value)};
 exact('routeStatus={!navigator.onLine?"Sem conexão":!roadFixIsCurrent(position,roadFix,Date.now())?"Aguardando GPS preciso":roadRequestBusy?"Calculando rota…":previewTargetKey&&roadPreviewKey.current===previewTargetKey?(roadGuidance?null:"Localizando veículo na rota"):"Rota indisponível"}',
 'routeStatus={!navigator.onLine?"Sem conexão":active.category!=="carros"?"Navegação interna não homologada para esta categoria":!roadFixIsCurrent(position,roadFix,Date.now())?"Aguardando GPS preciso":roadRequestBusy?"Calculando rota…":roadRetrySeen.current!==roadRetryNonce?"Nova tentativa de rota pendente":previewTargetKey&&roadPreviewKey.current===previewTargetKey?(roadGuidance?null:guidanceRoute?.key===previewTargetKey&&!guidanceRoute.value?"Rota sem instruções válidas":"Localizando veículo na rota"):"Rota indisponível"}',2);
 // The banner already shows the real status. Do not repeat it in a second panel.
 exact('{routeStatus&&<div role="status" className="mb-1 flex items-center justify-between gap-2 rounded-lg bg-[#F1F5F9] px-2 py-1.5 text-xs font-semibold text-[#334155]"><span>{routeStatus}</span>{routeStatus==="Rota indisponível"&&<button type="button" onClick={onRetryRoute} className="min-h-10 shrink-0 rounded-lg bg-white px-3 font-bold text-[#B91C1C]">Tentar rota</button>}</div>}',
 '{(routeStatus==="Rota indisponível"||routeStatus==="Rota sem instruções válidas"||routeStatus==="Localizando veículo na rota")&&<div className="mb-1 flex justify-end"><button type="button" onClick={onRetryRoute} className="min-h-11 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm font-bold text-[#B91C1C] shadow-sm">Tentar rota</button></div>}',2);
 exact('<DriverGuidanceBanner guidance={guidance}/>','<DriverGuidanceBanner guidance={guidance} status={routeStatus}/>',2);
 exact('function DriverGuidanceBanner({guidance}:{guidance:DriverGuidance|null}){','function DriverGuidanceBanner({guidance,status}:{guidance:DriverGuidance|null;status:string|null}){',1);
 exact('const instruction=guidance?.instruction??"Aguardando orientação da rota";','const instruction=guidance?.instruction??status??"Aguardando orientação da rota";',1);
 return src;
}
// Map preview only. Car remains byte-compatible; motorcycle must be acknowledged by gateway.
// Commercial categories without vehicle type/dimensions must not be guessed.
export function patchMotorcycleNavigation(source,client){
 const exact=(s,a,b,count=1)=>{if(s.split(a).length!==count+1)throw Error("navigation profile anchor "+a);return s.replaceAll(a,()=>b)};
 let route=exact(source,'  const previewTargetKey=activeRouteKey&&active&&active.category==="carros"&&','  const [enviosVehicle,setEnviosVehicle]=useState<{userId:string;rideId:string;profile:"auto"|"motorcycle"}|null>(null);\n  const navigationProfile=active?.category==="carros"?"auto":active?.category==="motos"?"motorcycle":active?.category==="envios"&&enviosVehicle?.rideId===active.id&&enviosVehicle.userId===userId?enviosVehicle.profile:null;\n  const previewTargetKey=activeRouteKey&&active&&navigationProfile!==null&&');
 route=exact(route,'+(stopIndex??"final"):null;', '+(stopIndex??"final")+":"+navigationProfile:null;');
 route=exact(route,'const qa239ExternalOnly=():boolean=>!active||active.category!=="carros"||','const qa239ExternalOnly=():boolean=>!active||navigationProfile===null||');
 route=exact(route,'active.category!=="carros"?"Navegação interna não homologada para esta categoria"','navigationProfile===null?"Perfil do veículo ainda não confirmado para navegação"',2);
 // Envios is a commercial service, not a physical vehicle type. Confirm once
 // per ride, without altering the driver's registration, price or dispatch.
 route=exact(route,'navigationProfile===null?"Perfil do veículo ainda não confirmado para navegação"','navigationProfile===null?(active.category==="envios"?"Escolha o veículo para este envio":"Categoria temporariamente indisponível")',2);
 const choice='          profileChoice={active.category==="envios"&&navigationProfile===null?<div data-apois-envios-vehicle-choice="true" className="mb-2 rounded-xl border border-[#E5E7EB] bg-white p-2 text-[#111827]"><p className="mb-1 text-xs font-semibold">Com o veículo parado, escolha como fará este envio:</p><div className="grid grid-cols-2 gap-2">{(["auto","motorcycle"] as const).map(profile=><button key={profile} type="button" className="min-h-11 rounded-lg border border-[#CBD5E1] bg-white text-sm font-bold text-[#B91C1C]" onClick={()=>{if(userId&&activeRef.current?.id===active.id&&activeRef.current?.category==="envios")setEnviosVehicle({userId,rideId:active.id,profile});}}>{profile==="auto"?"Carro":"Moto"}</button>)}</div></div>:null}\n';
 route=exact(route,'          guidance={roadGuidance}\n','          guidance={roadGuidance}\n'+choice,2);
 // Trip HUD adds stop controls between guidance and routeStatus. Anchor guidance
 // independently so both HUD signatures retain all existing stop properties.
 route=exact(route,'  guidance,\n','  guidance,\n  profileChoice,\n',2);
 route=exact(route,'  guidance: DriverGuidance|null;\n','  guidance: DriverGuidance|null;\n  profileChoice:import("react").ReactNode;\n',2);
 route=exact(route,'<DriverGuidanceBanner guidance={guidance} status={routeStatus}/>','<DriverGuidanceBanner guidance={guidance} status={routeStatus}/>{profileChoice}',2);

 route=exact(route,'callRoute({ data: { origin: pos, destination: dest } })','callRoute({ data: { origin: pos, destination: dest, ...(navigationProfile==="motorcycle"?{navigationProfile:"motorcycle" as const}:{}) } })');
 let next=exact(client,'stops?:Point[]};','stops?:Point[];navigationProfile?:"motorcycle"};');
 next=exact(next,':{origin:Point;destination:Point;stops:Point[]}{',':{origin:Point;destination:Point;stops:Point[];navigationProfile?:"motorcycle"}{');
 next=exact(next,'["origin","destination","intermediates","stops"].includes(k)','["origin","destination","intermediates","stops","navigationProfile"].includes(k)');
 next=exact(next,' const stops=Object.hasOwn(v,"intermediates")',' if(Object.hasOwn(v,"navigationProfile")&&v.navigationProfile!=="motorcycle")return fail();\n const stops=Object.hasOwn(v,"intermediates")');
 next=exact(next,'stops:points.slice(1,-1)};','stops:points.slice(1,-1),...(v.navigationProfile==="motorcycle"?{navigationProfile:"motorcycle" as const}:{})};');
 next=exact(next,'["ok","provider","distanceMeters","distanceKm","durationSeconds","durationMinutes","encodedPolyline","steps"])','["ok","provider","distanceMeters","distanceKm","durationSeconds","durationMinutes","encodedPolyline","steps",...(req.navigationProfile?["navigationProfile"]:[])])');
 next=exact(next,'raw[\'provider\']!=="valhalla"','raw[\'provider\']!=="valhalla"||(req.navigationProfile!==undefined&&raw[\'navigationProfile\']!==req.navigationProfile)');
 return {route,client:next};
}
// Keep the single map fixed during the post-finish rating handoff too.
// Do not keep the active route alive: ratingRide affects presentation only.
export function keepRatingMapViewport(source){
 const anchor='data-apois-fullscreen-navigation={active?"true":undefined}';
 const at=source.indexOf(anchor),end=source.indexOf('>',at);
 if(at<0||end<=at||source.split(anchor).length!==2||end-at>2500)throw Error("rating map root anchor");
 let tag=source.slice(at,end);
 for(const x of ['data-apois-navigation-viewport-v2={active?"true":undefined}','style={active?{position:"fixed",inset:0','className={active?']){
  if(tag.split(x).length!==2)throw Error("rating map viewport anchor "+x);
 }
 tag=tag.replaceAll('={active?','={(active||ratingRide)?');
 return source.slice(0,at)+tag+source.slice(end);
}
function patchScreen(source,style,ratingBody,cssPatch){
 const need=(v,m)=>{if(!v)throw Error(m)};
 need(typeof source==="string"&&typeof style==="string"&&!source.includes("data-apois-driver-rating-compact-v1")&&!style.includes("APOIS_DRIVER_VIDEO_20261207_V1"),"already applied or invalid source");
 for(const marker of ['data-apois-driver-main-map-owner="true"','data-apois-fullscreen-navigation={active?"true":undefined}','data-apois-navigation-map-layer="true"','data-apois-qa221-pickup-hud','data-apois-qa221-trip-hud','data-apois-nav-guidance-v2','data-apois-navigation-floating-controls','onConfirm={submitPin}','onConfirm={handleComplete}','confirmDriverFinish(active)','completeDriverWithIntent(active,finishIntent)','ratingRef.current = completedRide;','event: "rating.closed"','clearDriverRouteVisuals()','guidance={roadGuidance}','onClick={onShowRoute}','onClick={onRecenter}'])need(source.includes(marker),"missing existing assembled contract "+marker);
 need(source.split('data-apois-driver-main-map-owner="true"').length===2,"single map owner");
 need(source.split('data-apois-navigation-map-layer="true"').length===2,"single map layer");
 need(source.split('data-apois-navigation-floating-controls="true"').length===3,"two phase controls");
 const a=source.indexOf("function RatingScreen("),b=source.indexOf("function SummaryRow(",a+1);
 need(a>=0&&b>a&&source.indexOf("function RatingScreen(",a+1)<0,"rating component identity");
 const old=source.slice(a,b);
 for(const m of ['data-apois-driver-rating-readable-v7','APOIS_CV03_DRIVER_RATING_V1','<PixDirectReceipts rideId={ride.id} />','onClick={onSubmit}','onClick={onSkip}','onClick={onDismiss}','const total =','const paymentLabel =','const distanceLabel =','const durationLabel =','const category =','const CatIcon =','const pickupLabel =','const destinationLabel =','onClick={() => setStars(n)}'])need(old.includes(m),"rating anchor "+m);
 const i=old.indexOf("  return (");
 need(i>0&&old.indexOf("}) {")>0&&old.indexOf("}) {")<i,"rating render boundary");
 const next=old.slice(0,i)+ratingBody;
 for(const m of ['aria-pressed={stars === n}','onClick={() => setStars(n)}','onClick={onSubmit}','onClick={onSkip}','onClick={onDismiss}','onChange={(e) => setComment(e.target.value)}','<PixDirectReceipts rideId={ride.id} />','disabled={submitting}','Tentar novamente','Pular avaliação','data-apois-driver-rating-compact-v1'])need(next.includes(m),"rating preservation "+m);
 const transformed=source.slice(0,a)+next+source.slice(b);
 // Rating render is isolated first; the following anchored navigation changes preserve ride and payment callbacks.
 need(transformed.slice(0,a)===source.slice(0,a)&&transformed.endsWith(source.slice(b)),"scope drift");
 return {route:keepRatingMapViewport(navigationStatusFix(patchDriverNavigationRetry(transformed))),css:style+"\n"+cssPatch};
}

// Latest owner flow: one ride-scoped PIN dialog, then one compact rating.
// Keep the original server callbacks, GPS fallback, finalization and rating handoff.
export function patchDriverPinAndRating(source,pin){
 const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error("PIN/rating anchor "+a);return s.replace(a,()=>b)};
 const need=(x,m)=>{if(!x)throw Error(m)};
 let route=source;
 const state='  const [qa236PinOpen,setQa236PinOpen]=useState(false);';
 route=once(route,state,'  const [qa236PinOpen,setQa236PinOpen]=useState<string|null>(null);\n  const pinArrivalSeen=useRef<string|null>(null);\n  useEffect(()=>{\n    if(!active?.id){pinArrivalSeen.current=null;setQa236PinOpen(null);return;}\n    if(active.status==="em_viagem"){setQa236PinOpen(null);return;}\n    if(active.status==="motorista_chegou"&&pinArrivalSeen.current!==active.id){pinArrivalSeen.current=active.id;setQa236PinOpen(active.id);}\n  },[active?.id,active?.status]);');
 route=once(route,'{qa236PinOpen && active && ["motorista_a_caminho","motorista_chegou"].includes(active.status) && (','{active && qa236PinOpen===active.id && ["motorista_a_caminho","motorista_chegou"].includes(active.status) && (');
 route=once(route,'<ApoisPickupPin onClose={()=>setQa236PinOpen(false)} onSubmit={async(code)=>{','<ApoisPickupPin key={active.id} onClose={()=>setQa236PinOpen(current=>current===active.id?null:current)} onSubmit={async(code)=>{');
 route=once(route,'          await callStart({data:{rideId:ride.id,safety_code:code}});','          if(activeRef.current?.id!==ride.id||!["motorista_a_caminho","motorista_chegou"].includes(activeRef.current.status))throw Error("A corrida mudou. Confira o embarque.");\n          await callStart({data:{rideId:ride.id,safety_code:code}});');
 route=once(route,'          setQa236PinOpen(false);','          setQa236PinOpen(current=>current===ride.id?null:current);');
 route=once(route,'onStartPin={()=>setQa236PinOpen(true)}','onStartPin={()=>setQa236PinOpen(active.id)}');
 const legacy='{!incoming && !ratingRide && active && active.status !== "motorista_a_caminho" && active.status !== "em_viagem" && (() => {';
 route=once(route,legacy,'{!incoming && !ratingRide && active?.status==="motorista_chegou" && qa236PinOpen!==active.id && (\n        <div data-apois-arrived-pin-reopen="true" className="absolute inset-x-3 z-[65] mx-auto max-w-md rounded-2xl bg-white p-3 shadow-lg" style={{bottom:"max(48px,calc(env(safe-area-inset-bottom) + 8px))"}}>\n          <p className="mb-2 text-center text-sm font-semibold text-[#111827]">Embarque confirmado. Peça o PIN ao passageiro.</p>\n          <button type="button" className="min-h-12 w-full rounded-xl bg-[#B91C1C] px-3 font-bold text-white" onClick={()=>setQa236PinOpen(active.id)}>Digitar PIN</button>\n        </div>\n      )}\n      '+legacy.replace('active.status !== "em_viagem"','active.status !== "em_viagem" && active.status !== "motorista_chegou"'));
 // A star must be deliberately selected for each rating, not prefilled as five.
 route=once(route,'const [stars, setStars] = useState<number>(5);','const [stars, setStars] = useState<number>(0);');
 need((route.match(/setStars\(5\)/g)||[]).length>=2,"rating reset anchors");
 route=route.replaceAll('setStars(5)','setStars(0)');
 route=once(route,'  async function submitRating() {','  async function submitRating() {\n    if(!Number.isInteger(stars)||stars<1||stars>5)return;');
 const a=route.indexOf("function RatingScreen("),b=route.indexOf("function SummaryRow(",a+1);
 need(a>=0&&b>a,"rating component");
 const old=route.slice(a,b),i=old.indexOf("  return (");
 need(i>0&&old.includes('data-apois-driver-rating-compact-v1')&&old.includes('<PixDirectReceipts rideId={ride.id} />'),"rating candidate anchor");
 const rating=[
 '  return (',
 '    <div data-apois-premium-screen="driver-rating" data-apois-driver-rating-readable-v7 data-apois-driver-rating-compact-v1="true" aria-label="Avaliação após corrida concluída">',
 '      <section role="region" aria-label="Avaliar passageiro">',
 '        <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-bold text-[#111827]">Avaliar passageiro</h2><button type="button" aria-label="Pular avaliação" disabled={submitting} onClick={submitted?onDismiss:onSkip} className="min-h-11 min-w-11 rounded-lg text-lg text-[#475569]">×</button></div>',
 '        {!submitted&&<div data-apois-cv03-rating-stars="APOIS_CV03_DRIVER_RATING_V1" role="group" aria-label="Nota do passageiro" className="flex items-center justify-center gap-1">',
 '          {[1,2,3,4,5].map(n=><button key={n} type="button" disabled={submitting} onClick={()=>setStars(n)} aria-label={n===1?"1 estrela":n+" estrelas"} aria-pressed={stars===n} className="grid min-h-11 min-w-11 place-items-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B91C1C]"><Star aria-hidden="true" className={n<=stars?"h-7 w-7 fill-amber-400 text-amber-700":"h-7 w-7 text-[#64748B]"}/></button>)}',
 '        </div>}',
 '        {errorMessage&&<p role="alert" className="break-words text-xs font-semibold text-[#B91C1C]">{errorMessage}</p>}',
 '        {submitted?<DSButton onClick={onDismiss} className="mt-1 w-full">Concluir</DSButton>:<DSButton type="button" disabled={submitting||stars<1||stars>5} onClick={onSubmit} className="mt-1 w-full">{submitting?"Enviando…":errorMessage?"Tentar novamente":"Enviar"}</DSButton>}',
 '      </section>',
 '    </div>',
 '  );',
 '}','',''
 ].join('\n');
 route=route.slice(0,a)+old.slice(0,i)+rating+route.slice(b);
 // Only this Motorista component is changed; history/receipts remain untouched.
 let next=once(pin,'import {useState} from "react";','import {useRef,useState} from "react";');
 next=once(next,'import {ApoisSlideAction} from "./ApoisSwipeControls";','');
 next=once(next,'  const [busy,setBusy]=useState(false);','  const [busy,setBusy]=useState(false);\n  const lock=useRef(false);');
 next=once(next,'    if(busy||!valid)return;\n    setBusy(true);setError("");','    if(busy||lock.current||!valid)return;\n    lock.current=true;setBusy(true);setError("");');
 next=once(next,'    finally{setBusy(false);}','    finally{lock.current=false;setBusy(false);}');
 next=once(next,'className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/60 px-0 pb-0 backdrop-blur-sm"','className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/20 px-2"');
 next=once(next,'className="w-full max-w-md rounded-t-[28px] bg-white p-5 shadow-2xl"','className="w-full max-w-md max-h-[80dvh] overflow-y-auto rounded-t-2xl bg-white p-3 shadow-xl"');
 next=once(next,'maxLength={4} value={pin}','maxLength={4} disabled={busy} value={pin}');
 const start=next.indexOf('        <div className="mt-4" data-apois-qa280-pin-legibility="true">'),end=next.indexOf('        </div>',start);
 need(start>=0&&end>start&&next.slice(start,end).includes('onConfirm={confirm}'),"PIN confirm boundary");
 next=next.slice(0,start)+'        <div className="mt-3" data-apois-qa280-pin-legibility="true">\n          <button type="button" disabled={!valid||busy} onClick={()=>void confirm()} className="min-h-12 w-full rounded-xl bg-[#B91C1C] px-4 font-bold text-white disabled:bg-[#CBD5E1] disabled:text-[#475569]">{busy?"Confirmando…":"Confirmar PIN"}</button>\n'+next.slice(end);
 need(next.includes('await onSubmit(pin)')&&next.includes('inputMode="numeric"')&&next.includes('maxLength={4}'),"PIN contract");
 return {route,pin:next};
}


// Restrict visible passenger identity in the offer and PIN, never alter stored names.
export function patchDriverPassengerPrivacy(route,pin,profile){
 const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error("passenger privacy anchor "+a);return s.replace(a,()=>b)};
 const a=route.indexOf("function IncomingOffer("),end=route.indexOf("function AddressRow(",a);
 if(a<0||end<=a)throw Error("offer boundary");
 const offer=route.slice(a,end);
 for(const marker of ['passengerFirstName(passenger?.name)','name={passenger?.name ? passengerFirstName(passenger.name) : ""}','ratingText','avatar_url','onConfirm={onAccept}','onClick={onReject}'])if(!offer.includes(marker))throw Error("offer identity invariant "+marker);
 if(/>\s*\{passenger\?\.name\s*(?:\?\?[^}]*)?\}/.test(offer))throw Error("raw passenger name in offer");
 route=once(route,'<ApoisPickupPin key={active.id} onClose=','<ApoisPickupPin key={active.id} passengerFirstName={incoming?null:passenger?.name??null} onClose=');
 pin=once(pin,'export function ApoisPickupPin({onClose,onSubmit}:{','export function ApoisPickupPin({onClose,onSubmit,passengerFirstName}:{\n  passengerFirstName?:string|null;');
 pin=once(pin,'  const [pin,setPin]=useState("");','  const firstName=typeof passengerFirstName==="string"?passengerFirstName.trim().split(/\\s+/u)[0]||"":"";\n  const [pin,setPin]=useState("");');
 pin=once(pin,'Peça ao passageiro o código de quatro números para iniciar a viagem.','{firstName?"Digite o PIN de "+firstName+".":"Digite o PIN do passageiro."}');
 // The offer profile opened from the card must not reveal surnames either.
 profile=once(profile,'const name=typeof source.name==="string"&&source.name.trim()?source.name.trim():null;','const name=typeof source.name==="string"&&source.name.trim()?source.name.trim().split(/\\s+/u)[0]:null;');
 profile=once(profile,'name={source.name??""}','name={source.name?.trim().split(/\\s+/u)[0]??""}');
 profile=once(profile,'{source.name||"Passageiro APOIS"}','{source.name?.trim().split(/\\s+/u)[0]||"Passageiro APOIS"}');
 return {route,pin,profile};
}

export function patchDriverPassengerScope(route){
 const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error("passenger scope anchor "+a);return s.replace(a,()=>b)};
 const need=(v,m)=>{if(!v)throw Error("passenger scope "+m)};
 route=once(route,'  const [passenger, setPassenger] = useState<Passenger | null>(null);','  const [passengerRecord,setPassengerRecord]=useState<{scope:string;value:Passenger|null}|null>(null);');
 const rating='  const [ratingRide, setRatingRide] = useState<RideRow | null>(null);';
 route=once(route,rating,rating+`
  // APOIS_DRIVER_PASSENGER_SCOPE_V1: never render a previous ride or account's profile.
  const passengerTargetRide=incoming??active??ratingRide;
  const passengerTargetRideId=passengerTargetRide?.id??null;
  const passengerTargetId=passengerTargetRide?.passenger_id??null;
  const passengerScope=userId&&passengerTargetRideId&&passengerTargetId?JSON.stringify([userId,passengerTargetRideId,passengerTargetId]):null;
  const passenger=passengerScope&&passengerRecord?.scope===passengerScope?passengerRecord.value:null;
  const passengerAssignedRideId=!incoming&&active?.id===passengerTargetRideId?active?.id??null:null;
  const passengerOfferRideId=incoming?.id===passengerTargetRideId?incoming?.id??null:null;
  useEffect(()=>{setProfilePassengerId(current=>current===passengerTargetRideId?current:null);},[passengerScope,passengerTargetRideId]);
`);
 // Locate the historic effect by its unique scoped RPC, rather than an outdated
 // literal dependency list. Accept only the known read and cancellation shape.
 const rpcAnchor='"apois_driver_assigned_passenger"';
 need(route.split(rpcAnchor).length===2,"historical assigned RPC cardinality");
 const rpcAt=route.indexOf(rpcAnchor);
 const effects=[...route.slice(0,rpcAt).matchAll(/^  useEffect\s*\(\s*\(\s*\)\s*=>\s*\{/gm)];
 need(effects.length>0,"historical passenger effect start");
 const effectAt=effects.at(-1).index;
 const commentAt=route.lastIndexOf('  // APOIS_ASSIGNED_PASSENGER_V6:',effectAt);
 const start=commentAt>=0&&effectAt-commentAt<400?commentAt:effectAt;
 const closing=route.slice(rpcAt).match(/^  \},\s*\[([^\]\n]*)\]\);/m);
 need(closing&&closing.index<4000,"historical passenger effect end");
 const end=rpcAt+closing.index,tail=closing[0];
 const deps=closing[1].split(',').map(x=>x.trim()).filter(Boolean);
 for(const d of deps)need(/^(?:(?:active|ratingRide|incoming)\?\.(?:id|passenger_id)|userId)$/.test(d),"unexpected passenger dependency "+d);
 const previous=route.slice(start,end+tail.length);
 for(const m of ['apois_driver_assigned_passenger','.eq("id", pid).maybeSingle()','setPassenger(','cancelled = true'])need(previous.includes(m),m);
 need(previous.split('useEffect').length===2,"unexpected nested passenger effect");
 route=route.slice(0,start)+`  // APOIS_ASSIGNED_PASSENGER_V6: existing least-privilege RPC/RLS reads, scoped to the visible ride.
  useEffect(()=>{
    const scope=passengerScope,pid=passengerTargetId;
    if(!scope||!pid){setPassengerRecord(null);return;}
    let cancelled=false;
    const save=(value:Passenger|null)=>{if(!cancelled)setPassengerRecord({scope,value});};
    void(async()=>{
      let record:Passenger|null=null;
      const rpc=passengerOfferRideId?"apois_driver_offer_passenger":passengerAssignedRideId?"apois_driver_assigned_passenger":null;
      const rideId=passengerOfferRideId??passengerAssignedRideId;
      if(rpc&&rideId){
        try{
          const response=await (supabase as any).rpc(rpc,{p_ride_id:rideId});
          if(cancelled)return;
          if(!response.error&&Array.isArray(response.data)&&response.data[0])record=response.data[0] as Passenger;
        }catch{/* retain the existing RLS-controlled fallback */}
      }
      if(!record){
        if(cancelled)return;
        const response=await supabase.from("users").select("name, phone, avatar_url, average_rating, total_ratings").eq("id",pid).maybeSingle();
        if(!response.error)record=response.data;
      }
      save(record);
    })().catch(()=>save(null));
    return()=>{cancelled=true;};
  },[passengerScope,passengerTargetId,passengerAssignedRideId,passengerOfferRideId]);`+route.slice(end+tail.length);
 need(!/\bsetPassenger\(/.test(route),"unscoped passenger write remains");
 route=route.replaceAll('active.passenger_id && setProfilePassengerId(active.passenger_id)','active.id && setProfilePassengerId(active.id)');
 need(!route.includes('setProfilePassengerId(active.passenger_id)'),"active profile must use ride id");
 route=once(route,'<ApoisDriverOfferPassengerProfile\n        open={profilePassengerId !== null}\n        onOpenChange={(v) => { if (!v) setProfilePassengerId(null); }}\n        rideId={profilePassengerId}\n        initial={passenger}',`<ApoisDriverOfferPassengerProfile key={passengerScope??"no-ride"}
        open={!!passengerScope&&profilePassengerId!==null&&profilePassengerId===passengerTargetRideId}
        onOpenChange={(v) => { if (!v) setProfilePassengerId(null); }}
        rideId={passengerScope&&profilePassengerId===passengerTargetRideId?profilePassengerId:null}
        initial={passenger}`);
 return route;
}

export function patchDriverIdleHome(route,menu,hook,css){
 const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error("idle home anchor: "+a);return s.replace(a,()=>b)};
 const check=(v,m)=>{if(!v)throw Error("idle home: "+m)};
 check(!route.includes("APOIS_DRIVER_IDLE_HOME_V1"),"already applied");
 const start=route.indexOf('      {/* APOIS_DRIVER_PREMIUM_HOME_V1:'),end=route.indexOf('      <DriverSideMenu',start);
 check(start>=0&&end>start&&route.slice(start,end).includes('onClick={toggleOnline}')&&route.slice(start,end).includes('setSideMenuOpen(true)'),"premium header");
 const idleMount=route.match(/\{!incoming && !ratingRide && !active && \(\s*(<IdleBottomPanel\b[\s\S]*?\/>)\s*\)\}/g);
 check(idleMount?.length===1,"daily panel mount");
 const panel=idleMount[0].match(/<IdleBottomPanel\b[\s\S]*?\/>/)[0];
 for(const marker of ['stats={todayStats}','toggleOnline={toggleOnline}','onUseTestLocation={ativarLocalizacaoTesteBrasil}'])check(panel.includes(marker),marker);
 route=route.slice(0,start)+`      {/* APOIS_DRIVER_IDLE_HOME_V1: one map, menu, truthful status only. */}
      {!active && !incoming && !ratingRide && (
        <button data-apois-driver-idle-menu="true" type="button" onClick={()=>setSideMenuOpen(true)} aria-label="Abrir menu lateral"
          className="absolute z-40 grid h-12 w-12 place-items-center rounded-full border border-[#E5E7EB] bg-white text-[#B91C1C] shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B91C1C]"
          style={{top:"calc(env(safe-area-inset-top) + 10px)",left:"max(12px,env(safe-area-inset-left))"}}>
          <Menu className="h-6 w-6" aria-hidden="true"/>
        </button>
      )}
`+route.slice(end);
 const menuMount=route.match(/<DriverSideMenu\b[\s\S]*?\/>/g);
 check(menuMount?.length===1&&menuMount[0].includes('open={sideMenuOpen}')&&menuMount[0].includes('onOpenChange={setSideMenuOpen}')&&menuMount[0].includes('onLogout=')&&!menuMount[0].includes('homeControls='),"existing menu mount contract");
 route=once(route,menuMount[0],`${menuMount[0].slice(0,-2).trimEnd()}
        homeControls={!active&&!incoming&&!ratingRide?<div data-apois-driver-menu-home-controls="true" className="space-y-3">
          <section className="rounded-2xl border border-[#E5E7EB] bg-white p-3 text-[#111827]">
            <p className="text-sm font-bold">Disponibilidade</p>
            <button type="button" role="switch" aria-checked={online} aria-label={online?"Ficar offline":"Ficar online"}
              disabled={(!online&&!!effectiveStatusBlock)||gpsStatus==="loading"} onClick={toggleOnline}
              className="mt-2 flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] px-3 text-sm font-bold disabled:opacity-50">
              <span>{online?"Ficar offline":"Ficar online"}</span><span aria-hidden="true" className={online?"text-[#15803D]":"text-[#64748B]"}>{online?"Online":"Offline"}</span>
            </button>
            {effectiveStatusBlock&&<p role="alert" className="mt-2 text-xs text-[#B91C1C]">{effectiveStatusBlock}</p>}
          </section>
          ${panel}
        </div>:null}/>`); 
 route=once(route,idleMount[0],`{!incoming && !ratingRide && !active && (
        <ApoisDriverSearchStatus userId={userId} online={online} eligible={!effectiveStatusBlock&&gpsStatus==="granted"&&!!position}/>
      )}`);
 const navAt=route.indexOf('<nav data-apois-premium-driver-nav'),navEnd=route.indexOf('</nav>',navAt);
 check(navAt>=0&&navEnd>navAt&&route.indexOf('<nav data-apois-premium-driver-nav',navAt+1)<0,"premium bottom nav");
 const navStart=route.lastIndexOf('{!active && !incoming && !ratingRide && gpsStatus !== "loading" && (',navAt);
 check(navStart>=0&&route.slice(navEnd+6).match(/^\s*\)\}/),"premium nav wrapper");
 const navClose=navEnd+6+route.slice(navEnd+6).match(/^\s*\)\}/)[0].length;
 route=route.slice(0,navStart)+route.slice(navClose);
 route=once(route,'data-apois-fullscreen-navigation={(active||ratingRide)?"true":undefined}','data-apois-fullscreen-navigation="true" data-apois-driver-idle={!active&&!incoming&&!ratingRide?"true":undefined}');
 const component=`function ApoisDriverSearchStatus({userId,online,eligible}:{userId:string|null;online:boolean;eligible:boolean}){
  const [connected,setConnected]=useState(false);
  const [confirmed,setConfirmed]=useState(false);
  useEffect(()=>{
    setConnected(navigator.onLine);setConfirmed(false);
    if(!userId||!online)return;
    let timer:number|undefined;
    const clear=()=>{if(timer!==undefined)window.clearTimeout(timer);timer=undefined;setConfirmed(false);};
    const connection=()=>{setConnected(navigator.onLine);clear();};
    const ack=(event:Event)=>{
      const detail=(event as CustomEvent<{userId?:string}>).detail;
      if(detail?.userId!==userId||!navigator.onLine)return;
      if(timer!==undefined)window.clearTimeout(timer);
      setConfirmed(true);timer=window.setTimeout(clear,25000);
    };
    window.addEventListener("online",connection);window.addEventListener("offline",connection);
    window.addEventListener("apois:driver-home-presence-confirmed",ack);
    window.addEventListener("apois:driver-presence-rejected",clear);
    return()=>{if(timer!==undefined)window.clearTimeout(timer);window.removeEventListener("online",connection);window.removeEventListener("offline",connection);window.removeEventListener("apois:driver-home-presence-confirmed",ack);window.removeEventListener("apois:driver-presence-rejected",clear);};
  },[userId,online]);
  const searching=online&&eligible&&connected&&confirmed&&!!userId;
  const status=!online?"Você está offline":!connected?"Sem conexão":!eligible?"Indisponível para viagens":!confirmed?"Confirmando disponibilidade…":"Procurando viagens";
  return <footer data-apois-driver-search-footer="true" className="absolute inset-x-0 bottom-0 z-30 bg-white/95 px-3 pt-2 text-center text-sm font-semibold text-[#111827]" style={{paddingBottom:"max(10px,env(safe-area-inset-bottom))"}}>
    <div role="status" aria-live="polite">{status}</div>
    {searching&&<div aria-hidden="true" className="mx-auto mt-2 h-1 w-24 overflow-hidden rounded-full bg-[#FEE2E2]"><span data-apois-driver-search-animation="true" className="block h-full w-1/3 rounded-full bg-[#B91C1C]"/></div>}
  </footer>;
}

`;
 route=once(route,'function IdleBottomPanel(',component+'function IdleBottomPanel(');
 menu=once(menu,'  onLogout?: () => void;','  onLogout?: () => void;\n  homeControls?: import("react").ReactNode;');
 const signature=menu.match(/export function DriverSideMenu\(\{[^{}]+\}: Props\)/g);
 check(signature?.length===1&&signature[0].includes('onLogout')&&signature[0].includes('onOpenStatusCheck')&&signature[0].includes('onOpenCalls'),"menu operational signature");
 menu=once(menu,signature[0],signature[0].replace(/\s*\}: Props\)$/,', homeControls }: Props)'));
 const scroll=menu.match(/<div data-apois-driver-menu-scroll-v5 className="[^"]+">/g);
 check(scroll?.length===1,"drawer scroll anchor");
 menu=once(menu,scroll[0],scroll[0]+'\n          {homeControls}');
 hook=once(hook,'        if (desiredOnline && !presenceConfirmed) throw new Error("presence_rejected_by_server");','        if (desiredOnline && !presenceConfirmed) throw new Error("presence_rejected_by_server");\n        if (desiredOnline && presenceConfirmed && userId && presenceLifecycleVersionRef.current === lifecycleVersion) {\n          window.dispatchEvent(new CustomEvent("apois:driver-home-presence-confirmed", {detail:{userId}}));\n        }');
 css+=`\n/* APOIS_DRIVER_IDLE_HOME_V1 */\n[data-apois-driver-idle="true"] button[aria-label="Centralizar mapa"]{display:none!important;}\n[data-apois-driver-menu-home-controls] [data-apois-premium-driver-summary]{position:static!important;inset:auto!important;width:100%!important;max-width:none!important;max-height:none!important;margin:0!important;overflow:visible!important;box-shadow:none!important;}\n@keyframes apois-driver-search-progress{from{transform:translateX(-100%)}to{transform:translateX(300%)}}\n[data-apois-driver-search-animation]{animation:apois-driver-search-progress 1.65s ease-in-out infinite;}\n@media(prefers-reduced-motion:reduce){[data-apois-driver-search-animation]{animation:none;transform:translateX(100%);}}\n`;
 for(const m of ['<DriverActiveRideRecovery','<IncomingOffer','<ApoisPickupPin','confirmDriverFinish(active)','completeDriverWithIntent(active,finishIntent)','data-apois-driver-main-map-owner="true"'])check(route.includes(m),"preserved "+m);
 return {route,menu,hook,css};
}


// Owner approved offer redesign. Retain original countdown, ringtone, callbacks and
// profile authorization. No invented route data, ratings or profitability claims.
export function patchDriverOfferCard(route,css){
 const a=route.indexOf("function IncomingOffer("),b=route.indexOf("function AddressRow(",a);
 if(a<0||b<=a)throw Error("offer card boundary");
 const old=route.slice(a,b),i=old.indexOf("  return (\n    <div"),j=old.indexOf("\n  );\n}",i);
 if(i<0||j<=i)throw Error("offer render boundary");
 for(const m of ["startRideRingtone();","stopRideRingtone();","onConfirm={onAccept}","onClick={onReject}","passengerFirstName(passenger?.name)","ratingText","paymentLabelFor(ride.payment_method)","pickupMin","pickupKm","countdown","pct","catLabel"])if(!old.includes(m))throw Error("offer contract "+m);
 const render=`  const offerActionLock=useRef(false);\n  const [offerActionBusy,setOfferActionBusy]=useState(false);\n  const handleOfferAction=async(action:()=>void)=>{\n    if(offerActionLock.current||countdown<=0)return;\n    offerActionLock.current=true;setOfferActionBusy(true);\n    try{await action();}finally{offerActionLock.current=false;setOfferActionBusy(false);}\n  };\n  return (
    <div data-apois-driver-offer-readable-v7 data-apois-driver-offer-qa195="true" data-apois-premium-screen="driver-offer" data-apois-qa290-compact-offer="true" data-apois-driver-offer-card-v2="true"
      className="fixed inset-x-2 z-50 flex items-end justify-center pointer-events-none" role="dialog" aria-label="Nova corrida disponível">
      <section className="pointer-events-auto relative flex min-h-0 w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white text-[#111827] shadow-xl">
        <div className="min-h-0 overflow-y-auto overscroll-contain px-3 pt-2 pb-1">
          <div className="flex items-center justify-between gap-2">
            <span data-apois-premium-offer-heading className="inline-flex items-center gap-1 rounded-lg bg-[#FEE2E2] text-[#B91C1C] font-bold"><CatIcon className="h-4 w-4"/> APOIS {catLabel}</span>
            <button type="button" aria-label="Recusar corrida" disabled={offerActionBusy||countdown<=0} onClick={()=>void handleOfferAction(onReject)} className="grid min-h-11 min-w-11 place-items-center rounded-lg text-2xl text-[#475569]">×</button>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0"><p className="text-[11px] text-[#475569]">Valor previsto da corrida</p><p className="text-[30px] font-black leading-tight tabular-nums">{ride.estimated_price!=null&&Number.isFinite(Number(ride.estimated_price))?formatBRL(Number(ride.estimated_price)):"—"}</p></div>
            <div className="text-right text-xs font-semibold">{paymentLabelFor(ride.payment_method)}</div>
          </div>
          <button type="button" onClick={onOpenProfile} aria-label="Ver perfil do passageiro" className="flex min-h-11 w-full items-center gap-2 border-b border-[#E5E7EB] py-1 text-left">
            <Avatar src={passenger?.avatar_url ?? (ride as { passenger_photo_url?: string | null }).passenger_photo_url ?? null} name={passenger?.name ? passengerFirstName(passenger.name) : ""} size={32}/>
            <span className="min-w-0 flex-1 truncate text-sm font-bold">{passengerFirstName(passenger?.name)}</span><span className="shrink-0 text-xs font-semibold text-[#475569]">{ratingText}</span>
          </button>
          <div data-apois-qa290-offer-routes className="space-y-1 py-2">
            <div className="flex gap-2"><span aria-hidden="true" className="mt-1 h-3 w-3 shrink-0 rounded-full border-2 border-[#B91C1C]"/><div className="min-w-0"><p className="text-sm font-bold">Embarque · {pickupMin!=null?pickupMin+" min":"—"} · {pickupKm!=null?pickupKm.toFixed(1)+" km":"—"}</p><p className="text-[10px] text-[#64748B]">Estimativa aproximada até embarque</p><p className="break-words text-xs text-[#475569]">{ride.pickup_label||ride.origin_name||"Endereço indisponível"}</p></div></div>
            <div className="flex gap-2"><span aria-hidden="true" className="mt-1 h-3 w-3 shrink-0 rounded-sm bg-[#B91C1C]"/><div className="min-w-0"><p className="text-sm font-bold">Destino · {ride.duration_min!=null&&Number.isFinite(Number(ride.duration_min))?Math.round(Number(ride.duration_min))+" min":"—"} · {ride.distance_km!=null&&Number.isFinite(Number(ride.distance_km))?Number(ride.distance_km).toFixed(1)+" km":"—"}</p><p className="break-words text-xs text-[#475569]">{ride.destination_name||"Endereço indisponível"}</p></div></div>
          </div>
        </div>
        <div data-apois-qa290-offer-actions className="shrink-0 px-3 pb-2 pt-1">
          <button type="button" disabled={offerActionBusy||countdown<=0} onClick={()=>void handleOfferAction(onAccept)} className="min-h-12 w-full rounded-xl bg-[#B91C1C] text-base font-bold text-white disabled:opacity-50">{offerActionBusy?"Processando…":"Aceitar corrida"}</button>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-[#FEE2E2]" role="progressbar" aria-label="Tempo restante para aceitar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.max(0,Math.min(100,pct))}><div className="h-full bg-[#B91C1C] transition-[width]" style={{width:Math.max(0,Math.min(100,pct))+"%"}}/></div>
          <p className="text-center text-[10px] text-[#475569]">{Math.max(0,countdown)} s restantes</p>
        </div>
      </section>
    </div>
  );
}`;
 const next=old.slice(0,i)+render+old.slice(j+"\n  );\n}".length);
 const mounted=route.slice(0,a)+next+route.slice(b);
 const mount="<IncomingOffer";
 if(mounted.split(mount).length!==2)throw Error("offer mount cardinality");
 const scoped=mounted.replace(mount,mount+' key={incoming.id}');
 return {route:scoped,css:css+`\n/* APOIS_DRIVER_OFFER_CARD_V2 */\n[data-apois-driver-offer-card-v2]{bottom:max(8px,env(safe-area-inset-bottom))!important;top:auto!important;background:transparent!important;pointer-events:none!important;}\n[data-apois-driver-offer-card-v2]>section{max-height:min(45dvh,400px)!important;pointer-events:auto!important;}\n@media(max-height:600px){[data-apois-driver-offer-card-v2]>section{max-height:45dvh!important;}}\n/* BHO230_PHYSICAL_14032: retain scrollable offer details and fixed accept/countdown. */
[data-apois-fullscreen-navigation="true"]:not([data-apois-driver-idle="true"]) button[aria-label="Centralizar mapa"]{top:50%!important;bottom:auto!important;right:max(12px,env(safe-area-inset-right))!important;transform:translateY(-50%)!important;width:44px!important;height:44px!important;z-index:35!important;background:#fff!important;color:#111827!important;border:1px solid #E5E7EB!important;}
[data-apois-driver-menu-home-controls] [data-apois-premium-driver-summary]>div:first-child[aria-hidden="true"]{display:none!important;}\n[data-apois-driver-offer-card-v2] [data-apois-qa290-offer-routes]{padding-block:4px!important;}\n[data-apois-driver-offer-card-v2] [data-apois-qa290-offer-routes] p{line-height:1.2!important;}\n[data-apois-driver-menu-fixed-v5] [data-apois-driver-menu-header-v5]{padding-top:max(16px,calc(env(safe-area-inset-top) + 8px))!important;padding-bottom:10px!important;}\n[data-apois-driver-menu-fixed-v5] [data-apois-driver-menu-header-v5] img{max-width:56px!important;max-height:56px!important;object-fit:contain!important;}\n[data-apois-driver-menu-fixed-v5] [data-apois-driver-menu-scroll-v5]{padding-top:12px!important;}\n\n`};
}

export const patchDriverVideoScreen=(route,css)=>patchScreen(route,css,RATING_BODY,CSS_PATCH);
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=realpathSync(process.argv[2]);
 if(!root.replaceAll('\\','/').endsWith('/.work/partner-motorista'))throw Error('Motorista disposable workspace only');
 const p=join(root,'src/routes/motorista.app.tsx'),c=join(root,'src/styles.css'),r=join(root,'src/lib/hml-regional-route-client.ts');
 const pin=join(root,'src/components/ApoisPickupPin.tsx');
 const passengerProfile=join(root,'src/components/ApoisDriverOfferPassengerProfile.tsx');
 const menu=join(root,'src/components/DriverSideMenu.tsx'),presence=join(root,'src/hooks/useDriverBroadcast.ts');
 const mapSurface=join(root,'src/components/maps/RegionalMapSurface.tsx'),roadAdapter=join(root,'src/lib/driver-road-preview.ts');
 for(const f of [p,c,r,pin,passengerProfile,menu,presence,mapSurface,roadAdapter]){const st=lstatSync(f);if(!st.isFile()||st.isSymbolicLink()||st.size>4*1024*1024||!realpathSync(f).startsWith(root+'/'))throw Error('unsafe input');}
 const result=patchDriverVideoScreen(readFileSync(p,'utf8'),readFileSync(c,'utf8'));
 const profile=patchMotorcycleNavigation(result.route,readFileSync(r,'utf8'));
 const flow=patchDriverPinAndRating(profile.route,readFileSync(pin,'utf8'));
 const privacy=patchDriverPassengerPrivacy(flow.route,flow.pin,readFileSync(passengerProfile,'utf8'));
 const home=patchDriverIdleHome(patchDriverPassengerScope(privacy.route),readFileSync(menu,'utf8'),readFileSync(presence,'utf8'),result.css);
 const offer=patchDriverOfferCard(home.route,home.css);
 const offerMap=patchOfferMap(offer.route,readFileSync(mapSurface,'utf8'),readFileSync(roadAdapter,'utf8'));
 const reversePath=join(root,'src/lib/driver-offer-reverse.ts'),addressPath=join(root,'src/lib/driver-offer-address.ts');
 const reverseSource=join(dirname(fileURLToPath(import.meta.url)),'driver-offer-reverse-bho231.candidate.ts');
 const reverse=readFileSync(reverseSource,'utf8');
 if(!reverse.includes('isOriginalSession(s)')||!reverse.includes('northeasternUF.has(r["uf"])')||!reverse.includes('version=3'))throw Error('offer reverse contract drift');
 const address=usableOfferAddress.toString().replace('function usableOfferAddress(...values)','function chooseDriverOfferAddress(...values:unknown[]):string|null');
 if(!address.startsWith('function chooseDriverOfferAddress(...values:unknown[]):string|null'))throw Error('offer address helper drift');
 writeFileSync(reversePath,reverse,{flag:'wx'});
 const separation=offerPickupSeparation.toString().replace('function offerPickupSeparation(origin,pickup)','function driverOfferSeparation(origin:{lat:number;lng:number}|null,pickup:{lat:number;lng:number}|null):number|null');
 if(!separation.startsWith('function driverOfferSeparation(origin:'))throw Error('offer separation helper drift');
 const presentation=offerPickupPresentation.toString().replace('function offerPickupPresentation(separation,leg,online,profile,routeKey,routeError)','function driverOfferPickupPresentation(separation:number|null,leg:{km:number;minutes:number}|null,online:boolean,profile:string|null,routeKey:string|null,routeError:string|null):{metric:string;status:string}');
 if(!presentation.startsWith('function driverOfferPickupPresentation(separation:'))throw Error('offer presentation helper drift');
 writeFileSync(addressPath,'export '+address+'\nexport '+separation+'\nexport '+presentation+'\n',{flag:'wx'});
 writeFileSync(mapSurface,offerMap.surface);writeFileSync(roadAdapter,offerMap.adapter);
 writeFileSync(p,offerMap.route);writeFileSync(c,offer.css);writeFileSync(r,profile.client);writeFileSync(pin,privacy.pin);writeFileSync(passengerProfile,privacy.profile);writeFileSync(menu,home.menu);writeFileSync(presence,home.hook);
 console.log('APOIS_DRIVER_VIDEO_20261207_CANDIDATE_APPLIED_NO_BUILD_NO_DEPLOY');
}
