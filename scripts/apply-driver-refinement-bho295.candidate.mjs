// BHO295: Motorista only; after the complete video/offer overlay, before typecheck.
// Keep last verified geometry scoped to user, ride, exact phase, target and profile.
// Current GPS and network remain mandatory for directions and estimates.
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {patchDriverHudBho293} from './driver-hud-refinement-bho293.candidate.mjs';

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
 // Explicit proximity is not a road distance, ETA, PIN or arrival confirmation.
 exact('roadRequestBusy?"Calculando rota…":roadRetrySeen.current!==roadRetryNonce?"Nova tentativa de rota pendente":previewTargetKey&&roadPreviewKey.current===previewTargetKey?(roadGuidance?null:guidanceRoute?.key===previewTargetKey&&!guidanceRoute.value?"Rota sem instruções válidas":"Localizando veículo na rota"):"Rota indisponível"',
       'pickupAtSamePoint?"Ponto de embarque muito próximo · confirme com o PIN":roadRequestBusy?"Calculando rota…":previewTargetKey&&roadPreviewKey.current===previewTargetKey?(roadGuidance?null:guidanceRoute?.key===previewTargetKey&&!guidanceRoute.value?"Rota sem instruções válidas":"Localizando veículo na rota"):activePickupSeparation!==null&&activePickupSeparation<=25?"Embarque próximo · distância GPS aproximada":"Rota indisponível"',2);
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
