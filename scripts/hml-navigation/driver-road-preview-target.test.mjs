import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./apply-driver-road-preview.mjs',import.meta.url),'utf8');
test('preview keys include exact target and gate geometry, distance and ETA',()=>{assert.match(source,/roadPreviewKey.current=routeRequestKey/);assert.match(source,/previewTargetKey&&previewTargetKey===roadPreviewKey.current\?polyline/);assert.ok(source.includes(JSON.stringify('activeNavigationDestination.lat+":"+activeNavigationDestination.lng').slice(1,-1)));assert.ok(source.includes('roadPreviewKey.current===previewTargetKey&&guidanceRoute?.key===previewTargetKey&&roadFixIsCurrent(position,roadFix,Date.now())?guidanceAtPosition'));assert.ok(source.includes('remainingRoadMetrics(roadGuidance,legKm,etaSeconds)'));assert.ok(source.includes('legKm={remainingRoad.km}'));assert.ok(source.includes('etaSeconds={remainingRoad.seconds}'));assert.ok(source.includes('roadPreviewKey.current===previewTargetKey && lastFitKeyRef.current===activeRouteKey'));});
test('invalid position invalidates pending route and display',()=>{assert.ok(source.includes('if(!isRegionalPoint(pos)||!roadFixIsCurrent(pos,roadFixRef.current,Date.now())){routeRequestEpochRef.current+=1'));assert.ok(source.includes('roadPreviewKey.current=null;roadDeviationRef.current=null;setPolyline'));});

import {roadFixIsCurrent} from './apply-driver-road-preview.mjs';
test('actual GPS acquisition age, accuracy and coordinates gate the web preview',()=>{
 const p={lat:-9.4,lng:-40.5},now=1700000000000,fix={...p,at:now-1000,accuracy:12};
 assert.equal(roadFixIsCurrent(p,fix,now),true);
 for(const bad of [null,{...fix,at:now-15000},{...fix,at:now-300000},{...fix,at:now+1},{...fix,at:NaN},{...fix,accuracy:36},{...fix,accuracy:NaN},{...fix,accuracy:-1},{...fix,lat:0}])assert.equal(roadFixIsCurrent(p,bad,now),false);
 assert.equal(roadFixIsCurrent(null,fix,now),false);
 assert.equal(roadFixIsCurrent(p,fix,now+14000),false);
 assert.equal(roadFixIsCurrent(p,{...fix,at:now+14000},now+14000),true);
});
test('late response rechecks live fix and the timer expires retained preview',()=>{
 assert.ok(source.includes('!roadFixIsCurrent(positionRef.current,roadFixRef.current,Date.now())'));
 assert.ok(source.includes('15000-age+1'));
 assert.ok(source.includes('at:p.timestamp,accuracy:p.coords.accuracy'));
 assert.ok(source.includes('recordRoadFix(null)'));
});

test('ordinary authenticated road previews no longer depend on native navigation pilot flag',()=>{
 const boundary=source.indexOf('// Reuse the existing guarded voice engine.');
 assert.ok(boundary>source.indexOf('const previewTargetKey='));
 const routeSection=source.slice(0,boundary);
 assert.ok(!routeSection.includes('VITE_APOIS_DRIVER_NAVIGATION_PILOT'),'road geometry, GPS, ETA and refresh must remain independent of native pilot');
 const speechSection=source.slice(boundary,source.indexOf('// One visual navigation instruction',boundary));
 assert.ok(speechSection.includes('setApoisExternalNavigationOwnsVoice(current && import.meta.env'));
 assert.ok(speechSection.includes('guidanceVoiceCue(roadGuidance,previewTargetKey'));
 assert.ok(speechSection.includes('guidance:true'));
 assert.equal((source.match(/VITE_APOIS_DRIVER_NAVIGATION_PILOT/g)||[]).length,3,'native pilot reference only in speech ownership and speech dispatch');
 assert.ok(source.includes('isOriginalSession(data.session)'));
 assert.ok(source.includes('roadFixIsCurrent(position,roadFix,Date.now())'));
});

import {patchDriverNavigationViewport} from './apply-driver-road-preview.mjs';
test('full viewport keeps one map, floating controls, safe area and original ride actions',()=>{
 const fixture=`<div data-apois-fullscreen-navigation={active?"true":undefined} className={active?"fixed":"relative"}>
 <div className="absolute inset-0"><RegionalMapSurface /></div>
 <div data-apois-pickup-bottom-v4 className="fixed inset-x-0 bottom-0" style={{ paddingBottom: "max(52px, env(safe-area-inset-bottom))" }}><ApoisSlideAction onConfirm={submitPin}/></div>
 <div data-apois-trip-bottom-v6 className="fixed inset-x-0 bottom-0" style={{ paddingBottom: "max(52px, env(safe-area-inset-bottom))" }}><span className="truncate">{ride.destination_name || "Destino"}</span><ApoisSlideAction onConfirm={handleComplete}/></div>
 <MovviSheet/><RatingPanel/>
 </div>`;
 const result=patchDriverNavigationViewport(fixture);
 assert.equal(result.split('data-apois-navigation-floating-controls').length,3);
 assert.equal(result.split('<RegionalMapSurface').length,2);
 assert.ok(result.includes('height:"auto"')&&result.includes('height:"100%"')&&result.includes('paddingBottom:0')&&result.includes('bottom:"max(8px, env(safe-area-inset-bottom))"'));
 assert.ok(result.includes('WebkitLineClamp:2'));
 assert.doesNotMatch(result,/max\(52px/);
 for(const x of ['onConfirm={submitPin}','onConfirm={handleComplete}','<MovviSheet/>','<RatingPanel/>'])assert.ok(result.includes(x));
 assert.throws(()=>patchDriverNavigationViewport(result));
 assert.throws(()=>patchDriverNavigationViewport(fixture.replace('data-apois-trip-bottom-v6','bad')));
});

test('turn banner uses APOIS red and charcoal rather than reference screenshot teal',()=>{
 const start=source.indexOf("'function DriverGuidanceBanner("),end=source.indexOf("'function PickupNavOverlay('",start);assert.ok(start>=0&&end>start);
 const banner=source.slice(start,end);for(const c of ['#202124','#34363A','#B91C1C'])assert.ok(banner.includes(c),c);
 assert.doesNotMatch(banner,/#075D66|#064A52/i);
});

test('early finish intent reaches the canonical Edge and only explicit server denial can prompt a retry',()=>{
 for(const token of ['completionIntent:intent','completionIntent:exceptional','completion_intent: data.completionIntent','result?.completion==="not_performed"','error.message!=="finish_confirmation_required"','if(!finishResult.ok)return;','askDriverEarlyFinish'])assert.ok(source.includes(token),token);
});

test('navigation HUD uses remaining route estimates, not the original leg totals',()=>{
 for(const marker of ['remainingRoadMetrics(roadGuidance,legKm,etaSeconds)','legKm={remainingRoad.km}','etaSeconds={remainingRoad.seconds}','Distância rodoviária restante estimada'])assert.ok(source.includes(marker),marker);
});

test('ordered stops use persistent verified progress and never target final before completion',()=>{
 for(const marker of ['driver_ride_stop_progress','driver_confirm_ride_stop','nextDriverStopTarget(stopPlan,stopCompleted','previewTargetRef.current!==routeRequestKey','data-apois-ordered-stop','Confirmar parada','stopEpoch.current===epoch'])assert.ok(source.includes(marker),marker);
 assert.ok(!source.includes('active.intermediates!==null&&(!Array.isArray(active.intermediates)||active.intermediates.length>0)'));
});

test('stop HUD and normal finish are scoped to confirmed itinerary',()=>{for(const marker of ['stopGuidance(previewTargetKey','normalFinishStopsComplete(stopPlan,stopCompleted)','distância e tempo até esta parada','phase:previewTargetKey!'])assert.ok(source.includes(marker),marker);});
