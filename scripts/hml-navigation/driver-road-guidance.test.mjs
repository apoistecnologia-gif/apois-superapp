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
