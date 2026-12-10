// BHO295: Motorista only; after the complete video/offer overlay, before typecheck.
// Keep last verified geometry scoped to user, ride, exact phase, target and profile.
// Current GPS and network remain mandatory for directions and estimates.
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {patchDriverHudBho293} from './driver-hud-refinement-bho293.candidate.mjs';

// BHO366: avoid flickering back to actionable directions after a transient
// loss of a valid match. Initial verified route is immediate; recovery needs
// two distinct valid fixes. Never hold a stale maneuver, distance or voice.
export const advanceGuidanceRecovery=(prev,scope,route,at,valid)=>{
 if(!scope||!route)return null;
 const same=prev?.scope===scope&&prev?.route===route;
 if(!Number.isFinite(at)||at<=0||!valid){
   const last=Math.max(same?prev.at:0,Number.isFinite(at)&&at>0?at:0);
   if(same&&prev.count===0&&prev.at===last)return prev;
   return {scope,route,at:last,count:0};
 }
 if(!same)return {scope,route,at,count:2};
 if(at<=prev.at)return prev;
 return {scope,route,at,count:Math.min(2,prev.count+1)};
};
export function patchNavigationBho295(source){
 let s=source;
 const exact=(a,b,n=1)=>{if(s.split(a).length!==n+1)throw Error('BHO295 anchor drift: '+a.slice(0,100));s=s.replaceAll(a,()=>b);};
 // Scope is independent of transient GPS/network availability. It includes
 // authenticated user, not just ride ID. Old phases never render.
 exact('const previewTargetKey=activeRouteKey&&active&&navigationProfile!==null&&',
       'const previewTargetKey=userId&&activeRouteKey&&active&&navigationProfile!==null&&');
 exact('isRegionalPoint(activeNavigationDestination)&&roadFixIsCurrent(position,roadFix,Date.now())&&typeof navigator!=="undefined"&&navigator.onLine\n    ?activeRouteKey+',
       'isRegionalPoint(activeNavigationDestination)\n    ?userId+":"+activeRouteKey+');
 exact('  const previewTargetRef=useRef<string|null>(null);',
       '  const activePickupSeparation=active?.status==="motorista_a_caminho"&&isRegionalPoint(position)&&isRegionalPoint(activeNavigationDestination)&&roadFixIsCurrent(position,roadFix,Date.now())?driverOfferSeparation(position,activeNavigationDestination):null;\n  const pickupAtSamePoint=activePickupSeparation!==null&&activePickupSeparation<1;\n  const previewTargetRef=useRef<string|null>(null);');
 exact('previewTargetKey&&roadPreviewKey.current===previewTargetKey&&guidanceRoute?.key===previewTargetKey&&roadFixIsCurrent(position,roadFix,Date.now())?',
       'previewTargetKey&&roadPreviewKey.current===previewTargetKey&&guidanceRoute?.key===previewTargetKey&&typeof navigator!=="undefined"&&navigator.onLine&&!pickupAtSamePoint&&roadFixIsCurrent(position,roadFix,Date.now())?');
 exact('const remainingRoad=remainingRoadMetrics(roadGuidance,legKm,etaSeconds);',
       'const remainingRoad=roadGuidance?remainingRoadMetrics(roadGuidance,legKm,etaSeconds):{km:null,seconds:null};');
 // BHO366: the same gate drives visual instructions, voice and metrics.
 // GPS matching, ambiguity checks, proximity, PIN and server authority stay intact.
 exact('const roadGuidance=stopGuidance(', 'const rawRoadGuidance=stopGuidance(');
 exact('const remainingRoad=roadGuidance?remainingRoadMetrics(roadGuidance,legKm,etaSeconds):{km:null,seconds:null};', [
 'type BHO366Recovery={scope:string;route:GuidanceRoute;at:number;count:number};',
 'const advanceGuidanceRecovery:(prev:BHO366Recovery|null,scope:string|null,route:GuidanceRoute|null,at:number,valid:boolean)=>BHO366Recovery|null='+advanceGuidanceRecovery.toString()+';',
 'const [guidanceRecovery,setGuidanceRecovery]=useState<BHO366Recovery|null>(null);',
 'const guidanceScopeRoute=guidanceRoute?.key===previewTargetKey?guidanceRoute?.value??null:null;',
 'const guidanceFixAt=roadFix?.at??0;',
 'const guidanceMatchValid=rawRoadGuidance!==null;',
 'useEffect(()=>{setGuidanceRecovery(prev=>advanceGuidanceRecovery(prev,previewTargetKey,guidanceScopeRoute,guidanceFixAt,guidanceMatchValid));},[previewTargetKey,guidanceScopeRoute,guidanceFixAt,guidanceMatchValid]);',
 'const roadGuidance=rawRoadGuidance&&guidanceRecovery!==null&&guidanceRecovery.scope===previewTargetKey&&guidanceRecovery.route===guidanceScopeRoute&&guidanceRecovery.count>=2?rawRoadGuidance:null;',
 'const [,refreshRoadFixExpiry]=useState(0);',
 'useEffect(()=>{if(!previewTargetKey||!Number.isFinite(guidanceFixAt)||guidanceFixAt<=0)return;const remaining=15000-(Date.now()-guidanceFixAt);if(remaining<=0)return;const timer=window.setTimeout(()=>refreshRoadFixExpiry(n=>n+1),remaining+10);return ()=>window.clearTimeout(timer);},[previewTargetKey,guidanceFixAt]);',
 'const remainingRoad=roadGuidance?remainingRoadMetrics(roadGuidance,legKm,etaSeconds):{km:null,seconds:null};'
 ].join('\n'));
 // Preserve verified geometry on transient invalidation only when exact scope
 // matches. Existing epoch invalidation still rejects in-flight stale answers.
 exact('      roadPreviewKey.current=null;roadDeviationRef.current=null;\n      setPolyline(previous=>previous.length?[]:previous);\n      setLegKm(null);setEtaSeconds(null);return;',
       '      roadDeviationRef.current=null;\n      if(!previewTargetKey||roadPreviewKey.current!==previewTargetKey){roadPreviewKey.current=null;lastFitKeyRef.current=null;setPolyline(previous=>previous.length?[]:previous);setLegKm(null);setEtaSeconds(null);}return;');
 exact('roadRetrySeen.current=roadRetryNonce;routeRefreshRef.current=null;lastRouteRequestKeyRef.current=null;roadPreviewKey.current=null;roadDeviationRef.current=null;setPolyline(previous=>previous.length?[]:previous);setLegKm(null);setEtaSeconds(null);return;}',
       'roadRetrySeen.current=roadRetryNonce;routeRefreshRef.current=null;lastRouteRequestKeyRef.current=null;roadDeviationRef.current=null;if(!previewTargetKey||roadPreviewKey.current!==previewTargetKey){roadPreviewKey.current=null;lastFitKeyRef.current=null;setPolyline(previous=>previous.length?[]:previous);setLegKm(null);setEtaSeconds(null);}return;}');
 exact('    if(!samePhase){lastFitKeyRef.current=null;roadPreviewKey.current=null;roadDeviationRef.current=null;setPolyline([]);setLegKm(null);setEtaSeconds(null);}',
       '    if(!samePhase&&roadPreviewKey.current!==routeRequestKey){lastFitKeyRef.current=null;roadPreviewKey.current=null;roadDeviationRef.current=null;setPolyline([]);setLegKm(null);setEtaSeconds(null);}');
 exact('        lastFitKeyRef.current=null;roadPreviewKey.current=null;roadDeviationRef.current=null;\n        setPolyline([]); setLegKm(null); setEtaSeconds(null);',
       '        roadDeviationRef.current=null;\n        if(roadPreviewKey.current!==routeRequestKey){lastFitKeyRef.current=null;roadPreviewKey.current=null;setPolyline([]);setLegKm(null);setEtaSeconds(null);}');
 // Never ask Valhalla for a degenerate pickup leg or infer arrival from GPS.
 exact('    const routeRequestKey = previewTargetKey;',
       '    const routeRequestKey = previewTargetKey;\n    if(pickupAtSamePoint){routeRequestEpochRef.current+=1;setRoadRequestBusy(false);routeRefreshRef.current=null;lastRouteRequestKeyRef.current=null;roadPreviewKey.current=null;roadDeviationRef.current=null;lastFitKeyRef.current=null;setPolyline(previous=>previous.length?[]:previous);setLegKm(null);setEtaSeconds(null);return;}');
 exact('prior?.failed===true && elapsedMs >= 60000','prior?.failed===true && prior.failures<3 && elapsedMs >= 60000');
 // BHO376: avoid advising a connection check when valid GPS places the
 // driver very close to the pickup, or when a routable road is absent.
 // No synthetic road, distance, ETA or arrival authorization.
 exact('"Rota rodoviária indisponível. Confira a conexão."','(activePickupSeparation!==null&&activePickupSeparation<=25?"Embarque próximo · confira o ponto com o passageiro":"Rota rodoviária indisponível. Confira o trajeto e a conexão.")');
 exact('"Não foi possível atualizar a rota rodoviária. Confira a conexão."','(activePickupSeparation!==null&&activePickupSeparation<=25?"Embarque próximo · confira o ponto com o passageiro":"Não foi possível atualizar a rota rodoviária. Confira o trajeto e a conexão.")');
 // Explicit proximity is not a road distance, ETA, PIN or arrival confirmation.
 exact('roadRequestBusy?"Calculando rota…":roadRetrySeen.current!==roadRetryNonce?"Nova tentativa de rota pendente":previewTargetKey&&roadPreviewKey.current===previewTargetKey?(roadGuidance?null:guidanceRoute?.key===previewTargetKey&&!guidanceRoute.value?"Rota sem instruções válidas":"Localizando veículo na rota"):"Rota indisponível"',
       'pickupAtSamePoint?"Ponto de embarque muito próximo · confirme com o PIN":roadRequestBusy?"Calculando rota…":previewTargetKey&&roadPreviewKey.current===previewTargetKey?(roadGuidance?null:guidanceRoute?.key===previewTargetKey&&!guidanceRoute.value?"Rota sem instruções válidas":rawRoadGuidance?"Confirmando posição na rota":"Localizando veículo na rota"):activePickupSeparation!==null&&activePickupSeparation<=25?"Embarque próximo · distância GPS aproximada":"Rota indisponível"',2);
 return s;
}

export function patchDriverBho295(route,css){
 const result=patchDriverHudBho293(route,css);
 return {route:patchNavigationBho295(result.route),css:result.css};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=realpathSync(process.argv[2]);
 if(!root.replaceAll('\\','/').endsWith('/.work/partner-motorista'))throw Error('Motorista disposable workspace only');
 const p=join(root,'src/routes/motorista.app.tsx'),c=join(root,'src/styles.css');
 for(const f of [p,c]){const st=lstatSync(f);if(!st.isFile()||st.isSymbolicLink()||st.size>4*1024*1024||!realpathSync(f).startsWith(root+'/'))throw Error('unsafe input');}
 const result=patchDriverBho295(readFileSync(p,'utf8'),readFileSync(c,'utf8'));
 writeFileSync(p,result.route);writeFileSync(c,result.css);
 console.log('BHO295_DRIVER_HUD_AND_NAVIGATION_OVERLAY_APPLIED_NO_EMISSION');
}
