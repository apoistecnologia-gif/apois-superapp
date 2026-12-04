// HML-PAX-013: run after signed-review overlay, only in disposable Passenger workspace.
// Preserve GPS, auth, dispatch eligibility and pricing services. Explicit manual choice is not GPS.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
assert.ok(root.replaceAll('\\','/').endsWith('/.work/corridas'));
const read=p=>readFileSync(resolve(root,p),'utf8');
const one=(s,a,b)=>{assert.equal(s.split(a).length,2,'pickup intent anchor drift: '+a.slice(0,120));return s.replace(a,()=>b)};
const re=(s,a,b)=>{const m=[...s.matchAll(a)];assert.equal(m.length,1,'pickup intent regex drift: '+a);return s.replace(m[0][0],()=>b(m[0]))};
const changes=new Map();
function edit(p,fn){const s=read(p),t=fn(s);assert.notEqual(t,s,p);changes.set(p,t);}
edit('src/hooks/use-pickup-address.tsx',s=>{
 assert.ok(s.includes('referenceAccountRef')&&s.includes('APOIS_NATIVE_GEOCODER_RECOVERY_V1'));
 s='import {chooseManualPickup,clearPickupChoice,resolvePickup,emptyPickupChoice,type PickupPoint,type ManualPickupPoint} from "@/lib/pickup-intent";\n'+s;
 s=one(s,'interface PickupAddressContextType {','interface PickupAddressContextType {\n  effectivePickup: PickupPoint|null;\n  manualPickup: ManualPickupPoint|null;\n  pickupIntent: string;\n  selectManualPickup: (point:ManualPickupPoint&{source:string})=>void;\n  clearManualPickup: ()=>void;');
 s=one(s,'  const pickupAccount=pickupUser?.id??null;',[
 '  const pickupAccount=pickupUser?.id??null;',
 '  const [pickupChoice,setPickupChoice]=useState(emptyPickupChoice);',
 '  const {manual:manualPickup,point:effectivePickup,intent:pickupIntent}=resolvePickup(pickupChoice,pickupAccount,location);',
 '  const clearManualPickup=useCallback(()=>setPickupChoice(clearPickupChoice),[]);',
 '  const selectManualPickup=useCallback((point:ManualPickupPoint&{source:string})=>{',
 '    const validated=chooseManualPickup(emptyPickupChoice,pickupAccount,point);',
 '    setPickupChoice(previous=>({account:validated.account,revision:previous.revision+1,point:validated.point}));',
 '  },[pickupAccount]);',
 '  useEffect(()=>{setPickupChoice(previous=>previous.account&&previous.account!==pickupAccount?clearPickupChoice(previous):previous);},[pickupAccount]);'
 ].join('\n'));
 for(const [field,value] of Object.entries({address:'formattedAddress',pickupLabel:'label',pickupShortLabel:'label',pickupPlaceId:'placeId'})){
  s=one(s,'        '+field+': referenceCurrent?'+field+':null,','        '+field+': manualPickup?.'+value+'??(referenceCurrent?'+field+':null),');
 }
 s=one(s,'        isLoading,\n        status,\n        error,\n        refreshAddress,','        effectivePickup,manualPickup,pickupIntent,selectManualPickup,clearManualPickup,\n        isLoading:manualPickup?false:isLoading,\n        status:manualPickup?"success":status,\n        error:manualPickup?null:error,\n        refreshAddress,');
 return s;
});
edit('src/hooks/use-route.tsx',s=>{
 assert.ok(s.includes('APOIS_REPORT09_ROUTE_CURRENT_V1')&&s.includes('APOIS_RIDE_GPS_STABILITY_V1'));
 s=one(s,'import { useLocation } from "@/hooks/use-location";','import { usePickupAddress } from "@/hooks/use-pickup-address";\nimport {currentPickupRoute} from "@/lib/pickup-intent";');
 s=one(s,'  const { location } = useLocation();','  const {effectivePickup:location,manualPickup,pickupIntent}=usePickupAddress();\n  const livePickupIntent=useRef(pickupIntent);\n  livePickupIntent.current=pickupIntent;\n  const [routePickupIntent,setRoutePickupIntent]=useState("");');
 s=one(s,'const routeIsCurrent = Boolean(!hasUnrecoveredRouteError && route && location && destination','const routeIsCurrent = Boolean(currentPickupRoute(routePickupIntent,pickupIntent,manualPickup,route?.origin??null) && !hasUnrecoveredRouteError && route && location && destination');
 s=one(s,'    const generation=++routeGenerationRef.current;','    if(livePickupIntent.current!==pickupIntent)return;\n    const generation=++routeGenerationRef.current;');
 s=one(s,'intent: JSON.stringify([destination.latitude, destination.longitude,','intent: JSON.stringify([pickupIntent,destination.latitude, destination.longitude,');
 s=one(s,'const intent = destination ? JSON.stringify([destination.latitude, destination.longitude,','const intent = destination ? JSON.stringify([pickupIntent,destination.latitude, destination.longitude,');
 assert.equal(s.split('if (generation !== routeGenerationRef.current) return;').length,3);
 s=s.replaceAll('if (generation !== routeGenerationRef.current) return;','if (generation !== routeGenerationRef.current || livePickupIntent.current!==pickupIntent) return;');
 s=one(s,'      setRoute(newRoute);','      setRoutePickupIntent(pickupIntent);\n      setRoute(newRoute);');
 s=one(s,'  }, [location, destination, orderedStops]);','  }, [location, destination, orderedStops,pickupIntent]);');
 s=one(s,'        route,\n        status,','        route: location&&destination&&routePickupIntent===pickupIntent?route:null,\n        status,');
 return s;
});
edit('src/routes/_authenticated.buscar-destino.tsx',s=>{
 assert.ok(s.includes('APOIS_REPORT13_HISTORY_SELECTION_V1')&&s.includes('regionalCandidateRef')&&s.includes('isCartographySession'));
 s=one(s,'    stop: search["stop"] === true || search["stop"] === "true",','    stop: search["stop"] === true || search["stop"] === "true",\n    ...(search["pickup"]===true||search["pickup"]==="true"?{pickup:true as const}:{}),');
 s=one(s,'  const { stop: isStopSelection } = Route.useSearch();','  const {stop,pickup}=Route.useSearch();\n  const isPickupSelection=pickup===true;\n  const isStopSelection=stop&&!isPickupSelection;');
 s=one(s,'  const { pickupLabel } = usePickupAddress();','  const {pickupLabel,effectivePickup,selectManualPickup,clearManualPickup}=usePickupAddress();');
 s='import {offerUnmappedPoint,acceptsUnmappedPoint,canOfferUnmappedPoint,unmappedReference,UNMAPPED_LABEL,type UnmappedOffer} from "@/lib/pickup-intent";\n'+s;
 s=one(s,'  const selectionCenterRef = useRef<{ lat: number; lng: number } | null>(null);','  const selectionCenterRef = useRef<{ lat: number; lng: number } | null>(null);\n  const unmappedOfferRef=useRef<UnmappedOffer|null>(null);\n  const [unmappedOffered,setUnmappedOffered]=useState(false);');
 s=one(s,'    selectionCenterRef.current = point;','    const previous=selectionCenterRef.current;\n    if(!point||!previous||point.lat!==previous.lat||point.lng!==previous.lng){mapRequestSequenceRef.current++;unmappedOfferRef.current=null;setUnmappedOffered(false);setMapSelectionFeedback(null);}\n    selectionCenterRef.current = point;');
 s=one(s,'  const handleClose = () => {','  const handleClose = () => {\n    mapRequestSequenceRef.current++;unmappedOfferRef.current=null;setUnmappedOffered(false);');
 s=one(s,'if(!isPickingOnMap)setMapSelectionFeedback(null);','if(!isPickingOnMap){setMapSelectionFeedback(null);unmappedOfferRef.current=null;setUnmappedOffered(false);}');
 s=one(s,'const completeAddressSelection=(details: DestinationAddress): boolean => {','const completeAddressSelection=(details: DestinationAddress,confirmedOnMap=false): boolean => {');
 s=one(s,'    let historySaved=false;',[ 
 '    if(isPickupSelection){',
 '      if(!confirmedOnMap){',
 '        regionalCandidateRef.current=null;mapRequestSequenceRef.current++;',
 '        selectionCenterRef.current=null;setMapSelectionCenter(null);',
 '        setRegionalCandidateCenter({lat:details.latitude,lng:details.longitude});',
 '        setIsBottomSheetOpen(false);setIsPickingOnMap(true);return false;',
 '      }',
 '      selectManualPickup(details);handleClose();return true;',
 '    }',
 '    if(confirmedOnMap&&details.source==="map_selection"&&details.formattedAddress===UNMAPPED_LABEL){handleFinalSelection(details);return true;}',
 '    let historySaved=false;'
 ].join('\n'));
 s=one(s,'const beginSaving=(target:"home"|"briefcase"|"heart")=>{','const beginSaving=(target:"home"|"briefcase"|"heart")=>{\n    if(isPickupSelection){inputRef.current?.focus();return;}');
 s=one(s,'      // Reuse the existing authenticated reverse-geocoding service; no new provider.',`      const pickupBefore=(await cartographySupabase.auth.getSession()).data.session;
      if(!pickupBefore||!isCartographySession(pickupBefore))throw Error("geocode_authentication_required");
      const pendingOffer=unmappedOfferRef.current;
      unmappedOfferRef.current=null;setUnmappedOffered(false);
      const confirmedUnmapped=!saveTarget&&acceptsUnmappedPoint(pendingOffer,point,pickupBefore,requestId);
      // Reuse the existing authenticated reverse-geocoding service; no new provider.`.replaceAll("\\n","\n"));
 s=one(s,'const address = await geocodingService.resolvePickupAddress(point).catch','const address = confirmedUnmapped ? unmappedReference() : await geocodingService.resolvePickupAddress(point).catch');
 s=one(s,'        return fallback;\n      });','        return fallback;\n      }).catch((error:unknown)=>{if(canOfferUnmappedPoint(error,!!saveTarget))return null;throw error;});');
 s=one(s,'      const stillCurrent = selectionCenterRef.current;','      const after=(await cartographySupabase.auth.getSession()).data.session;\n      if(!after||!isCartographySession(after)||after.user.id!==pickupBefore.user.id||after.access_token!==pickupBefore.access_token)throw Error("geocode_authentication_required");\n      const stillCurrent = selectionCenterRef.current;');
 s=one(s,'      const formattedAddress = String(address.address || address.label || "").trim();',`      if(!address){
        unmappedOfferRef.current=offerUnmappedPoint(point,after,requestId);
        setUnmappedOffered(true);
        setMapSelectionFeedback("Não há endereço identificado neste ponto. Confira o marcador. Se estiver correto, confirme o ponto sem endereço. A disponibilidade de corrida será verificada separadamente.");
        return;
      }
      const formattedAddress = String(address.address || address.label || "").trim();`);
 s=one(s,'isResolvingMapSelection ? "Identificando endereço..." : isStopSelection ? "Confirmar parada" : "Confirmar destino"','isResolvingMapSelection ? "Identificando endereço..." : unmappedOffered?"Confirmar ponto sem endereço":isStopSelection ? "Confirmar parada" : "Confirmar destino"');
 s=one(s,'if (completeAddressSelection(details)) {','if (completeAddressSelection(details,true)) {');
 s=one(s,'toast.success(isStopSelection ? "Parada selecionada no mapa." : "Destino selecionado no mapa.");','toast.success(isPickupSelection?"Embarque selecionado no mapa.":isStopSelection ? "Parada selecionada no mapa." : "Destino selecionado no mapa.");');
 s=one(s,'unmappedOffered?"Confirmar ponto sem endereço":isStopSelection ? "Confirmar parada" : "Confirmar destino"','unmappedOffered?"Confirmar ponto sem endereço":isPickupSelection?"Confirmar embarque":isStopSelection ? "Confirmar parada" : "Confirmar destino"');
 s=one(s,'{isStopSelection ? "Adicionar Parada" : "Para onde vamos?"}','{isPickupSelection?"Alterar embarque":isStopSelection ? "Adicionar Parada" : "Para onde vamos?"}');
 s=one(s,'placeholder={isStopSelection ? "Onde parar?" : "Para onde vamos?"}','placeholder={isPickupSelection?"Onde deseja embarcar?":isStopSelection ? "Onde parar?" : "Para onde vamos?"}');
 s=one(s,'origin={regionalCandidateCenter??undefined}','origin={regionalCandidateCenter??(isPickupSelection&&effectivePickup?{lat:effectivePickup.latitude,lng:effectivePickup.longitude}:undefined)}');
 s=one(s,'{searchPickupDisplay(pickupLabel,searchPickupLocation.location,searchPickupLocation.isLoading,searchPickupLocation.error)}','{searchPickupDisplay(pickupLabel,effectivePickup,searchPickupLocation.isLoading,searchPickupLocation.error)}');
 s=one(s,'<details className="mb-1 rounded-lg border border-white/15 px-3 py-2 text-sm text-white">','{isPickupSelection&&<button type="button" data-apois-use-automatic-pickup="true" onClick={()=>{clearManualPickup();void searchPickupLocation.refreshLocation();handleClose();}} className="mb-2 min-h-11 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm font-bold text-[#111827]">Usar minha localização automática</button>}\n<details className="mb-1 rounded-lg border border-white/15 px-3 py-2 text-sm text-white">');
 return s;
});
edit('src/routes/_authenticated.inicio.tsx',s=>{
 s=one(s,'  const {permissionState:homePickupPermission}=useLocation();','  const {permissionState:homePickupPermission}=useLocation();\n  const {effectivePickup,manualPickup,pickupIntent,clearManualPickup}=usePickupAddress();');
 s=one(s,'<PassengerMap recenterNonce={mapRecenterNonce}','<PassengerMap recenterNonce={mapRecenterNonce} pickupRevision={pickupIntent}');
 s=one(s,'origin={location ? { lat: location.latitude, lng: location.longitude } : undefined}','origin={effectivePickup ? { lat: effectivePickup.latitude, lng: effectivePickup.longitude } : undefined}');
 s=one(s,'aria-label="Centralizar minha localização"','aria-label={manualPickup?"Centralizar embarque escolhido":"Centralizar minha localização"}');
 const at=s.indexOf('>Local de partida</span>'),start=s.lastIndexOf('<button',at),end=s.indexOf('</button>',at)+9;
 assert.ok(at>start&&end>at);
 let row=s.slice(start,end);
 row=one(row,'onClick={() => { refreshLocation(); void refreshAddress(); }}','onClick={()=>navigate({to:"/buscar-destino",search:{stop:false,pickup:true}})}');
 row=one(row,'>Local de partida</span>','>{manualPickup?"Embarque escolhido":"Local de partida · automático"}</span>');
 row=one(row,'{deviceOffline ? "Sem conexão para consultar endereço"','{manualPickup ? manualPickup.formattedAddress : deviceOffline ? "Sem conexão para consultar endereço"');
 row=one(row,'Toque para tentar novamente','Toque para alterar o embarque');
 // Physical retest 04/12: full pickup reference and one navigation action, keeping refresh/reset separate.
 row=one(row,'className="block truncate text-[15px] font-extrabold text-[#111111]"','className="block whitespace-normal break-words py-0.5 text-[15px] font-extrabold leading-tight text-[#111111]"');
 row=one(row,'className="flex min-h-[54px] w-full items-center gap-3 border-b border-[#ECEEF1] text-left"','className="flex min-h-[54px] w-full items-center gap-3 border-b border-[#ECEEF1] py-2 text-left"');
 row=one(row,'<ChevronRight size={20} className="text-[#777D85]" />','<ChevronRight size={20} className="shrink-0 text-[#777D85]" />');
 s=s.slice(0,start)+row+'\n          <div data-apois-pickup-secondary-action="true" className="flex flex-wrap items-center justify-end border-b border-[#ECEEF1]">{manualPickup?<button type="button" onClick={()=>{clearManualPickup();void refreshLocation();}} className="min-h-10 px-2 text-xs font-bold text-[#374151]">Usar minha localização</button>:<button type="button" onClick={()=>{void refreshLocation();void refreshAddress();}} className="min-h-10 px-2 text-xs font-bold text-[#374151]">Atualizar endereço</button>}</div>'+s.slice(end);
 // Shadow belongs to an actionable CTA only; the checkout gate and handler remain unchanged.
 s=one(s,'font-black shadow-[0_12px_30px_rgba(229,27,35,.24)] transition active:scale-[.99]','font-black transition enabled:active:scale-[.99]');
 s=one(s,'!deviceOffline && checkout.readiness && !routeError ? "bg-[#E51B23] text-white"','!deviceOffline && checkout.readiness && !routeError ? "bg-[#E51B23] text-white shadow-[0_6px_16px_rgba(229,27,35,.18)]"');
 assert.ok(row.includes('whitespace-normal break-words')&&!row.includes('block truncate text-[15px]'));
 assert.equal(s.split('navigate({to:"/buscar-destino",search:{stop:false,pickup:true}})').length,2,'pickup navigation duplicated');
 assert.ok(s.includes('clearManualPickup();void refreshLocation();')&&s.includes('void refreshLocation();void refreshAddress();'));
 assert.ok(s.includes('disabled={deviceOffline || !checkout.readiness || !!routeError}'),'checkout gate drift');
 return s;
});
edit('src/components/map/PassengerMap.tsx',s=>{
 s=one(s,' recenterNonce?:number;',' recenterNonce?:number;\n pickupRevision?:string;');
 s=one(s,'selectionMode=false,recenterNonce=0,onSelectionCenterChange','selectionMode=false,recenterNonce=0,pickupRevision="",onSelectionCenterChange');
 s=one(s,'const intent=JSON.stringify([selectionMode,focusPickup,isTrip,approachMode,','const intent=JSON.stringify([selectionMode,focusPickup,isTrip,approachMode,pickupRevision,');
 s=one(s,'   if(!changed)return;\n   const h=map.getContainer().clientHeight;\n   map.easeTo({center:lngLat(origin),zoom:15.5,offset:[0,-Math.min(160,h*.2)],duration:400});','   const prior=followed.current;\n   if(!changed&&prior&&Math.hypot((origin.lat-prior.p.lat)*111320,(origin.lng-prior.p.lng)*111320*Math.cos(origin.lat*Math.PI/180))<85)return;\n   homeRecenter(map,origin,15.5);followed.current={p:origin,at:Date.now()};');
 return s;
});
edit('src/hooks/rides/use-ride-request.tsx',s=>{
 assert.ok(s.includes('APOIS_REPORT09_SUBMIT_GUARD_V1')&&s.includes('APOIS_PILOT_SIGNED_RECEIPT'));
 assert.match(s,/import\s*\{\s*usePickupAddress\s*\}\s*from\s*"@\/hooks\/use-pickup-address";/);
 s=one(s,'  const { route } = useRoute();','  const { route } = useRoute();\n  const {manualPickup,pickupIntent}=usePickupAddress();\n  const pickupReviewIntentRef=useRef("");\n  const currentPickupIntentRef=useRef(pickupIntent);currentPickupIntentRef.current=pickupIntent;');
 s=one(s,'    const hasChanged =','    const hasChanged =\n      pickupReviewIntentRef.current!==pickupIntent ||');
 s=one(s,'      pilotRef.current=null;\n      legacyQuoteRef.current=null;','      pickupReviewIntentRef.current=pickupIntent;\n      pilotRef.current=null;\n      legacyQuoteRef.current=null;');
 s=one(s,'const matchesReview = latest.checkout.readiness','const matchesReview = pickupReviewIntentRef.current===pickupIntent&&currentPickupIntentRef.current===pickupIntent&&latest.checkout.readiness');
 s=one(s,'return live.checkout.readiness&&live.route===route','return pickupReviewIntentRef.current===pickupIntent&&currentPickupIntentRef.current===pickupIntent&&live.checkout.readiness&&live.route===route');
 s=re(s,/^(\s*origin_name:\s*)([^,\r\n]+),$/gm,m=>m[1]+'manualPickup?.formattedAddress??('+m[2]+'),');
 // Locate each callback's outer dependency list, independently of approved earlier ordering.
 function callbackDeps(source,startAnchor,endAnchor,extras){
  const start=source.indexOf(startAnchor),end=source.indexOf(endAnchor,start);
  assert.ok(start>=0&&end>start,'ride callback boundary drift');
  const block=source.slice(start,end),matches=[...block.matchAll(/\},\s*\[([^\]]*)\]\);/g)];
  assert.ok(matches.length>=1,'ride callback dependencies missing');
  const m=matches.at(-1);assert.ok(m[1].includes('route')&&m[1].includes('selectedCategory'),'ride dependency contract drift');
  const next=block.slice(0,m.index)+m[0].replace('[','['+extras+',')+block.slice(m.index+m[0].length);
  return source.slice(0,start)+next+source.slice(end);
 }
 s=callbackDeps(s,'  const initiateReview = useCallback','  const confirmRide = useCallback','pickupIntent');
 s=callbackDeps(s,'  const confirmRide = useCallback','  const cancelRide =','pickupIntent,manualPickup');
 return s;
});
edit('src/routes/_authenticated.corrida.$rideId.tsx',s=>{
 s='import {usePickupAddress as useTripPickupAddress} from "@/hooks/use-pickup-address";\n'+s;
 s=one(s,'  const { clearRoute } = useRoute();','  const { clearRoute } = useRoute();\n  const {clearManualPickup}=useTripPickupAddress();');
 s=one(s,'    clearDestination();\n    clearStops();\n    clearRoute();','    clearManualPickup();\n    clearDestination();\n    clearStops();\n    clearRoute();');
 return s;
});
edit('src/components/rides/RideStopsInput.tsx',s=>{
 assert.ok(s.includes('APOIS_STOPS_CONFIRM_V1'));
 s=one(s,'            Concluído','            Salvar trajeto');
 return s;
});
const helper='src/lib/pickup-intent.ts';assert.ok(!existsSync(resolve(root,helper)));
changes.set(helper,readFileSync(resolve(here,'pickup-intent.ts'),'utf8'));
for(const [p,s] of changes)writeFileSync(resolve(root,p),s,'utf8');
console.log('APOIS_GPS_FIRST_MANUAL_PICKUP_INTENT_APPLIED');
