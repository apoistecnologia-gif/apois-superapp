// End of the pinned Passenger composition, after the private channel profile.
// Stay inside .work/corridas. Validate every anchor before writing anything.
import assert from 'node:assert/strict';
import {lstatSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const once = (source, anchor, replacement) => {
  assert.equal(source.split(anchor).length, 2, 'BHO1186_PASSENGER_ANCHOR '+anchor.slice(0,54));
  return source.replace(anchor, () => replacement);
};
function section(source, first, until, replacement) {
  const start=source.indexOf(first), end=source.indexOf(until,start+first.length);
  assert.ok(start>=0 && end>start && source.lastIndexOf(first)===start, 'BHO1186_PASSENGER_SECTION '+first);
  return once(source,source.slice(start,end),replacement);
}

function gps(source) {
  // Never authorize (0,0), a missing capture time, or a stale fix as a live pickup.
  source=once(source,'latitude >= -90 &&','!(latitude === 0 && longitude === 0) &&\n  latitude >= -90 &&');
  source=once(source,'timestamp: typeof position.timestamp === "number" ? position.timestamp : Date.now(),',
    'timestamp: typeof position.timestamp === "number" ? position.timestamp : Number.NaN,');
  // A transient Android service outage clears the old fix. Once the watcher
  // recovers, revalidate the permission before publishing ANY coordinates.
  source=once(source,'            if (position) {\n              updateLocationState(position);',
`            if (position) {
              if(permissionRef.current==="unavailable"){
                const now=Date.now();
                if(document.visibilityState==="visible"&&now-lastRecoveryRef.current>=1500){
                  lastRecoveryRef.current=now;
                  void refreshLocation();
                }
                return;
              }
              updateLocationState(position);`);
  return source;
}

function pickup(source) {
  source=once(source,'  const refreshAddress = useCallback(async (force = true) => {',
`  // A lookup belongs to one account, permission epoch and GPS sample. A
  // stationary phone need not produce another watch event after a discarded reply.
  const lookup86=useRef<AbortController|null>(null);
  const wake86=useRef<number|null>(null);
  const reconnectAddressRef=useRef<(force?:boolean)=>Promise<void>>(async()=>{});
  const wakeAfter86=useCallback((ms:number)=>{
    if(wake86.current!==null)return;
    wake86.current=window.setTimeout(()=>{
      wake86.current=null;
      if(document.visibilityState==="visible"&&navigator.onLine!==false)void reconnectAddressRef.current(false);
    },Math.max(0,ms));
  },[]);
  const refreshAddress = useCallback(async (force = true) => {
    if(manualPickup||pickupPermission!=="granted"||!pickupAccount||navigator.onLine===false)return;`);
  source=once(source,'    const requestAccount=latestPickupAccountRef.current;',
`    const requestAccount=latestPickupAccountRef.current;
    if(!requestAccount||requestAccount!==pickupAccount)return;
    const lease86=new AbortController();`);
  source=once(source,'const stillCurrent=()=>!!requestAccount&&',
    'const stillCurrent=()=>!lease86.signal.aborted&&!!requestAccount&&');
  source=once(source,`    if (!force && lastAttempt && elapsed < 20000) return;
    if (!force && lastAttempt && elapsed < 60000 && attemptMeters < 120 && !previous) return;`,
`    if (!force && lastAttempt) {
      // Preserve QA215 limits. Only re-arm automatically for an actual
      // displacement; no polling loop for unmapped or rate-limited addresses.
      const delay=attemptMeters < 120 && !previous ? 60000 : 20000;
      if(elapsed < delay){
        if(attemptMeters>25)wakeAfter86(delay-elapsed);
        return;
      }
      const retry=technicalRetryRef.current;
      if(retry?.generation===requestGeneration&&attemptMeters<=25&&
          (retry.attempts>=3||elapsed<60000*Math.pow(2,retry.attempts)))return;
    }`);
  source=once(source,'    geocodeBusyRef.current = true;',
`    if(wake86.current!==null){window.clearTimeout(wake86.current);wake86.current=null;}
    lookup86.current=lease86;
    geocodeBusyRef.current = true;`);
  source=once(source,'geocodingService.resolvePickupAddress({lat:location.latitude,lng:location.longitude})',
    'geocodingService.resolvePickupAddress({lat:location.latitude,lng:location.longitude},lease86.signal,requestAccount)');
  source=once(source,'        console.log("[usePickupAddress] Reverse geocoding success", exactAddress);',
    '        console.log("[usePickupAddress] Reverse geocoding success");');
  source=once(source,'        console.error("Failed to refresh address:", err);',
    '        if(import.meta.env.DEV)console.warn("[usePickupAddress] Reference unavailable");');
  source=section(source,'      runningCell.current = false;','  // A permission loss or account change',
`      if(lookup86.current===lease86){
        lookup86.current=null;
        runningCell.current=false;
        geocodeBusyRef.current=false;
        setIsLoading(false);
        if(!stillCurrent()){
          setStatus("idle");
          wakeAfter86(0);
        }
      }
      lease86.abort();
    }
  }, [location,pickupAccount,pickupPermission,manualPickup,wakeAfter86]);

`);
  source=once(source,'  const reconnectAddressRef=useRef(refreshAddress);\n  reconnectAddressRef.current=refreshAddress;',
`  reconnectAddressRef.current=refreshAddress;
  useEffect(()=>{
    setIsLoading(false);
    return ()=>{
      if(wake86.current!==null)window.clearTimeout(wake86.current);
      wake86.current=null;
      if(lookup86.current){
        lookup86.current.abort();lookup86.current=null;
        lastAttemptRef.current=null;
        runningCell.current=false;geocodeBusyRef.current=false;
      }
    };
  },[pickupAccount,pickupPermission,manualPickup]);
  useEffect(()=>{
    if(location&&!manualPickup&&pickupAccount&&pickupPermission==="granted")void refreshAddress(false);
  },[refreshAddress,location,manualPickup,pickupAccount,pickupPermission]);`);
  source=once(source,'  const lastAttemptCell = useRef<string | null>(null);\n','');
  return source;
}

function home(source) {
  source=section(source,'  const currentAddressText =','  return (\n    <div data-apois-reference-home-v2',
`  // Geocoding is a label, not proof of a GPS fix. Keep the physical point
  // available when the reverse service has no unambiguous street to offer.
  const currentAddressText=manualPickup?.formattedAddress || (!location
    ? (isLocating||homePickupPermission==="unknown"?"Obtendo sua localização...":"Localização indisponível")
    : address || pickupLabel || pickupShortLabel || (deviceOffline
      ? "Minha localização · Sem conexão para consultar o endereço"
      : addressStatus==="identifying"||isGeocoding
        ? "Minha localização · Identificando o endereço..."
        : "Minha localização · Confira o ponto no mapa antes de solicitar"));
  const [gpsRead86,setGpsRead86]=useState(0);
  const refreshing86=useReconnectRef(false);
  const updatePickup86=async(center:boolean)=>{
    if(manualPickup){if(center)setMapRecenterNonce(n=>n+1);return;}
    if(refreshing86.current||isLocating)return;
    refreshing86.current=true;
    try{
      await refreshLocation();
      if(center)setMapRecenterNonce(n=>n+1);
      setGpsRead86(n=>n+1);
    }finally{refreshing86.current=false;}
  };
  // Run against the newly committed context, never the pre-click GPS closure.
  useOfflineHomeEffect(()=>{
    if(gpsRead86&&location&&!manualPickup&&!deviceOffline)void refreshAddress();
  },[gpsRead86]);
`);
  source=once(source,'onClick={() => { setMapRecenterNonce(n=>n+1); refreshLocation(); void refreshAddress(); }} disabled={isLocating}',
    'onClick={()=>void updatePickup86(true)} disabled={!manualPickup&&isLocating}');
  source=once(source,'onClick={()=>{void refreshLocation();void refreshAddress();}}',
    'onClick={()=>void updatePickup86(false)} disabled={isLocating||isGeocoding}');
  source=section(source,'{<ApoisAddressDisplay value={manualPickup ?',' />}</span>\n              {addressStatus',
     '{<ApoisAddressDisplay value={currentAddressText}');
  return source;
}

function map(source) {
  // A previous explicit recenter must not permanently count as a manual pan.
  source=once(source,'seenRecenter.current=recenterNonce;manual.current=true;',
    'seenRecenter.current=recenterNonce;manual.current=!focusPickup;\n    if(focusPickup)followed.current={p:origin,at:Date.now()};');
  return once(source,'<RegionalMapSurface emphasizeEndpoints={true}',
`<RegionalMapSurface passengerFix86={!selectionMode&&!isStatic&&location?{lat:location.latitude,lng:location.longitude}:null} emphasizeEndpoints={true}`);
}

function surface(source) {
  // Separate local-only fix from pickup A and the driver's authenticated position.
  // Paint behind endpoints: a halo remains visible even with co-located devices.
  source=once(source,'  [routeSource]:{type:"geojson",data:routeGeometry([])},',
`  "apois-passenger-fix86":{type:"geojson",data:{type:"FeatureCollection",features:[]}},
  [routeSource]:{type:"geojson",data:routeGeometry([])},`);
  source=once(source,'  {id:"apois-map-points",type:"circle",source:markerSource,',
`  {id:"apois-passenger-halo86",type:"circle",source:"apois-passenger-fix86",paint:{"circle-radius":22,"circle-color":"#2563EB","circle-opacity":0.17,"circle-stroke-color":"#4085FF","circle-stroke-width":2}},
  {id:"apois-passenger-dot86",type:"circle",source:"apois-passenger-fix86",paint:{"circle-radius":7,"circle-color":"#2563EB","circle-stroke-width":3,"circle-stroke-color":"#FFFFFF"}},
  {id:"apois-map-points",type:"circle",source:markerSource,`);
  source=once(source,'type Props={\n center?:RegionalPoint|null;',
    'type Props={\n passengerFix86?:RegionalPoint|null;\n center?:RegionalPoint|null;');
  return once(source,' },[loaded,props.markers]);\n useEffect(()=>{\n  const map=ref.current;if(!loaded||!map)return;\n  (map.getSource(routeSource)',
` },[loaded,props.markers]);
 useEffect(()=>{
  const map=ref.current;if(!loaded||!map)return;
  const fix=props.passengerFix86;
  (map.getSource("apois-passenger-fix86") as GeoJSONSource|undefined)?.setData({type:"FeatureCollection",features:isRegionalPoint(fix)?[
   {type:"Feature",properties:{},geometry:{type:"Point",coordinates:lngLat(fix)}}
  ]:[]});
 },[loaded,props.passengerFix86?.lat,props.passengerFix86?.lng]);
 useEffect(()=>{
  const map=ref.current;if(!loaded||!map)return;
  (map.getSource(routeSource)`);
}

function rating(source) {
  source=once(source,'  onSkip:()=>void;', '  onBusy:(value:boolean)=>void;');
  source=once(source,'alreadyRated,onRated,onSkip','alreadyRated,onRated,onBusy');
  source=once(source,'  const [comment,setComment]=useState("");\n','');
  source=once(source,'  const [skipped,setSkipped]=useState(false);\n','');
  source=once(source,'  if(skipped)return null;\n','');
  source=once(source,'  if(!canRate)return null;',
`  if(!canRate||!scope)return (
    <p role="status" className="text-sm text-[#4B5563]">Avaliação indisponível. Voltando ao início…</p>
  );`);
  source=once(source,'pending.current=true;setBusy(true);','pending.current=true;onBusy(true);setBusy(true);');
  source=once(source,'_comment:comment.trim()||null','_comment:null');
  source=once(source,'if(!data?.ok||data.ride_id!==rideId)','if(data?.ok!==true||data.ride_id!==rideId)');
  source=once(source,'      if(!await verify())return;','      if(!await verify())throw Error("rating_session");');
  source=once(source,'if(live())setError(err instanceof Error?err.message:"Não foi possível enviar a avaliação.");',
    'if(live())setError("Não foi possível confirmar sua avaliação. Tente novamente.");');
  source=once(source,'if(live())setBusy(false);','if(live()){setBusy(false);onBusy(false);}');
  source=section(source,'    <section data-apois-passenger-rate-driver-v1','        {[1,2,3,4,5].map(note=>(',
`    <section data-apois-passenger-rate-driver-v1 data-apois-rating86 role="group" aria-label="Avaliar motorista" aria-busy={busy} className="space-y-2 text-[#111827]">
      <div className="flex justify-center" role="group" aria-label="Nota do motorista">
`);
  source=once(source,'flex h-12 w-12 items-center justify-center rounded-xl border border-[#E2E4E8] bg-[#FAFAFB]',
    'flex h-12 w-12 items-center justify-center rounded-xl');
  source=section(source,'      <label htmlFor="apois-client-driver-rating-comment"','      {error&&','');
  return section(source,'      <button type="button" onClick={()=>void submit()}', '    </section>',
`      <button type="button" onClick={()=>void submit()} disabled={stars===0||busy||!scope}
        className="min-h-12 w-full rounded-xl bg-[#C9141B] font-bold text-white disabled:opacity-50">
        {busy?"Enviando…":"Enviar"}
      </button>
`);
}

function ride(source) {
  source=once(source,'import { CheckCircle2, ChevronLeft, Shield, X, Search, Home, WifiOff, RefreshCw }',
    'import { ChevronLeft, Shield, X, Search, Home, WifiOff, RefreshCw }');
  source=once(source,'  const [ratingDecision,setRatingDecision]=useState(false);',
    '  const [ratingBusy86,setRatingBusy86]=useState(false);');
  source=once(source,'    resetFinishedTripUi();\n    void navigate({ to: "/inicio" });',
    '    resetFinishedTripUi();\n    void navigate({ to: "/inicio", replace: true });');
  source=section(source,'  // APOIS_CLIENT_COMPLETED_AUTORETURN_V2:', '  if (screenState === "loading"',
`  // Unrated rides wait for an explicit choice. A successful rating has its
  // own authenticated server receipt; never reload the just-cleared trip.
  const finishHomeActionRef = useRef(handleReturnHome);
  finishHomeActionRef.current = handleReturnHome;
  const canRate86=Boolean(sessionKey1012&&actionAvailability?.canRate&&ride?.passenger_rating==null);
  useEffect(() => {
    if(screenState!=="completed"||!ride?.id||ride.id!==rideId||canRate86||ratingBusy86)return;
    const timeout=window.setTimeout(()=>finishHomeActionRef.current(),3200);
    return ()=>window.clearTimeout(timeout);
  },[screenState,ride?.id,rideId,canRate86,ratingBusy86]);

`);
  source=once(source,'    const hasTotal = Number.isFinite(paidTotal) && paidTotal >= 0;',
    '    const hasTotal = (ride.final_price ?? ride.estimated_price) != null && Number.isFinite(paidTotal) && paidTotal >= 0;');
  return section(source,'      <main data-apois-completed-summary-v2', '      </main>',
`      <main data-apois-completed-summary-v2 data-apois-completed-safe-area-qa215="true" className="flex h-full min-h-0 flex-col overflow-hidden bg-[#F7F7F8] px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] text-[#111827]">
        <div data-apois-completed-scroll-region="true" className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain py-3">
          <div data-apois-completed-card86 className="relative m-auto w-full max-w-xs shrink-0 space-y-2 rounded-3xl border border-[#E2E4E8] bg-white px-3 py-4 text-center shadow-sm">
            <button type="button" onClick={handleReturnHome} disabled={ratingBusy86} aria-label="Voltar ao início"
              className="absolute right-1 top-1 grid h-12 w-12 place-items-center rounded-full text-[#414B5B] focus-visible:ring-2 focus-visible:ring-[#C9141B] disabled:opacity-50">
              <X aria-hidden="true" size={18}/>
            </button>
            <h1 className="px-9 text-base font-bold">Viagem concluída</h1>
            {hasTotal&&<p className="text-sm font-medium text-[#4B5563]">Valor da viagem: {paidTotal.toLocaleString("pt-BR", {style:"currency",currency:"BRL"})}</p>}
            <PassengerDriverRating rideId={ride.id} canRate={canRate86}
              alreadyRated={ride.passenger_rating!=null} onBusy={setRatingBusy86} onRated={handleReturnHome}/>
          </div>
        </div>
`);
}

const transforms = {
  'hooks/use-location.tsx':gps,
  'hooks/use-pickup-address.tsx':pickup,
  'routes/_authenticated.inicio.tsx':home,
  'components/map/PassengerMap.tsx':map,
  'components/maps/RegionalMapSurface.tsx':surface,
  'components/rides/active/PassengerDriverRating.tsx':rating,
  'routes/_authenticated.corrida.$rideId.tsx':ride,
};

export function passengerChanges(dir) {
  const root=resolve(dir);
  assert.equal(realpathSync(root),root);
  assert.equal(basename(root),'corridas');
  assert.equal(basename(dirname(root)),'.work');
  return Object.entries(transforms).map(([file,change])=>{
    const path=join(root,'src',file);
    const stat=lstatSync(path);
    assert.ok(stat.isFile() && stat.nlink===1 && stat.size<4*1024*1024 && realpathSync(path)===path);
    const before=readFileSync(path,'utf8').replaceAll('\r\n','\n');
    const after=change(before);
    assert.ok(after!==before,'BHO1186_PASSENGER_NO_CHANGE '+file);
    return {path,file,before,after};
  });
}

if(typeof process!=='undefined'&&process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  assert.equal(process.argv.length,3);
  const changes=passengerChanges(process.argv[2]);
  for(const {path,after} of changes)writeFileSync(path,after);
  console.log('BHO1186_PASSENGER_PICKUP_RATING_BOUND',changes.length);
}
