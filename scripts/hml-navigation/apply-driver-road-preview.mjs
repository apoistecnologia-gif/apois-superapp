// Restore ONLY a road preview in the generated Motorista; Ferrostar remains the sole turn-by-turn owner.
// Keep old recovery component disabled. No backend mutations, fare changes or Entregador edits.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url));
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'driver road preview anchor '+a);return s.replace(a,()=>b);};
// Web preview only; same age/accuracy budget as native GPS gate. Never renew age on render.
export const roadFixIsCurrent=(position,fix,now)=>!!position&&!!fix&&Number.isFinite(now)&&Number.isFinite(fix.at)&&fix.at>0&&now>=fix.at&&now-fix.at<15000&&Number.isFinite(fix.accuracy)&&fix.accuracy>=0&&fix.accuracy<=35&&Number.isFinite(position.lat)&&Number.isFinite(position.lng)&&position.lat===fix.lat&&position.lng===fix.lng;
// BHO8: keep the existing single MapLibre instance and ride actions.
export function patchDriverNavigationViewport(s){
 const root='data-apois-fullscreen-navigation={active?"true":undefined}';
 s=once(s,root,root+' data-apois-navigation-viewport-v2={active?"true":undefined} style={active?{position:"fixed",inset:0,width:"100%",height:"auto",maxWidth:"none",maxHeight:"none",margin:0}:undefined}');
 const start=s.indexOf(root),map=s.indexOf('<div className="absolute inset-0">',start);
 assert.ok(map>start&&map-start<1500,'BHO8 map layer anchor');
 const mapTag='<div className="absolute inset-0">';
 s=s.slice(0,map)+s.slice(map).replace(mapTag,'<div data-apois-navigation-map-layer="true" className="absolute inset-0" style={{position:"absolute",inset:0,width:"100%",height:"100%",minHeight:0}}>');
 for(const marker of ['data-apois-pickup-bottom-v4','data-apois-trip-bottom-v6']){
  assert.equal(s.split(marker).length,2,'BHO8 footer '+marker);
  const at=s.indexOf(marker),from=s.lastIndexOf('<div',at),to=s.indexOf('>',at);
  assert.ok(from>=0&&to>at&&to-at<1500,'BHO8 footer bounds');
  let tag=s.slice(from,to);
  tag=once(tag,'style={{ paddingBottom: "max(52px, env(safe-area-inset-bottom))" }}','data-apois-navigation-floating-controls="true" style={{position:"absolute",left:"max(8px, env(safe-area-inset-left))",right:"max(8px, env(safe-area-inset-right))",bottom:"max(8px, env(safe-area-inset-bottom))",paddingBottom:0,borderRadius:18,maxHeight:"50%",overflowY:"auto",overscrollBehavior:"contain"}}');
  s=s.slice(0,from)+tag+s.slice(to);
 }
 const trip=s.indexOf('data-apois-trip-bottom-v6'),rest=s.slice(trip);
 const address=/<span className="truncate">\s*\{ride\.destination_name\s*\|\|\s*"Destino"\}\s*<\/span>/g;
 assert.equal([...rest.matchAll(address)].length,1,'BHO8 destination address');
 s=s.slice(0,trip)+rest.replace(address,'<span data-apois-navigation-destination="true" className="min-w-0" title={ride.destination_name || "Destino"} style={{whiteSpace:"normal",overflowWrap:"anywhere",display:"-webkit-box",WebkitBoxOrient:"vertical",WebkitLineClamp:2,overflow:"hidden"}}>{ride.destination_name || "Destino"}</span>');
 return s;
}

export function patchDriverRoadPreview(s){
 assert.ok(s.includes('APOIS_QA239_EXTERNAL_ROUTES_ONLY_V1')&&s.includes('APOIS_PARTNER_QA242_GPS_DISTANCE_HUD_V1'));
 assert.ok(!s.includes('APOIS_DRIVER_REGIONAL_ROAD_PREVIEW_V1'));
 s=once(s,'import { computeDriverRoute } from "@/lib/driverRoutes.mobile";','import {computeRegionalDriverPreview as computeDriverRoute,roadDeviation,type RoadDeviation} from "@/lib/driver-road-preview";\nimport {buildGuidanceRoute,guidanceAtPosition,guidanceVoiceCue,instructionGlyph,finishProximity,remainingRoadMetrics,orderedDriverStops,parseDriverStopProgress,nextDriverStopTarget,stopGuidance,normalFinishStopsComplete,type DriverGuidance,type GuidanceRoute} from "@/lib/driver-road-guidance";');

 // Navigation preview uses actual browser GPS acquisition metadata, not the presence state.
 const positionAnchor="  const [position, setPosition] = useState<(LatLng & { heading?: number | null; speed?: number | null }) | null>(null);";
 s=once(s,positionAnchor,positionAnchor+'\n'+[
 '  type RoadFix={lat:number;lng:number;at:number;accuracy:number};',
 '  const roadFixIsCurrent:(position:{lat:number;lng:number}|null,fix:RoadFix|null,now:number)=>boolean='+roadFixIsCurrent.toString()+';',
 '  const [roadFix,setRoadFix]=useState<RoadFix|null>(null);',
 '  const roadFixRef=useRef<RoadFix|null>(null);',
 '  const recordRoadFix=useCallback((p:{coords:{latitude:number;longitude:number;accuracy:number};timestamp:number}|null)=>{',
 '    const next=p?{lat:p.coords.latitude,lng:p.coords.longitude,at:p.timestamp,accuracy:p.coords.accuracy}:null;',
 '    if(next&&roadFixRef.current&&next.at<roadFixRef.current.at)return;',
 '    roadFixRef.current=next;setRoadFix(next);',
 '  },[]);'
 ].join('\n'));
 const gpsStart=s.indexOf('  // ===== GPS ====='),gpsEnd=s.indexOf('  // realtime: ofertas',gpsStart);
 assert.ok(gpsStart>=0&&gpsEnd>gpsStart,'GPS scope anchors');
 let gps=s.slice(gpsStart,gpsEnd);
 // QA219 has already replaced the original browser watcher with native and web
 // callbacks feeding applyCoords. Preserve its lifecycle checks and actual timestamps.
 const record=(p)=>'recordRoadFix('+p+');';
 const nativeWatch=/if\s*\(nativePosition\?\.coords\)\s*applyCoords\(nativePosition\.coords\);/g;
 assert.equal([...gps.matchAll(nativeWatch)].length,1,'native GPS watch callback');
 gps=gps.replace(nativeWatch,'if (nativePosition?.coords&&!watchStopRequestedRef.current) { '+record('nativePosition')+' applyCoords(nativePosition.coords); }');
 const webWatch=/\(webPosition\)\s*=>\s*applyCoords\(webPosition\.coords\)/g;
 assert.equal([...gps.matchAll(webWatch)].length,1,'browser GPS watch callback');
 gps=gps.replace(webWatch,'(webPosition) => { if (!watchStopRequestedRef.current) { '+record('webPosition')+' applyCoords(webPosition.coords); } }');
 const browserManual=/(\s+)(const lat = pos\.coords\.latitude, lng = pos\.coords\.longitude;)/g;
 assert.equal([...gps.matchAll(browserManual)].length,1,'manual GPS callback');
 gps=gps.replace(browserManual,(_,space,line)=>space+record('pos')+space+line);
 gps=once(gps,'      const rawLat = pos.coords.latitude, rawLng = pos.coords.longitude;','      '+record('pos')+'\n      const rawLat = pos.coords.latitude, rawLng = pos.coords.longitude;');
 const nativeOneShot=/(\s+)(const coords = nativePosition\.coords;)/g;
 assert.equal([...gps.matchAll(nativeOneShot)].length,2,'native start/resume acquisitions');
 gps=gps.replace(nativeOneShot,(_,space,line)=>space+record('nativePosition')+space+line);
 gps=once(gps,'    watchStopRequestedRef.current = true;','    watchStopRequestedRef.current = true;\n    '+record('null'));
 gps=once(gps,'          if (error) {\n            if (import.meta.env.DEV) console.warn("[APOIS MOTORISTA] watch GPS nativo:", error);','          if (error) {\n            if(!watchStopRequestedRef.current)recordRoadFix(null);\n            if (import.meta.env.DEV) console.warn("[APOIS MOTORISTA] watch GPS nativo:", error);');
 gps=once(gps,'(error) => { if (import.meta.env.DEV) console.warn("[APOIS MOTORISTA] watch GPS web:", error.message); }','(error) => { if(!watchStopRequestedRef.current)recordRoadFix(null); if (import.meta.env.DEV) console.warn("[APOIS MOTORISTA] watch GPS web:", error.message); }');
 gps=once(gps,'        if (import.meta.env.DEV) console.warn("[APOIS MOTORISTA] GPS erro:", err.code, err.message);','        recordRoadFix(null);\n        if (import.meta.env.DEV) console.warn("[APOIS MOTORISTA] GPS erro:", err.code, err.message);');
 gps=once(gps,'    const finalFail = (err: GeolocationPositionError) => {','    const finalFail = (err: GeolocationPositionError) => {\n      recordRoadFix(null);');
 gps=once(gps,'      setPosition({ lat, lng, heading, speed });','      if(isTest)recordRoadFix(null);\n      setPosition({ lat, lng, heading, speed });');
 gps=once(gps,'    const lng = TEST_DRIVER_LOCATION.lng;','    const lng = TEST_DRIVER_LOCATION.lng;\n    recordRoadFix(null);');
 // Explicit QA280 recovery can supply a valid fix after server ACK; the original
 // acquisition timestamp is retained, even if the ACK takes longer than the budget.
 gps=once(gps,'      setPosition({lat:coords.latitude,lng:coords.longitude,','      recordRoadFix(fix);\n      setPosition({lat:coords.latitude,lng:coords.longitude,');
 s=s.slice(0,gpsStart)+gps+s.slice(gpsEnd);
 // Bind preview display and camera to the exact target, not merely ride/status.
 s=once(s,"  const activeRouteKey = active ? `${active.id}-${active.status}` : null;","  const roadPreviewKey=useRef<string|null>(null);\n  const [guidanceRoute,setGuidanceRoute]=useState<{key:string;value:GuidanceRoute|null}|null>(null);\n  const activeRouteKey = active ? `${active.id}-${active.status}` : null;");
 s=once(s,"  const cameraPolyline = activeRouteKey && lastFitKeyRef.current === activeRouteKey ? polyline : EMPTY_ROUTE;","  const previewTargetKey=activeRouteKey&&active&&active.category===\"carros\"&&\n    [\"motorista_a_caminho\",\"motorista_chegou\",\"em_viagem\"].includes(active.status)&&\n    isRegionalPoint(activeNavigationDestination)&&roadFixIsCurrent(position,roadFix,Date.now())&&typeof navigator!==\"undefined\"&&navigator.onLine\n    ?activeRouteKey+\":\"+activeNavigationDestination.lat+\":\"+activeNavigationDestination.lng+\":\"+(stopIndex??\"final\"):null;\n  const previewTargetRef=useRef<string|null>(null);previewTargetRef.current=previewTargetKey;\n  const cameraPolyline = previewTargetKey && roadPreviewKey.current===previewTargetKey && lastFitKeyRef.current===activeRouteKey ? polyline : EMPTY_ROUTE;\n  const roadGuidance=stopGuidance(previewTargetKey&&roadPreviewKey.current===previewTargetKey&&guidanceRoute?.key===previewTargetKey&&roadFixIsCurrent(position,roadFix,Date.now())?guidanceAtPosition(guidanceRoute.value,position,roadFix!.accuracy):null,stopIndex);\n  const remainingRoad=remainingRoadMetrics(roadGuidance,legKm,etaSeconds);");
 // BHO15: use persistent server progress for intermediate destinations. Until
 // the compatible RPC is deployed, a multi-stop trip has no fabricated target.
 s=once(s,'  const activeNavigationDestination = useMemo(() => {',[
 '  const stopPlan=orderedDriverStops(active?.intermediates);',
 '  const stopProgressKey=active?.status==="em_viagem"&&stopPlan&&stopPlan.length?JSON.stringify([active.id,stopPlan]):null;',
 '  const [stopProgress,setStopProgress]=useState<{key:string;completed:number}|null>(null);',
 '  const [stopConfirming,setStopConfirming]=useState(false);',
 '  const stopEpoch=useRef(0),stopBusy=useRef(false);',
 '  const stopCompleted=stopProgressKey&&stopProgress?.key===stopProgressKey?stopProgress.completed:null;',
 '  const stopIndex=stopCompleted!==null&&stopPlan&&stopCompleted<stopPlan.length?stopCompleted:null;',
 '  async function callStopProgress(rideId:string,plan:{lat:number;lng:number}[],index?:number){',
 '    const rpc=supabase.rpc.bind(supabase) as unknown as (name:string,args:Record<string,unknown>)=>Promise<{data:unknown;error:{message?:string}|null}>;',
 '    const result=await rpc(index===undefined?"driver_ride_stop_progress":"driver_confirm_ride_stop",index===undefined?{_ride_id:rideId}:{_ride_id:rideId,_stop_index:index});',
 '    if(result.error)throw Error(result.error.message||"stop_progress_unavailable");',
 '    const completed=parseDriverStopProgress(result.data,rideId,plan);',
 '    if(completed===null)throw Error("stop_progress_invalid");return completed;',
 '  }',
 '  useEffect(()=>{',
 '    const epoch=++stopEpoch.current;stopBusy.current=false;setStopConfirming(false);',
 '    if(!stopProgressKey||!active||!stopPlan?.length)return;',
 '    const rideId=active.id,key=stopProgressKey,plan=stopPlan;',
 '    let disposed=false;let reading=false;',
 '    const refresh=async()=>{',
 '      if(disposed||reading||stopBusy.current||!navigator.onLine||document.visibilityState==="hidden")return;',
 '      reading=true;try{const completed=await callStopProgress(rideId,plan);',
 '        if(!disposed&&stopEpoch.current===epoch)setStopProgress(previous=>({key,completed:previous?.key===key?Math.max(previous.completed,completed):completed}));',
 '      }catch{if(!disposed&&stopEpoch.current===epoch&&!stopBusy.current)setStopProgress(previous=>previous?.key===key?null:previous);}',
 '      finally{reading=false;}',
 '    };',
 '    void refresh();const timer=window.setInterval(()=>void refresh(),10000);',
 '    window.addEventListener("online",refresh);document.addEventListener("visibilitychange",refresh);',
 '    return()=>{disposed=true;window.clearInterval(timer);window.removeEventListener("online",refresh);document.removeEventListener("visibilitychange",refresh);};',
 '  },[stopProgressKey]);',
 '  async function confirmCurrentStop(){',
 '    if(stopBusy.current||!active||!stopProgressKey||!stopPlan||stopIndex===null||activeRef.current?.id!==active.id||activeRef.current?.status!=="em_viagem")return;',
 '    if(finishProximity(positionRef.current,roadFixRef.current,stopPlan[stopIndex]!,Date.now())!=="near"){toast.message("Aproxime-se da parada antes de confirmar.");return;}',
 '    if(!window.confirm("Você já parou em segurança e o passageiro concluiu esta parada?"))return;',
 '    const epoch=stopEpoch.current,key=stopProgressKey;stopBusy.current=true;setStopConfirming(true);',
 '    try{const completed=await callStopProgress(active.id,stopPlan,stopIndex);if(stopEpoch.current===epoch)setStopProgress(previous=>({key,completed:previous?.key===key?Math.max(previous.completed,completed):completed}));}',
 '    catch{if(stopEpoch.current===epoch){toast.message("Não foi possível confirmar a parada. Confira a posição e a conexão.");}}',
 '    finally{if(stopEpoch.current===epoch){stopBusy.current=false;setStopConfirming(false);}}',
 '  }',
 '  const activeNavigationDestination = useMemo(() => {'
 ].join('\n'));
 s=once(s,'      return { lat: active.destination_lat, lng: active.destination_lng };\n    }\n    return null;\n  }, [active]);','      return nextDriverStopTarget(stopPlan,stopCompleted,{lat:active.destination_lat,lng:active.destination_lng});\n    }\n    return null;\n  }, [active,stopCompleted]);');
 const start=s.indexOf('  // Rota da corrida ativa.'),end=s.indexOf('  // Voz de navegação',start);
 assert.ok(start>=0&&end>start);
 let effect=s.slice(start,end);
 effect=once(effect,'  useEffect(() => {','  const roadDeviationRef=useRef<RoadDeviation|null>(null);\n  const [roadPreviewTick,setRoadPreviewTick]=useState(0);\n  useEffect(()=>{\n    if(!active?.id)return;\n    const tick=()=>{if(document.visibilityState==="visible")setRoadPreviewTick(n=>n+1);};\n    const timer=window.setInterval(tick,10000);\n    window.addEventListener("online",tick);window.addEventListener("offline",tick);document.addEventListener("visibilitychange",tick);\n    return()=>{window.clearInterval(timer);window.removeEventListener("online",tick);window.removeEventListener("offline",tick);document.removeEventListener("visibilitychange",tick);};\n  },[active?.id]);\n  useEffect(()=>{\n    if(!roadFix)return;\n    const age=Date.now()-roadFix.at;\n    if(!Number.isFinite(age)||age<0||age>=15000)return;\n    const timer=window.setTimeout(()=>setRoadPreviewTick(n=>n+1),15000-age+1);\n    return()=>window.clearTimeout(timer);\n  },[roadFix]);\n  useEffect(() => {');
 effect=once(effect,'const qa239ExternalOnly=():boolean=>true;',[
  '// APOIS_DRIVER_REGIONAL_ROAD_PREVIEW_V1: ordinary authenticated car/no-stops road preview, independent of native pilot.',
  '    const qa239ExternalOnly=():boolean=>!active||active.category!=="carros"||',
  '      !["motorista_a_caminho","motorista_chegou","em_viagem"].includes(active.status);'
 ].join('\n'));
 effect=once(effect,'      lastRouteRequestKeyRef.current = null;\n      setPolyline(previous => previous.length ? [] : previous);','      lastRouteRequestKeyRef.current = null;\n      lastFitKeyRef.current=null;roadPreviewKey.current=null;roadDeviationRef.current=null;\n      setPolyline(previous => previous.length ? [] : previous);');
 // If the phone goes offline, discard the old road distance/ETA and invalidate
 // an in-flight answer. An online event then requests immediately, not after GPS motion.
 effect=once(effect,'    const pos = position;',[
  '    if(!navigator.onLine){',
  '      routeRequestEpochRef.current+=1;routeRefreshRef.current=null;lastRouteRequestKeyRef.current=null;',
  '      roadPreviewKey.current=null;roadDeviationRef.current=null;',
  '      setPolyline(previous=>previous.length?[]:previous);',
  '      setLegKm(null);setEtaSeconds(null);return;',
  '    }',
  '    const pos = position;'
 ].join('\n'));
 effect=once(effect,'    if (!pos) return;','    if(!isRegionalPoint(pos)||!roadFixIsCurrent(pos,roadFixRef.current,Date.now())){routeRequestEpochRef.current+=1;routeRefreshRef.current=null;lastRouteRequestKeyRef.current=null;roadPreviewKey.current=null;roadDeviationRef.current=null;setPolyline(previous=>previous.length?[]:previous);setLegKm(null);setEtaSeconds(null);return;}');
 // A server-updated pickup/destination within the same phase requires a new
 // road preview. Keep the original visual phase key, but scope requests by target.
 const oldTarget='    const dest = toPickup\n      ? { lat: active.origin_lat, lng: active.origin_lng }\n      : isNavigationRideStatus(active.status)\n        ? { lat: active.destination_lat, lng: active.destination_lng }\n        : null;';
 effect=once(effect,oldTarget,'    const dest = activeNavigationDestination;');
 effect=once(effect,'    const toPickup = active.status === "motorista_a_caminho" || active.status === "motorista_chegou";\n','');
 effect=once(effect,'    if (!dest) { routeRequestEpochRef.current += 1; routeRefreshRef.current = null; setPolyline([]); return; }','    if(!dest||!previewTargetKey){routeRequestEpochRef.current+=1;roadPreviewKey.current=null;lastRouteRequestKeyRef.current=null;routeRefreshRef.current=null;lastFitKeyRef.current=null;setPolyline(previous=>previous.length?[]:previous);setLegKm(null);setEtaSeconds(null);return;}');
 effect=once(effect,'    const routeRequestKey = fitKey;', '    const routeRequestKey = previewTargetKey;');
 effect=once(effect,'    const samePhase = prior?.phase === fitKey;','    const samePhase = prior?.phase === fitKey&&lastRouteRequestKeyRef.current===routeRequestKey;\n    if(!samePhase){lastFitKeyRef.current=null;roadPreviewKey.current=null;roadDeviationRef.current=null;setPolyline([]);setLegKm(null);setEtaSeconds(null);}');
 const oldEpoch='if (routeRequestEpochRef.current !== requestEpoch || activeRef.current?.id !== active.id || activeRef.current?.status !== active.status) return;';
 assert.equal(effect.split(oldEpoch).length,3,'driver response epoch guards');
 effect=effect.replaceAll(oldEpoch,()=>[
  'const latest=activeRef.current;',
  '        if(!latest||routeRequestEpochRef.current !== requestEpoch ||latest.id!==active.id||latest.status!==active.status||',
  '          previewTargetRef.current!==routeRequestKey||!navigator.onLine||!roadFixIsCurrent(positionRef.current,roadFixRef.current,Date.now()))return;'
 ].join('\n'));
 effect=once(effect,'    const refreshDue = !samePhase\n      || (elapsedMs >= 900000 && movedKm >= 1.5)\n      || (elapsedMs >= 180000 && prior?.failed === true && prior.failures < 2);',[
 '    roadDeviationRef.current=roadDeviation(roadDeviationRef.current,routeRequestKey,pos,roadPreviewKey.current===routeRequestKey?polyline:[],now);',
 '    const deviationDue=!!roadDeviationRef.current&&roadDeviationRef.current.samples>=2&&now-roadDeviationRef.current.since>=7000&&elapsedMs>=30000;',
 '    const refreshDue = !samePhase || deviationDue || (elapsedMs >= 30000 && movedKm >= 0.12) || (prior?.failed===true && elapsedMs >= 60000);',
 '    if(document.visibilityState==="hidden")return;'
 ].join('\n'));
 // Never retain a failed geometry/ETA as if it were current. Reconnect retries stay bounded.
 effect=once(effect,'        if (lastFitKeyRef.current !== fitKey) {\n          setPolyline([]);  setLegKm(null); setEtaSeconds(null);\n        }','        lastFitKeyRef.current=null;roadPreviewKey.current=null;roadDeviationRef.current=null;\n        setPolyline([]); setLegKm(null); setEtaSeconds(null);');
 // Preserve original epoch/phase checks, deviation confirmation, and user-owned camera after first fit.
 effect=once(effect,'        setPolyline(points);','        roadPreviewKey.current=routeRequestKey;roadDeviationRef.current=null;\n        setGuidanceRoute({key:routeRequestKey,value:buildGuidanceRoute(points,res.steps??[])});\n        setPolyline(points);');
 effect=once(effect,'        focusRoute(points);','        if(lastFitKeyRef.current!==fitKey)focusRoute(points);');
 effect=once(effect,'mapReadyNonce]); // eslint-disable-line react-hooks/exhaustive-deps','mapReadyNonce,roadPreviewTick,roadFix,active?.category,active?.intermediates,active?.origin_lat,active?.origin_lng,active?.destination_lat,active?.destination_lng,previewTargetKey]); // eslint-disable-line react-hooks/exhaustive-deps');
 effect=once(effect,'Rota indisponível. Use a navegação externa.','Rota rodoviária indisponível. Confira a conexão.');
 effect=effect.replaceAll('Não foi possível traçar a rota agora. Use navegação externa.','Não foi possível atualizar a rota rodoviária. Confira a conexão.');
 for(const marker of ['routeRequestEpochRef.current !== requestEpoch','roadDeviation(roadDeviationRef.current','setLegKm(res.distanceMeters / 1000)','setEtaSeconds(res.durationSeconds)'])assert.ok(effect.includes(marker),marker);
 assert.doesNotMatch(effect,/const fallback = \[pos, dest\]|\(km \/ 35\)/);
 s=s.slice(0,start)+effect+s.slice(end);
 for(const target of ['origin','destination']){
  s=once(s,'legKm={qa242StraightKm(position,{lat:active.'+target+'_lat,lng:active.'+target+'_lng})}','legKm={remainingRoad.km}');
 }
 const old='<span data-apois-qa242-direct-distance="true" title="Distância aproximada em linha reta, não distância pelas ruas">{qa242FormatDistance(legKm)}</span>';
 assert.equal(s.split(old).length,3);
 s=s.replaceAll(old,'<span data-apois-road-preview="valhalla" title="Distância rodoviária restante estimada pelo Valhalla">{legKm===null?"Rota rodoviária indisponível":legKm<1?Math.round(legKm*1000)+" m":legKm.toFixed(1).replace(".",",")+" km"}</span>');
 s=once(s,'route={active?polyline:EMPTY_ROUTE}','route={previewTargetKey&&previewTargetKey===roadPreviewKey.current?polyline:EMPTY_ROUTE}');
 // No fabricated ETA on either HUD during a phase transition.
 for(const component of ['PickupNavOverlay','ActiveTripNavOverlay']){
  const a=s.indexOf('<'+component),b=s.indexOf('etaSeconds={etaSeconds}',a);
  assert.ok(a>=0&&b>a&&b-a<12000,component);
  s=s.slice(0,b)+'etaSeconds={remainingRoad.seconds}'+s.slice(b+'etaSeconds={etaSeconds}'.length);
 }
 // Reuse the existing guarded voice engine. Keep native experimental and web guidance mutually exclusive.
 s=once(s,'setApoisExternalNavigationOwnsVoice(current);','setApoisExternalNavigationOwnsVoice(current && import.meta.env["VITE_APOIS_DRIVER_NAVIGATION_PILOT"]==="1" || document.visibilityState!=="visible");');
 s=once(s,'setApoisExternalNavigationOwnsVoice(true);','setApoisExternalNavigationOwnsVoice(import.meta.env["VITE_APOIS_DRIVER_NAVIGATION_PILOT"]==="1" || document.visibilityState!=="visible");');
 s=once(s,'  // Voz de navegação',[
 '  // Read-only foreground speech. The existing voice preference and native handoff remain authoritative.',
 '  const spokenGuidanceRef=useRef<{phase:string;keys:Set<string>}|null>(null);',
 '  useEffect(()=>{',
 '    if(import.meta.env["VITE_APOIS_DRIVER_NAVIGATION_PILOT"]==="1"||!active||!["motorista_a_caminho","em_viagem"].includes(active.status)||!activeRouteKey){spokenGuidanceRef.current=null;return;}',
 '    const cue=guidanceVoiceCue(roadGuidance,previewTargetKey,document.visibilityState==="visible"&&navigator.onLine);',
 '    if(!cue)return;',
 '    if(spokenGuidanceRef.current?.phase!==previewTargetKey)spokenGuidanceRef.current={phase:previewTargetKey!,keys:new Set<string>()};',
 '    const keys=spokenGuidanceRef.current.keys;',
 '    if(keys.has(cue.key)||keys.size>=2000)return;',
 '    keys.add(cue.key);void speak(cue.text,{dedupKey:cue.key,guidance:true});',
 '  },[activeRouteKey,active?.status,roadGuidance,previewTargetKey]);',
 '  // Voz de navegação'
 ].join('\n'));
 // One visual navigation instruction on the existing full-screen map HUD. No new map or ride callback.
 for(const [component,marker] of [['PickupNavOverlay','data-apois-qa221-pickup-hud'],['ActiveTripNavOverlay','data-apois-qa221-trip-hud']]){
  s=once(s,'<'+component+'\n','<'+component+'\n          guidance={roadGuidance}\n');
  const begin=s.indexOf('function '+component+'('),close=s.indexOf('}) {',begin);
  assert.ok(begin>=0&&close>begin&&close-begin<2000,'guidance prop '+component);
  let signature=s.slice(begin,close);
  signature=once(signature,'  ride,','  guidance,\n  ride,');
  signature=once(signature,'  ride: RideRow;','  guidance: DriverGuidance|null;\n  ride: RideRow;');
  s=s.slice(0,begin)+signature+s.slice(close);
  const hud=s.indexOf(marker,begin),slot=s.indexOf('<div className="flex min-h-10 items-center justify-between gap-2">',hud);
  assert.ok(hud>begin&&slot>hud&&slot-hud<1800,'guidance HUD '+component);
  s=s.slice(0,slot)+'<DriverGuidanceBanner guidance={guidance}/>\n          '+s.slice(slot);
 }
 s=once(s,'function PickupNavOverlay(',[
 'function DriverGuidanceBanner({guidance}:{guidance:DriverGuidance|null}){',
 '  const d=guidance?.distanceMeters;',
 '  const label=d==null?"":d<10?"Agora":d<1000?Math.ceil(d/10)*10+" m":(d/1000).toFixed(1).replace(".",",")+" km";',
 '  const instruction=guidance?.instruction??"Aguardando orientação da rota";',
 '  const display=guidance&&d!=null&&d>30&&/chegou ao destino/i.test(instruction)?"Chegada ao destino":instruction;',
 '  return <section data-apois-driver-guidance="true" data-apois-nav-guidance-v2="true" aria-label="Orientação de navegação" className="mb-2 overflow-hidden rounded-2xl bg-[#202124] text-white">',
 '    <div className="flex min-h-[76px] items-center gap-3 px-3 py-3"><span aria-hidden="true" className="w-12 shrink-0 rounded-xl bg-[#B91C1C] py-2 text-center text-[40px] font-bold leading-none">{guidance?instructionGlyph(instruction):"•"}</span><div className="min-w-0 flex-1">{label&&<p className="text-[16px] font-bold tabular-nums">{label}</p>}<p className="break-words text-[20px] font-bold leading-tight">{display}</p></div></div>',
 '    {guidance?.nextInstruction&&<div className="flex items-center gap-2 border-t border-white/20 bg-[#34363A] px-3 py-2 text-sm font-semibold"><span>Depois</span><span aria-hidden="true" className="text-2xl">{instructionGlyph(guidance.nextInstruction)}</span><span className="min-w-0 break-words">{guidance.nextInstruction}</span></div>}',
 '  </section>;',
 '}',
 'function PickupNavOverlay('
 ].join('\n'));
 assert.ok(!s.includes('qa242StraightKm(position,')&&!s.includes('data-apois-qa242-direct-distance'));
 for(const marker of ['onConfirm={submitPin}','onConfirm={handleComplete}','clearDriverRouteVisuals','useDriverBroadcast','ApoisExternalNavigation'])assert.ok(s.includes(marker),marker);
 // BHO7 physical QA: keep the active ride on the internal map. The historical
 // external component opens Android intents even when the native pilot is off.
 // Remove only those two visible controls, not arrival, PIN or finish handlers.
 for(const [target,stage] of [['origin','até o passageiro'],['destination','até o destino']]){
  const external='<ApoisExternalNavigation latitude={ride.'+target+'_lat} longitude={ride.'+target+'_lng} stage="'+stage+'" />';
  s=once(s,external,'');
 }
 s=once(s,'ApoisExternalNavigation, useApoisOperationalNotification,','useApoisOperationalNotification,');
 // Remove the obsolete launch path itself, rather than replacing it with
 // a no-op callback. Preserve the native GPS notification after acceptance.
 const acceptStart=s.indexOf('        void (async()=>{\n          // Arm the existing GPS service before Google/Waze sends the WebView to background.');
 const acceptEnd=s.indexOf('        sheetRef.current?.snapTo(34);',acceptStart);
 assert.ok(acceptStart>=0&&acceptEnd>acceptStart&&acceptEnd-acceptStart<1400,'BHO7 accepted navigation boundary');
 const acceptBlock=s.slice(acceptStart,acceptEnd);
 assert.match(acceptBlock,/launchConfirmedApoisNavigation\(accepted\.id, "PICKUP"/);
 assert.match(acceptBlock,/await setApoisOperationalNotification\("motorista", true, accepted\.id, accepted\.origin_lat, accepted\.origin_lng\);/);
 s=s.slice(0,acceptStart)+'        void setApoisOperationalNotification("motorista", true, accepted.id, accepted.origin_lat, accepted.origin_lng);\n'+s.slice(acceptEnd);
 // Both server-confirmed PIN entry points used to open another Android app.
 const tripBlocks=[
  /[ \t]*\/\/ QA234: the ride is already active on the backend at this point\.\n[ \t]*\/\/ Opening Waze\/Google is auxiliary: it may fail without changing ride status\.\n[ \t]*void launchConfirmedApoisNavigation\(ride\.id, "TRIP", \(\) => launchApoisNavigationAfterRideStart\(ride\.destination_lat, ride\.destination_lng\)\)\n[ \t]*\.catch\(\(error\) => \{\n[ \t]*console\.warn\('[^'\n]*',error\);\n[ \t]*toast\.info\("[^"\n]*"\);\n[ \t]*\}\);\n/g,
  /[ \t]*\/\/ External navigation may fail without rolling back the started ride\.\n[ \t]*void launchConfirmedApoisNavigation\(ride\.id, "TRIP", \(\) => launchApoisNavigationAfterRideStart\(ride\.destination_lat,ride\.destination_lng\)\)\n[ \t]*\.catch\(error=>\{console\.warn\("[^"\n]*",error\);\n[ \t]*toast\.info\("[^"\n]*"\);\}\);\n/g
 ];
 // The pinned host transform only matches a comma followed by a space.
 // QA236's compact call may still be a direct legacy launch.
 const directTrip=/[ \t]*\/\/ External navigation may fail without rolling back the started ride\.\n[ \t]*void launchApoisNavigationAfterRideStart\(ride\.destination_lat,ride\.destination_lng\)\n[ \t]*\.catch\(error=>\{console\.warn\("[^"\n]*",error\);\n[ \t]*toast\.info\("[^"\n]*"\);\}\);\n/g;
 let removed=0;
 for(const pattern of [...tripBlocks,directTrip])s=s.replace(pattern,()=>{removed++;return '';});
 assert.ok(removed>=1&&removed<=2,'BHO7 obsolete PIN navigation blocks removed: '+removed);
 s=once(s,'launchApoisNavigationAfterRideStart, ','');
 s=once(s,'import {ConfirmedNavigationRetryButton} from "@/lib/apois-navigation-lab/internal-retry";\n','');
 s=s.replace(/<ConfirmedNavigationRetryButton\b[^<>]*\/>/g,'');
 s=once(s,'import {launchConfirmedApoisNavigation,bindConfirmedNavigationLifecycle,observeConfirmedNavigationRide} from "@/lib/apois-navigation-lab/host";\n','');
 s=once(s,'  useEffect(() => bindConfirmedNavigationLifecycle(), []);\n','');
 s=once(s,'  useEffect(() => { observeConfirmedNavigationRide(active?.id ?? null,active?.status ?? null); }, [active?.id,active?.status]);\n','');
 s=s.replace(/<ApoisExternalNavigation\b[^<>]*\/>/g,'');
 const forbidden=/<ApoisExternalNavigation\b|launchApoisNavigationAfterRideStart\b|launchConfirmedApoisNavigation\b|ConfirmedNavigationRetryButton\b|<ApoisQuickMapButton\b/g;
 const leftovers=[...s.matchAll(forbidden)].map(m=>s.slice(Math.max(0,m.index-60),m.index+180));
 assert.equal(leftovers.length,0,'BHO7 remaining external navigation anchors: '+JSON.stringify(leftovers));
 // BHO7 recovery: make the existing map's waiting/retry state explicit.
 // Never relax real GPS freshness, accuracy, route geometry or session checks.
 s=once(s,'  const roadPreviewKey=useRef<string|null>(null);',
 '  const roadPreviewKey=useRef<string|null>(null);\n  const [roadRetryNonce,setRoadRetryNonce]=useState(0);\n  const roadRetrySeen=useRef(0);\n  const [roadRequestBusy,setRoadRequestBusy]=useState(false);');
 s=once(s,'    const refreshDue = !samePhase || deviationDue || (elapsedMs >= 30000 && movedKm >= 0.12) || (prior?.failed===true && elapsedMs >= 60000);',
 '    const manualRetry=roadRetrySeen.current!==roadRetryNonce;\n    roadRetrySeen.current=roadRetryNonce;\n    const refreshDue = !samePhase || deviationDue || (elapsedMs >= 30000 && movedKm >= 0.12) || (prior?.failed===true && elapsedMs >= 60000) || (manualRetry&&elapsedMs>=12000);');
 s=once(s,'    const requestEpoch = ++routeRequestEpochRef.current;','    const requestEpoch = ++routeRequestEpochRef.current;\n    setRoadRequestBusy(true);');
 // Tie busy state to current epoch and clear it on invalidation; no second route engine.
 const routeStart=s.indexOf('  // Rota da corrida ativa.'),routeEnd=s.indexOf('  // Read-only foreground speech.',routeStart);
 assert.ok(routeStart>=0&&routeEnd>routeStart);
 let route=s.slice(routeStart,routeEnd);
 const promiseEnd='      });\n    // Deliberately no per-GPS-cell cleanup.';
 route=once(route,promiseEnd,'      }).finally(()=>{if(routeRequestEpochRef.current===requestEpoch)setRoadRequestBusy(false);});\n    // Deliberately no per-GPS-cell cleanup.');
 route=route.replace(/routeRequestEpochRef\.current\s*\+=\s*1;/g,m=>m+'setRoadRequestBusy(false);');
 route=once(route,'mapReadyNonce,roadPreviewTick,roadFix,','mapReadyNonce,roadPreviewTick,roadRetryNonce,roadFix,');
 s=s.slice(0,routeStart)+route+s.slice(routeEnd);
 // Keep the status compact and on the active map, not in a second screen.
 for(const component of ['PickupNavOverlay','ActiveTripNavOverlay']){
  const mount='<'+component+'\n          guidance={roadGuidance}\n';
  s=once(s,mount,mount+'          routeStatus={!navigator.onLine?"Sem conexão":!roadFixIsCurrent(position,roadFix,Date.now())?"Aguardando GPS preciso":roadRequestBusy?"Calculando rota…":previewTargetKey&&roadPreviewKey.current===previewTargetKey?(roadGuidance?null:"Localizando veículo na rota"):"Rota indisponível"}\n          onRetryRoute={()=>setRoadRetryNonce(n=>n+1)}\n');
  const begin=s.indexOf('function '+component+'('),close=s.indexOf('}) {',begin);
  assert.ok(begin>=0&&close>begin);
  let signature=s.slice(begin,close);
  signature=once(signature,'  guidance,','  guidance,\n  routeStatus,\n  onRetryRoute,');
  signature=once(signature,'  guidance: DriverGuidance|null;','  guidance: DriverGuidance|null;\n  routeStatus:string|null;\n  onRetryRoute:()=>void;');
  s=s.slice(0,begin)+signature+s.slice(close);
 }
 const banner='<DriverGuidanceBanner guidance={guidance}/>';
 assert.equal(s.split(banner).length,3);
 s=s.replaceAll(banner,banner+'{routeStatus&&<div role="status" className="mb-1 flex items-center justify-between gap-2 rounded-lg bg-[#F1F5F9] px-2 py-1.5 text-xs font-semibold text-[#334155]"><span>{routeStatus}</span>{routeStatus==="Rota indisponível"&&<button type="button" onClick={onRetryRoute} className="min-h-10 shrink-0 rounded-lg bg-white px-3 font-bold text-[#B91C1C]">Tentar rota</button>}</div>}');
 // Surface the next ordered stop, and permit confirmation only while near.
 const tripMount='<ActiveTripNavOverlay\n          guidance={roadGuidance}\n';
 s=once(s,tripMount,tripMount+'          stopLabel={stopPlan===null?"Paradas inválidas":stopPlan.length&&stopCompleted===null?"Aguardando confirmação das paradas":stopIndex!==null?"Parada "+(stopIndex+1)+" de "+stopPlan.length+" · distância e tempo até esta parada":null}\n          canConfirmStop={stopIndex!==null&&!!stopPlan&&!stopConfirming&&finishProximity(position,roadFix,stopPlan[stopIndex]!,Date.now())==="near"}\n          onConfirmStop={()=>void confirmCurrentStop()}\n');
 const tripBegin=s.indexOf('function ActiveTripNavOverlay('),tripClose=s.indexOf('}) {',tripBegin);
 assert.ok(tripBegin>=0&&tripClose>tripBegin);
 let tripSignature=s.slice(tripBegin,tripClose);
 tripSignature=once(tripSignature,'  guidance,','  guidance,\n  stopLabel,\n  canConfirmStop,\n  onConfirmStop,');
 tripSignature=once(tripSignature,'  guidance: DriverGuidance|null;','  guidance: DriverGuidance|null;\n  stopLabel:string|null;\n  canConfirmStop:boolean;\n  onConfirmStop:()=>void;');
 s=s.slice(0,tripBegin)+tripSignature+s.slice(tripClose);
 const tripBanner=s.indexOf(banner,tripBegin);
 assert.ok(tripBanner>tripBegin);
 s=s.slice(0,tripBanner)+banner+'{stopLabel&&<div data-apois-ordered-stop="true" className="mb-2 rounded-xl bg-white p-2 text-sm font-semibold text-[#202124]"><span>{stopLabel}</span>{canConfirmStop&&<button type="button" onClick={onConfirmStop} className="mt-1 min-h-11 w-full rounded-lg bg-[#B91C1C] px-3 font-bold text-white">Confirmar parada</button>}</div>}'+s.slice(tripBanner+banner.length);
 // Earlier canonical finish hardening already removed the legacy price
 // fields. Verify the assembled route rather than requiring dead code.
 const finishCalls=[...s.matchAll(/await\s+callComplete\s*\(\s*\{\s*data\s*:\s*\{([^{}]*)\}\s*\}\s*\)/g)];
 assert.ok(finishCalls.length>=1,'BHO7 canonical finish calls present');
 for(const [,body] of finishCalls){
  assert.match(body,/^\s*rideId\s*:\s*active\.id\s*,?\s*$/,'BHO7 server-only finish price');
 }
 // BHO9: require a deliberate early-finish decision at EVERY canonical web
 // completion callback. Keep raw GPS and server price/settlement authority.
 const finishGuard=/^([ \t]*)(const completedRide = )?(await\s+callComplete\s*\(\s*\{\s*data\s*:\s*\{\s*rideId\s*:\s*active\.id\s*,?\s*\}\s*\}\s*\))/gm;
 const finishMatches=[...s.matchAll(finishGuard)];
 assert.equal(finishMatches.length,finishCalls.length,'BHO9 all canonical finish paths guarded');
 s=s.replace(finishGuard,(_,indent,assignment)=>indent+'const finishIntent=confirmDriverFinish(active);\n'+indent+'if(!finishIntent)return;\n'+indent+'const finishResult=await completeDriverWithIntent(active,finishIntent);\n'+indent+'if(!finishResult.ok)return;\n'+indent+(assignment??'')+'finishResult.ride');
 const guardAt='  // Rota da corrida ativa.';
 s=once(s,guardAt,[
 '  // BHO10: pass only identity and explicit completion intent, never client price.',
 '  type DriverFinishIntent="destination"|"early_requested";',
 '  function askDriverEarlyFinish(ride:RideRow,message:string):"early_requested"|null{',
 '    if(activeRef.current?.id!==ride.id||activeRef.current?.status!=="em_viagem")return null;',
 '    const confirmed=window.confirm(message+" O passageiro solicitou desembarque neste local? Pare em um local seguro. Confirmar encerra a corrida; Cancelar mantém a viagem ativa.");',
 '    return confirmed&&activeRef.current?.id===ride.id&&activeRef.current?.status==="em_viagem"?"early_requested":null;',
 '  }',
 '  function confirmDriverFinish(ride:RideRow):DriverFinishIntent|null{',
 '    const live=activeRef.current;',
 '    if(!live||live.id!==ride.id||live.status!=="em_viagem")return null;',
 '    const proximity=finishProximity(positionRef.current,roadFixRef.current,{lat:live.destination_lat,lng:live.destination_lng},Date.now());',
 '    if(!normalFinishStopsComplete(stopPlan,stopCompleted))return askDriverEarlyFinish(ride,"Ainda existem paradas pendentes ou não verificadas.");',
 '    if(proximity==="near")return "destination";',
 '    return askDriverEarlyFinish(ride,proximity==="far"?"Você está fora do destino confirmado.":"Não foi possível confirmar sua posição no destino.");',
 '  }',
 '  async function completeDriverWithIntent(ride:RideRow,intent:DriverFinishIntent):Promise<{ok:true;ride:unknown}|{ok:false}>{',
 '    if(activeRef.current?.id!==ride.id||activeRef.current?.status!=="em_viagem")return {ok:false};',
 '    try{return {ok:true,ride:await callComplete({data:{rideId:ride.id,completionIntent:intent}})};}',
 '    catch(error){',
 '      if(intent!=="destination"||!(error instanceof Error)||error.message!=="finish_confirmation_required")throw error;',
 '      const exceptional=askDriverEarlyFinish(ride,"O servidor não confirmou sua chegada ao destino.");',
 '      if(!exceptional)return {ok:false};',
 '      return {ok:true,ride:await callComplete({data:{rideId:ride.id,completionIntent:exceptional}})};',
 '    }',
 '  }',
 guardAt
 ].join('\n'));
 // Snap only the displayed driver marker when the current road match is
 // unambiguous. Raw GPS still governs presence, camera, arrival and finish.
 s=once(s,'    if(isRegionalPoint(position))points.push({lat:position.lat,lng:position.lng,kind:"driver",online,...(typeof position.heading==="number"&&Number.isFinite(position.heading)?{heading:position.heading}:{})});','    const displayPosition=roadGuidance?.projectedPosition??position;\n    if(isRegionalPoint(displayPosition))points.push({lat:displayPosition.lat,lng:displayPosition.lng,kind:"driver",online,...(typeof position?.heading==="number"&&Number.isFinite(position.heading)?{heading:position.heading}:{})});');
 s=once(s,'  },[position,online,showDemandZones,demandZones,active]);','  },[position,online,showDemandZones,demandZones,active,roadGuidance]);');
 // Explicit full viewport for active ride only; other screens keep their existing sizing.
 const owner='data-apois-driver-main-map-owner="true"';
 assert.equal(s.split(owner).length,2,'BHO7 single map owner');
 s=s.replace(owner,owner+' data-apois-fullscreen-navigation={active?"true":undefined}');
 const top='style={{ top: "max(56px, calc(env(safe-area-inset-top) + 6px))" }}>';
 assert.equal(s.split(top).length,3,'BHO7 two compact navigation HUDs');
 s=s.replaceAll(top,'style={{ top: "max(8px, calc(env(safe-area-inset-top) + 8px))" }}>');
 // Keep existing map canvas and authenticated footer controls in the same
 // full-height route. Use dynamic viewport and explicit fixed layout.
 const rootMark='data-apois-fullscreen-navigation={active?"true":undefined}';
 const rootAt=s.indexOf(rootMark),rootEnd=s.indexOf('>',rootAt);
 assert.ok(rootAt>=0&&rootEnd>rootAt);
 const rootTag=s.slice(rootAt,rootEnd);
 assert.match(rootTag,/className="[^"]*h-\[100dvh\][^"]*"/);
 s=s.slice(0,rootAt)+rootTag.replace(/className="([^"]+)"/,(_,classes)=>'className={active?'+JSON.stringify(classes.replace(/\brelative\b/,'fixed inset-0 z-30').replace(/\bw-screen\b/,'w-full'))+':'+JSON.stringify(classes)+'}')+s.slice(rootEnd);

 for(const marker of ['onConfirm={submitPin}','onConfirm={handleComplete}','data-apois-qa221-trip-hud','data-apois-qa221-pickup-hud','data-apois-driver-guidance'])assert.ok(s.includes(marker),marker);
 return patchDriverNavigationViewport(s);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=realpathSync(process.argv[2]);assert.ok(root.replaceAll('\\','/').endsWith('/.work/partner-motorista'));
 const path=resolve(root,'src/routes/motorista.app.tsx');
 const recovery=readFileSync(resolve(root,'src/components/DriverActiveRideRecovery.tsx'),'utf8');
 assert.ok(recovery.includes('const qa239ExternalOnly=():boolean=>true;'),'secondary map must stay disabled');
 const raw=readFileSync(path,'utf8');
 let changed;
 try{changed=patchDriverRoadPreview(raw);}catch(error){
  const start=raw.indexOf('  // Rota da corrida ativa.'),end=raw.indexOf('  // Voz de navegação',start);
  if(start>=0&&end>start)console.error('GENERATED_ROUTE_EFFECT_ANCHORS\n'+raw.slice(start,end));
  const g=raw.indexOf('  // ===== GPS ====='),h=raw.indexOf('  // realtime: ofertas',g);
  if(g>=0&&h>g)console.error('GENERATED_GPS_SOURCE_ANCHORS\n'+raw.slice(g,h).split('\n').filter(l=>/applyCoords|watch GPS|nativePosition|pos.coords|setPosition|watchStopRequested|finalFail|TEST_DRIVER_LOCATION/.test(l)).join('\n'));
  console.error(raw.split('\n').filter(l=>/driverRoutes\.mobile|callRoute|qa242StraightKm|qa242-direct-distance|route=\{active|etaSeconds=\{etaSeconds\}/.test(l)).join('\n'));
  throw error;
 }
 const session=readFileSync(resolve(root,'src/lib/cartography-session.ts'),'utf8');
 assert.ok(session.includes('ORIGINAL_SUPABASE')&&session.includes('https://cartografia-hml.apoisbrasil.com.br'));
 let client=readFileSync(resolve(here,'../hml-map-migration/hml-regional-route-client.ts'),'utf8');
 client=once(client,'export const ROUTE_ORIGIN="https://apois-mobile-hml-apoistecnologia-dev.apps.rm3.7wse.p1.openshiftapps.com";','import {MAPS_ORIGIN,isOriginalSession} from "./cartography-session";\nexport const ROUTE_ORIGIN=MAPS_ORIGIN;');
 client=once(client,'return !!s&&uuid(s.user.id)','return !!s&&isOriginalSession(s)&&uuid(s.user.id)');
 const adapter=[
 'import {supabase} from "@/integrations/supabase/client";',
 'import {MAPS_ORIGIN,isOriginalSession} from "./cartography-session";',
 'import {createRegionalRouteClient,type RegionalRouteRequest} from "./hml-regional-route-client";',
 'import type {DriverRouteStep} from "./driverRoutes.mobile";',
 'type Point={lat:number;lng:number};',
 'export type RoadDeviation={phase:string;since:number;lastAt:number;point:Point;samples:number};',
 'function distanceToRoad(p:Point,points:Point[]){const scale=Math.PI/180*6371000,c=Math.cos(p.lat*Math.PI/180);let best=Infinity;',
 ' for(let i=1;i<points.length;i++){const a=points[i-1]!,b=points[i]!;const ax=(a.lng-p.lng)*scale*c,ay=(a.lat-p.lat)*scale,bx=(b.lng-p.lng)*scale*c,by=(b.lat-p.lat)*scale,dx=bx-ax,dy=by-ay,den=dx*dx+dy*dy;const t=den?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/den)):0;best=Math.min(best,Math.hypot(ax+t*dx,ay+t*dy));}return best;}',
 'export function roadDeviation(previous:RoadDeviation|null,phase:string,p:Point,points:Point[],now:number):RoadDeviation|null{',
 ' const d=distanceToRoad(p,points);if(!Number.isFinite(d)||d<42)return null;',
 ' if(!previous||previous.phase!==phase||now<previous.lastAt)return {phase,since:now,lastAt:now,point:{lat:p.lat,lng:p.lng},samples:1};',
 ' if(now-previous.lastAt<800||distanceToRoad(p,[previous.point,previous.point])<9)return previous;',
 ' return {...previous,lastAt:now,point:{lat:p.lat,lng:p.lng},samples:previous.samples+1};',
 '}',
 'export async function computeRegionalDriverPreview({data}:{data:RegionalRouteRequest}){',
 ' const client=createRegionalRouteClient({origin:MAPS_ORIGIN,session:async()=>{const {data,error}=await supabase.auth.getSession();return error||!isOriginalSession(data.session)?null:data.session;}});',
 ' const route=await client(data);',
 ' return {...route,steps:route.steps.map((s):DriverRouteStep=>({...s,maneuver:null}))};',
 '}',''].join('\n');
 for(const [name,content] of [['hml-regional-route-client.ts',client],['driver-road-preview.ts',adapter],['driver-road-guidance.ts',readFileSync(resolve(here,'driver-road-guidance.ts'),'utf8')]]){
  const dest=resolve(root,'src/lib',name);assert.ok(!existsSync(dest),name);writeFileSync(dest,content,{flag:'wx'});
 }
 // Preserve the old Edge contract while preparing the explicit intent for the
 // reviewed guarded backend. Never retry a failed/ambiguous finalization.
 const lifecycle=resolve(root,'src/lib/driverRideLifecycle.mobile.ts');
 let life=readFileSync(lifecycle,'utf8');
 life=once(life,'finalizarCorridaMobile<T extends { rideId: string }>','finalizarCorridaMobile<T extends { rideId: string; completionIntent?: "destination"|"early_requested" }>');
 life=once(life,'const ride = await callDriverRedispatchFunction("driver-finish-redispatch", {\n    ride_id: rideId,','const ride = await callDriverRedispatchFunction("driver-finish-redispatch", {\n    ride_id: rideId,\n    completion_intent: data.completionIntent??"destination",');
 life=once(life,'const { data: response, error } = await supabase.functions.invoke(functionName, { body });','const { data: response, error } = await supabase.functions.invoke(functionName, { body });\n  if(functionName==="driver-finish-redispatch"&&error){\n    const ctx=(error as {context?:unknown}).context;\n    if(typeof Response!=="undefined"&&ctx instanceof Response&&ctx.status===409){\n      const result=await ctx.clone().json().catch(()=>null);\n      if(result?.error_code==="finish_confirmation_required"&&result?.completion==="not_performed")throw Error("finish_confirmation_required");\n    }\n  }');
 writeFileSync(lifecycle,life);
 writeFileSync(path,changed);
 console.log('DRIVER_REGIONAL_ROAD_PREVIEW_CAR_ORDERED_STOPS_NO_FAKE_DISTANCE_NO_FINANCIAL_AUTHORITY_CHANGE');
}
