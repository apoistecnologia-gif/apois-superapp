// Motorista-only candidate: separate offer routes from active navigation.
// No backend changes. No invented route data. No release approval.
const once=(s,a,v)=>{if(s.split(a).length!==2)throw Error("offer-map anchor "+a.slice(0,90));return s.replace(a,()=>v);};
export function offerProfile(category,vehicle){
 return category==="carros"?"auto":category==="motos"?"motorcycle":category==="envios"&&(vehicle==="auto"||vehicle==="motorcycle")?vehicle:null;
}
export function offerScope({user,ride,profile,origin,pickup,destination,stops,expires,now,connected,active,busy,currentFix,offered}){
 const point=p=>!!p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng);
 if(!user||!ride||!offered||!profile||!connected||active||busy||!currentFix||!point(origin)||!point(pickup)||!point(destination)||!Array.isArray(stops)||stops.length>3||!stops.every(point)||!Number.isFinite(now)||!Number.isFinite(expires)||expires<=now)return null;
 return JSON.stringify([user,ride,profile,Math.round(origin.lat*1000),Math.round(origin.lng*1000),pickup,destination,stops,expires]);
}
// BHO231: generic labels are not confirmed street addresses.
export function usableOfferAddress(...values){
 for(const value of values){
  if(typeof value!=="string")continue;
  const text=value.trim();
  // Reject complete generic labels and compounds consisting solely of placeholders.
  const generic=/^(?:ponto de embarque(?:(?: marcado)? no mapa)?|localiza[çc][ãa]o (?:atual|disponível)|local selecionado(?: no mapa)?|endereço (?:indisponível|não identificado(?: nesta região)?|não confirmado)|não identificado(?: nesta região)?|embarque|gps|—|-|null|undefined)(?:[. ]*)$/i;
  if(!text||generic.test(text)||text.split(/\s*(?:[—–·|]|\s-\s)\s*/u).every(part=>!part.trim()||generic.test(part.trim())))continue;
  return text;
 }
 return null;
}
// BHO232: measured straight-line separation is informational only.
export function offerPickupSeparation(origin,pickup){
 if(!origin||!pickup)return null;
 for(const p of [origin,pickup])if(!Number.isFinite(p.lat)||!Number.isFinite(p.lng)||Math.abs(p.lat)>90||Math.abs(p.lng)>180)return null;
 const rad=Math.PI/180;
 const x=Math.sin((origin.lat-pickup.lat)*rad/2)**2+Math.cos(origin.lat*rad)*Math.cos(pickup.lat*rad)*Math.sin((origin.lng-pickup.lng)*rad/2)**2;
 const meters=12742017.6*Math.asin(Math.sqrt(Math.min(1,Math.max(0,x))));
 return Number.isFinite(meters)?meters:null;
}
// BHO328: presentation only; existing GPS age and accuracy policy remains authoritative.
export function offerPickupPresentation(separation,leg,online,profile,routeKey,routeError){
 if(!online)return {metric:"—",status:"Sem conexão"};
 const near=separation!==null&&Number.isFinite(separation)&&separation>=0&&separation<=25;
 if(leg&&(!near||leg.km>0.025||leg.minutes>1))return {metric:leg.minutes+" min · "+(leg.km<0.1?Math.round(leg.km*1000)+" m":leg.km.toFixed(1)+" km"),status:"Estimativa pela rota viária"};
 if(near)return {metric:"Embarque próximo",status:leg?"GPS · rota viária curta; confira o ponto":!profile?"GPS · confirme o veículo":routeKey&&routeError===routeKey?"GPS · rota indisponível; confira o ponto":separation===0?"GPS · pontos coincidentes; confira o ponto":"GPS · proximidade aproximada; confira o ponto"};
 return {metric:"—",status:!profile?"Confirme o veículo":!routeKey?"Aguardando GPS preciso":routeError===routeKey?"Rota indisponível · ponto marcado no mapa":"Calculando rota de embarque…"};
}
export function patchOfferMap(route,surface,adapter){
 const state=[
 '  // APOIS_DRIVER_OFFER_MAP_V1: independent preview, never active navigation.',
 '  const [offerBusy,setOfferBusy]=useState<string|null>(null);',
 '  const [offerNetwork,setOfferNetwork]=useState(()=>({online:typeof navigator!=="undefined"&&navigator.onLine,epoch:0}));',
 '  useEffect(()=>{const refresh=()=>{const online=navigator.onLine&&document.visibilityState!=="hidden";setOfferNetwork(prev=>prev.online===online?prev:{online,epoch:prev.epoch+1});};refresh();window.addEventListener("online",refresh);window.addEventListener("offline",refresh);document.addEventListener("visibilitychange",refresh);return()=>{window.removeEventListener("online",refresh);window.removeEventListener("offline",refresh);document.removeEventListener("visibilitychange",refresh);};},[]);',
 '  const [,setOfferClock]=useState(0);',
 '  useEffect(()=>{if(!incoming?.id)return;const id=window.setInterval(()=>setOfferClock(n=>n+1),1000);return()=>window.clearInterval(id);},[incoming?.id]);',
 '  const offerNow=Date.now();',
 '  const offerProfile= incoming?.category==="carros"?"auto":incoming?.category==="motos"?"motorcycle":incoming?.category==="envios"&&enviosVehicle?.rideId===incoming.id&&enviosVehicle.userId===userId?enviosVehicle.profile:null;',
 '  const offerPickup=incoming?{lat:incoming.origin_lat,lng:incoming.origin_lng}:null;',
 '  const offerDestination=incoming?{lat:incoming.destination_lat,lng:incoming.destination_lng}:null;',
 '  const offerStops=orderedDriverStops(incoming?.intermediates);',
 '  const offerDeadline=incoming?offerDeadlineMs(incoming)??NaN:NaN;',
 '  const offerLive=!!incoming&&!active&&!ratingRide&&!!userId&&isOffered(incoming,userId)&&offerDeadline>offerNow&&computeOfferCountdown(incoming)>0&&offerBusy!==incoming.id;',
 '  const offerMapKey=offerLive&&incoming&&isRegionalPoint(offerPickup)&&isRegionalPoint(offerDestination)?JSON.stringify([userId,incoming.id,offerPickup,offerDestination,offerStops,offerDeadline]):null;',
 '  const offerTripKey=offerMapKey&&offerProfile&&offerNetwork.online&&offerStops&&offerStops.every(isRegionalPoint)?JSON.stringify([offerMapKey,offerProfile,offerNetwork.epoch]):null;',
 '  const offerPickupBaseKey=offerTripKey&&isRegionalPoint(position)&&roadFixIsCurrent(position,roadFix,offerNow)?JSON.stringify([offerTripKey,Math.round(position.lat*1000),Math.round(position.lng*1000)]):null;',
 '  const pickupSeparation=offerLive&&offerNetwork.online&&isRegionalPoint(position)&&isRegionalPoint(offerPickup)&&roadFixIsCurrent(position,roadFix,offerNow)?driverOfferSeparation(position,offerPickup):null;',
 '  const pickupCoincident=pickupSeparation===0;',
 '  const pickupNear=pickupSeparation!==null&&pickupSeparation<=25;',
 '  const offerPickupKey=!pickupCoincident&&offerPickupBaseKey?JSON.stringify([offerPickupBaseKey,pickupNear]):null;',
 '  type OfferLeg={points:LatLng[];km:number;minutes:number};',
 '  const [pickupPreview,setPickupPreview]=useState<{key:string;leg:OfferLeg}|null>(null);',
 '  const [tripPreview,setTripPreview]=useState<{key:string;leg:OfferLeg}|null>(null);',
 '  const [offerPickupError,setOfferPickupError]=useState<string|null>(null);',
 '  const [offerTripError,setOfferTripError]=useState<string|null>(null);',
 '  const originalPickupLabel=chooseDriverOfferAddress(incoming?.pickup_label,incoming?.origin_name,incoming?.pickup_short_label);',
 '  const offerAddressKey=offerMapKey&&offerNetwork.online&&!originalPickupLabel?JSON.stringify([offerMapKey,offerNetwork.epoch]):null;',
 '  const [offerAddress,setOfferAddress]=useState<{key:string;label:string}|null>(null);',
 '  const [offerAddressError,setOfferAddressError]=useState<string|null>(null);',
 '  const offerAddressRef=useRef<string|null>(null);offerAddressRef.current=offerAddressKey;',
 '  useEffect(()=>{setOfferAddress(null);setOfferAddressError(null);if(!offerAddressKey||!offerPickup||!userId)return;',
 '    const key=offerAddressKey,controller=new AbortController();let disposed=false;const timeout=window.setTimeout(()=>controller.abort(),Math.max(0,offerDeadline-Date.now()));',
 '    const lookup=createDriverOfferReverse({origin:DRIVER_OFFER_MAPS_ORIGIN,version:3,session:async()=>{const {data,error}=await supabase.auth.getSession();return error?null:data.session;}});',
 '    void lookup(offerPickup,controller.signal,userId).then(result=>{if(disposed||controller.signal.aborted||offerAddressRef.current!==key||Date.now()>=offerDeadline)return;if(!("referenceKind" in result))return;const locality=result.referenceKind==="rural_locality"?"Próximo à localidade ":"";setOfferAddress({key,label:locality+result.label+" · "+result.city+"/"+result.uf+" (referência aproximada)"});}).catch(()=>{if(!disposed&&!controller.signal.aborted&&offerAddressRef.current===key)setOfferAddressError(key);});',
 '    return()=>{disposed=true;controller.abort();window.clearTimeout(timeout);};',
 '  },[offerAddressKey]);',
 '  const pickupDisplay=originalPickupLabel||(offerAddressKey&&offerAddress?.key===offerAddressKey?offerAddress.label:offerAddressKey&&offerAddressError!==offerAddressKey?"Buscando referência de embarque…":"Ponto de embarque marcado no mapa · endereço não confirmado");',
 '  const offerKeysRef=useRef<{pickup:string|null;trip:string|null}>({pickup:null,trip:null});offerKeysRef.current={pickup:offerPickupKey,trip:offerTripKey};',
 '  const visiblePickup=offerPickupKey&&pickupPreview?.key===offerPickupKey?pickupPreview.leg:null;',
 '  const visibleTrip=offerTripKey&&tripPreview?.key===offerTripKey?tripPreview.leg:null;',
 '  const visibleOffer=useMemo(()=>visiblePickup||visibleTrip?{pickup:visiblePickup,trip:visibleTrip}:null,[visiblePickup,visibleTrip]);',
 '  function convertOfferLeg(r:Awaited<ReturnType<typeof computeDriverRoute>>):OfferLeg{const points=decodeOfferRoute(r.encodedPolyline);if(points.length>20000||!points.every(isRegionalPoint))throw Error("offer route geometry");return {points,km:r.distanceMeters/1000,minutes:Math.max(1,Math.ceil(r.durationSeconds/60))};}',
 '  useEffect(()=>{',
 '    setTripPreview(null);setOfferTripError(null);if(!offerTripKey||!offerProfile||!offerPickup||!offerDestination||!offerStops)return;',
 '    const controller=new AbortController(),key=offerTripKey;let disposed=false;',
 '    const deadlineTimer=window.setTimeout(()=>controller.abort(),Math.max(0,offerDeadline-Date.now()));',
 '    const profile=offerProfile==="motorcycle"?{navigationProfile:"motorcycle" as const}:{};',
 '    void computeDriverRoute({data:{origin:offerPickup,destination:offerDestination,stops:offerStops,...profile},signal:controller.signal}).then(r=>{',
 '      if(disposed||controller.signal.aborted||offerKeysRef.current.trip!==key||Date.now()>=offerDeadline||!navigator.onLine||document.visibilityState==="hidden")return;',
 '      setTripPreview({key,leg:convertOfferLeg(r)});',
 '    }).catch(()=>{if(!disposed&&!controller.signal.aborted&&offerKeysRef.current.trip===key){setTripPreview(null);setOfferTripError(key);}});',
 '    return()=>{disposed=true;controller.abort();window.clearTimeout(deadlineTimer);};',
 '  },[offerTripKey]);',
 '  useEffect(()=>{',
 '    setPickupPreview(null);setOfferPickupError(null);if(!offerPickupKey||!offerProfile||!position||!offerPickup)return;',
 '    const controller=new AbortController(),key=offerPickupKey;let disposed=false;',
 '    const deadlineTimer=window.setTimeout(()=>controller.abort(),Math.max(0,offerDeadline-Date.now()));',
 '    const profile=offerProfile==="motorcycle"?{navigationProfile:"motorcycle" as const}:{};',
 '    let retry:number|undefined;let attempts=0;',
 '    const live=()=>!disposed&&!controller.signal.aborted&&offerKeysRef.current.pickup===key&&Date.now()<offerDeadline&&navigator.onLine&&document.visibilityState!=="hidden"&&roadFixIsCurrent(positionRef.current,roadFixRef.current,Date.now());',
 '    const attempt=()=>{if(!live()||!positionRef.current)return;const current=positionRef.current;const origin={lat:current.lat,lng:current.lng};const separation=driverOfferSeparation(origin,offerPickup);if(separation===null||separation===0)return;attempts++;',
 '      void computeDriverRoute({data:{origin,destination:offerPickup,...profile},signal:controller.signal}).then(r=>{',
 '        if(!live())return;setPickupPreview({key,leg:convertOfferLeg(r)});setOfferPickupError(null);',
 '      }).catch(()=>{if(!live())return;if(attempts<3&&offerDeadline-Date.now()>1500){retry=window.setTimeout(attempt,800*attempts);}else{setPickupPreview(null);setOfferPickupError(key);}});',
 '    };',
 '    const start=window.setTimeout(attempt,0);',
 '    return()=>{disposed=true;controller.abort();window.clearTimeout(deadlineTimer);window.clearTimeout(start);if(retry!==undefined)window.clearTimeout(retry);};',
 '  },[offerPickupKey]);',
 '  const {status:pickupStatus,metric:pickupMetric}=driverOfferPickupPresentation(pickupSeparation,visiblePickup,offerNetwork.online,offerProfile,offerPickupKey,offerPickupError);',
 '  const tripStatus=visibleTrip?"Estimativa pela rota viária":!offerNetwork.online?"Sem conexão":!offerProfile?"Confirme o veículo":!offerTripKey||offerTripError===offerTripKey?"Rota de viagem indisponível":"Calculando rota de viagem…";',
 '  const offerManualCamera=useRef<{key:string;manual:boolean}|null>(null);',
 '  useEffect(()=>{if(!offerMapKey){offerManualCamera.current=null;return;}const map=mapRef.current;if(!map)return;if(offerManualCamera.current?.key!==offerMapKey)offerManualCamera.current={key:offerMapKey,manual:false};',
 '    const drag=()=>{if(offerManualCamera.current?.key===offerMapKey)offerManualCamera.current.manual=true;};const zoom=(e:{originalEvent?:unknown})=>{if(e.originalEvent)drag();};',
 '    const fit=()=>{if(offerManualCamera.current?.manual||!offerMapKey)return;const bounds=regionalBounds([position,offerPickup,offerDestination,...(offerStops??[]),...(visibleOffer?.pickup?.points??[]),...(visibleOffer?.trip?.points??[])]);if(!bounds)return;',
 '      const el=map.getContainer(),card=document.querySelector("[data-apois-driver-offer-card-v2] > section");const bottom=card?Math.max(0,el.getBoundingClientRect().bottom-card.getBoundingClientRect().top)+12:Math.round(el.clientHeight*.45);',
 '      map.fitBounds(bounds,{padding:boundedPadding(el.clientWidth,el.clientHeight,{top:24,right:24,bottom,left:24}),bearing:0,pitch:0,maxZoom:16,duration:350});};',
 '    map.on("dragstart",drag);map.on("zoomstart",zoom);map.on("rotatestart",zoom);fit();const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(fit):null;const card=document.querySelector("[data-apois-driver-offer-card-v2] > section");if(card)observer?.observe(card);observer?.observe(map.getContainer());',
 '    return()=>{observer?.disconnect();map.off("dragstart",drag);map.off("zoomstart",zoom);map.off("rotatestart",zoom);};',
 '  },[offerMapKey,mapReadyNonce,visibleOffer]);'
 ].join("\n");
 route=once(route,'  const regionalDriverMarkers=useMemo(()=>{',state+'\n  const regionalDriverMarkers=useMemo(()=>{');
 route='import {createReverseClient as createDriverOfferReverse,ORIGIN as DRIVER_OFFER_MAPS_ORIGIN} from "@/lib/driver-offer-reverse";\nimport {chooseDriverOfferAddress,driverOfferSeparation,driverOfferPickupPresentation} from "@/lib/driver-offer-address";\nimport {decodeRegionalRoute as decodeOfferRoute} from "@/lib/hml-regional-route-client";\nimport {deadlineMs as offerDeadlineMs} from "@/lib/offer-deadline.mjs";\n'+route;
 route=once(route,'    return points;\n  },[position,online,showDemandZones,demandZones,active,roadGuidance]);','    if(offerMapKey&&isRegionalPoint(offerPickup)&&isRegionalPoint(offerDestination)){points.push({...offerPickup,kind:"pickup"},{...offerDestination,kind:"destination"});(offerStops??[]).forEach((p,i)=>{if(isRegionalPoint(p))points.push({...p,kind:"stop",order:i+1});});}\n    return points;\n  },[position,online,showDemandZones,demandZones,active,roadGuidance,offerMapKey]);');
 route=once(route,'markers={regionalDriverMarkers}','markers={regionalDriverMarkers} offerPickupRoute={visibleOffer?.pickup?.points} offerTripRoute={visibleOffer?.trip?.points}');
 route=once(route,'<IncomingOffer key={incoming.id}','<IncomingOffer key={incoming.id} offerRoad={visibleOffer} pickupDisplay={pickupDisplay} pickupMetric={pickupMetric} pickupStatus={pickupStatus} tripStatus={tripStatus} offerVehicle={offerProfile} onOfferVehicle={profile=>{if(userId&&incomingRef.current?.id===incoming.id&&incomingRef.current?.category==="envios"&&computeOfferCountdown(incomingRef.current)>0){setEnviosVehicle({userId,rideId:incoming.id,profile});}}} onOfferBusy={busy=>setOfferBusy(previous=>busy?incoming.id:previous===incoming.id?null:previous)}');
 route=once(route,'function IncomingOffer({','function IncomingOffer({\n  offerRoad,pickupDisplay,pickupMetric,pickupStatus,tripStatus,offerVehicle,onOfferVehicle,onOfferBusy,');
 const sig=route.indexOf('function IncomingOffer('),sigEnd=route.indexOf('}) {',sig);
 if(sigEnd<0)throw Error("offer signature");
 route=route.slice(0,sigEnd)+'  pickupDisplay:string;pickupMetric:string;pickupStatus:string;tripStatus:string;\n  offerRoad:{pickup:{km:number;minutes:number}|null;trip:{km:number;minutes:number}|null}|null;\n  offerVehicle:"auto"|"motorcycle"|null;\n  onOfferVehicle:(profile:"auto"|"motorcycle")=>void;\n  onOfferBusy:(busy:boolean)=>void;\n'+route.slice(sigEnd);
 route=once(route,'offerActionLock.current=true;setOfferActionBusy(true);','offerActionLock.current=true;setOfferActionBusy(true);onOfferBusy(true);');
 route=once(route,'finally{offerActionLock.current=false;setOfferActionBusy(false);}','finally{offerActionLock.current=false;setOfferActionBusy(false);onOfferBusy(false);}');
 route=once(route,'<div data-apois-qa290-offer-routes className="space-y-1 py-2">','{ride.category==="envios"&&<div className="py-1"><p className="text-[11px] text-[#475569]">Com o veículo parado, confirme o veículo do envio.</p><div className="flex gap-2">{(["auto","motorcycle"] as const).map(profile=><button key={profile} type="button" aria-pressed={offerVehicle===profile} disabled={offerActionBusy||countdown<=0} className={offerVehicle===profile?"min-h-11 flex-1 rounded-lg border border-[#B91C1C] bg-[#FEE2E2] font-semibold text-[#B91C1C]":"min-h-11 flex-1 rounded-lg border border-[#CBD5E1]"} onClick={()=>onOfferVehicle(profile)}>{profile==="auto"?"Carro":"Moto"}</button>)}</div></div>}\n          <div data-apois-qa290-offer-routes className="space-y-1 py-2">');
 route=once(route,'{pickupMin!=null?pickupMin+" min":"—"} · {pickupKm!=null?pickupKm.toFixed(1)+" km":"—"}','{pickupMetric}');
 route=once(route,'Estimativa aproximada até embarque','{pickupStatus}');
 route=once(route,'{ride.duration_min!=null&&Number.isFinite(Number(ride.duration_min))?Math.round(Number(ride.duration_min))+" min":"—"} · {ride.distance_km!=null&&Number.isFinite(Number(ride.distance_km))?Number(ride.distance_km).toFixed(1)+" km":"—"}','{offerRoad?.trip?offerRoad.trip.minutes+" min":"—"} · {offerRoad?.trip?offerRoad.trip.km.toFixed(1)+" km":"—"}');
 route=once(route,'{ride.pickup_label||ride.origin_name||"Endereço indisponível"}','{pickupDisplay}');
 route=once(route,'<p className="break-words text-xs text-[#475569]">{ride.destination_name','<p className="text-[10px] text-[#64748B]">{tripStatus}</p><p className="break-words text-xs text-[#475569]">{ride.destination_name');
 // Separate GeoJSON sources and layers, never write to active route.
 surface=once(surface,'[routeSource]:{type:"geojson",data:routeGeometry([])},','[routeSource]:{type:"geojson",data:routeGeometry([])},"apois-offer-pickup":{type:"geojson",data:routeGeometry([])},"apois-offer-trip":{type:"geojson",data:routeGeometry([])},');
 const layer='  {id:"apois-route-halo",';
 surface=once(surface,layer,'  {id:"apois-offer-pickup-line",type:"line",source:"apois-offer-pickup",layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#475569","line-width":5,"line-dasharray":[2,1]}},\n  {id:"apois-offer-trip-line",type:"line",source:"apois-offer-trip",layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#B91C1C","line-width":6}},\n'+layer);
 surface=once(surface,'route?:readonly RegionalPoint[];','route?:readonly RegionalPoint[];offerPickupRoute?:readonly RegionalPoint[];offerTripRoute?:readonly RegionalPoint[];');
 surface=once(surface,' },[loaded,props.markers,props.route]);','  (map.getSource("apois-offer-pickup") as GeoJSONSource|undefined)?.setData(routeGeometry(props.offerPickupRoute));\n  (map.getSource("apois-offer-trip") as GeoJSONSource|undefined)?.setData(routeGeometry(props.offerTripRoute));\n },[loaded,props.markers,props.route,props.offerPickupRoute,props.offerTripRoute]);');
 adapter=once(adapter,'{data}:{data:RegionalRouteRequest}','{data,signal}:{data:RegionalRouteRequest;signal?:AbortSignal}');
 adapter=once(adapter,'await client(data);','await client(data,signal);');
 return {route,surface,adapter};
}
