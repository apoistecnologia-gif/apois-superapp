import test from 'node:test';import assert from 'node:assert/strict';
import {buildGuidanceRoute,guidanceAtPosition} from './driver-road-guidance.ts';
const a={lat:-7.447,lng:-41.478},b={lat:-7.446,lng:-41.478},c={lat:-7.446,lng:-41.477};
const steps=[{...a,instruction:'Siga em frente'},{...b,instruction:'Vire à direita'},{...c,instruction:'Chegou ao destino'}];
test('guidance comes from ordered real Valhalla maneuvers and route progress',()=>{
 const r=buildGuidanceRoute([a,b,c],steps);assert.ok(r);
 assert.equal(guidanceAtPosition(r,a,4).instruction,'Siga em frente');
 const turn=guidanceAtPosition(r,{lat:-7.4465,lng:a.lng},5);assert.equal(turn.instruction,'Vire à direita');assert.ok(turn.distanceMeters>50&&turn.distanceMeters<60);
 assert.equal(guidanceAtPosition(r,{lat:b.lat,lng:-41.4775},5).instruction,'Chegou ao destino');
});
test('invalid fix, off-route, inconsistent step geometry and ambiguous crossing withhold guidance',()=>{
 const r=buildGuidanceRoute([a,b,c],steps);
 assert.equal(guidanceAtPosition(r,{lat:-7.450,lng:-41.480},5),null);
 assert.equal(guidanceAtPosition(r,a,36),null);
 assert.equal(buildGuidanceRoute([a,b,c],[{lat:0,lng:0,instruction:'Invented'}]),null);
 assert.equal(buildGuidanceRoute([a,b,c],[steps[1],steps[0]]),null);
 const loop=buildGuidanceRoute([a,b,a,c],[steps[0],steps[1],steps[2]]);
 assert.equal(guidanceAtPosition(loop,{lat:-7.4465,lng:a.lng},5),null);
});

import {guidanceVoiceCue} from './driver-road-guidance.ts';
test('spoken guidance has bounded distances and stable per-maneuver keys, no hidden or invalid cue',()=>{
 const g={instruction:'Vire à direita',distanceMeters:120,stepKey:'maneuver'};
 const a=guidanceVoiceCue(g,'ride-pickup',true);assert.match(a.text,/100 metros/);
 assert.equal(guidanceVoiceCue({...g,distanceMeters:80},'ride-pickup',true).key,a.key);
 const b=guidanceVoiceCue({...g,distanceMeters:20},'ride-pickup',true);assert.equal(b.text,g.instruction);assert.notEqual(a.key,b.key);
 assert.equal(guidanceVoiceCue(g,'ride-pickup',false),null);
 assert.equal(guidanceVoiceCue({...g,distanceMeters:181},'ride-pickup',true),null);
 assert.equal(guidanceVoiceCue(null,'ride-pickup',true),null);
});

import {instructionGlyph,finishProximity} from './driver-road-guidance.ts';
test('navigation shows only provider direction, next maneuver and a bounded visual projection',()=>{
 const r=buildGuidanceRoute([a,b,c],steps),g=guidanceAtPosition(r,{lat:-7.4465,lng:a.lng},5);
 assert.equal(g.nextInstruction,"Chegou ao destino");
 assert.equal(instructionGlyph(g.instruction),"↱");assert.equal(instructionGlyph("Vire à esquerda"),"↰");
 assert.equal(instructionGlyph("Rotatória"),"⟳");assert.equal(instructionGlyph("Orientação indisponível"),"•");
 assert.ok(g.projectedPosition&&Math.abs(g.projectedPosition.lat+7.4465)<1e-7);
});
test('finish proximity requires fresh precise raw GPS and explicit exception otherwise',()=>{
 const now=1700000000000,fix={...a,at:now-1000,accuracy:8};
 assert.equal(finishProximity(a,fix,a,now),"near");
 assert.equal(finishProximity(a,fix,c,now),"far");
 assert.equal(finishProximity(a,{...fix,at:now-15000},a,now),"unverified");
 assert.equal(finishProximity(a,{...fix,accuracy:40},a,now),"unverified");
 assert.equal(finishProximity(null,fix,a,now),"unverified");
});

import {remainingRoadMetrics} from './driver-road-guidance.ts';
test('remaining road estimates decrease with a fresh matched position, never change the contracted metrics',()=>{
 const r=buildGuidanceRoute([a,b,c],steps),start=guidanceAtPosition(r,a,4),middle=guidanceAtPosition(r,b,4),end=guidanceAtPosition(r,c,4);
 assert.deepEqual(remainingRoadMetrics(start,4,600),{km:4,seconds:600});
 const m=remainingRoadMetrics(middle,4,600);assert.ok(m.km>1.9&&m.km<2.1);assert.ok(m.seconds>285&&m.seconds<315);
 assert.deepEqual(remainingRoadMetrics(end,4,600),{km:0,seconds:0});
 assert.deepEqual(remainingRoadMetrics(null,4,600),{km:null,seconds:null});
 assert.deepEqual(remainingRoadMetrics({...middle,remainingFraction:NaN},4,600),{km:null,seconds:null});
 assert.deepEqual(remainingRoadMetrics(middle,-1,NaN),{km:null,seconds:null});
});

import {orderedDriverStops,parseDriverStopProgress,nextDriverStopTarget} from './driver-road-guidance.ts';
test('driver stop target is server-confirmed, ordered and fails closed after reload',()=>{
 const plan=orderedDriverStops([{...a,label:"A"},b]);assert.deepEqual(plan,[a,b]);
 assert.equal(orderedDriverStops([{lat:"-7",lng:-41}]),null);
 assert.equal(nextDriverStopTarget(plan,null,c),null);
 const data={ride_id:"ride",completed_count:1,total_stops:2,remaining_stops:[b]};
 assert.equal(parseDriverStopProgress(data,"ride",plan),1);
 assert.equal(parseDriverStopProgress({...data,ride_id:"other"},"ride",plan),null);
 assert.equal(parseDriverStopProgress({...data,remaining_stops:[a]},"ride",plan),null);
 assert.equal(parseDriverStopProgress({...data,completed_count:2},"ride",plan),null);
 assert.deepEqual(nextDriverStopTarget(plan,0,c),a);assert.deepEqual(nextDriverStopTarget(plan,1,c),b);
 assert.deepEqual(nextDriverStopTarget(plan,2,c),c);assert.deepEqual(nextDriverStopTarget([],null,c),c);
});

import {stopGuidance,normalFinishStopsComplete} from './driver-road-guidance.ts';
test('intermediate arrival never announces final destination and unfinished itinerary requires an explicit exception',()=>{
 const g={instruction:"Chegou ao destino",nextInstruction:"Seu destino final está à direita",distanceMeters:0,stepKey:"arrival",remainingFraction:0};
 assert.equal(stopGuidance(g,1).instruction,"Chegou à parada 2");
 assert.equal(stopGuidance(g,null),g);assert.equal(stopGuidance(null,0),null);
 assert.equal(normalFinishStopsComplete([],null),true);assert.equal(normalFinishStopsComplete([a,b],null),false);
 assert.equal(normalFinishStopsComplete([a,b],1),false);assert.equal(normalFinishStopsComplete([a,b],2),true);assert.equal(normalFinishStopsComplete(null,0),false);
});
