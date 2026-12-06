import test from 'node:test';
import assert from 'node:assert/strict';
import {cnefeSuggestions,cnefeDetails,createCnefePlacesCore} from './cnefe-places-core.mjs';
import {confirmedSearchFallback} from './regional-places-core.mjs';
const row=(n,more={})=>({id:'cnefe2022:street:'+String(n).padStart(32,'0'),source:'IBGE_CNEFE_2022',kind:'street_cluster',label:'Rua Exemplo',municipality:'Petrolina',uf:'PE',locality:'Bairro Exemplo',postcode:'',lat:-9.4,lng:-40.5,precision:'approximate_street_cluster_2022',match_type:'indexed_search',candidate:true,eligible_for_ride:false,requires_confirmation:true,...more});
const code='2611101',a=row(1),sessionA={account:'a',token:'a'};
test('exact street ahead of a closer nonexact result, visible source and municipality',()=>{
 const b=row(2,{label:'Rua Exemplo Norte',lat:-9.401,match_type:'recovered_street_name'});
 const items=cnefeSuggestions([b,a,a],'R. Exemplo',code,{lat:b.lat,lng:b.lng});
 assert.equal(items.length,2);assert.equal(items[0].suggestion.placeId,a.id);assert.match(items[0].suggestion.secondaryText,/Petrolina – PE.*Rua aproximada.*IBGE 2022.*linha reta/);assert.match(items[1].suggestion.secondaryText,/Nome sugerido/);
});
test('reject malformed scope, wrong city, wrong state, exact precision and eligibility claims',()=>{
 for(const b of [row(2,{municipality:'Picos'}),row(2,{uf:'PI'}),row(2,{eligible_for_ride:true}),row(2,{requires_confirmation:false}),row(2,{precision:'rooftop'}),row(2,{lat:0}),row(2,{id:'osm:node:2'}),row(2,{source:'google_places'})]){
  assert.throws(()=>cnefeSuggestions([b],'Rua Exemplo',code),/places_invalid_response/);
 }
 assert.throws(()=>cnefeSuggestions([a],'Rua Exemplo','unknown'),/places_invalid_response/);
});
test('candidate is never automatically eligible; only the confirmed pin can recover an approximate label',()=>{
 const d=cnefeDetails(a,code,new Date(1000));assert.equal(d.source,'ibge_cnefe_street');assert.equal(d.eligibleForRide,false);assert.equal(d.requiresConfirmation,true);assert.equal(d.components.cidade,'Petrolina');assert.equal(d.components.estado,'PE');assert.equal(confirmedSearchFallback(d,a,Error('geocode_empty_result'),1100).label,'Rua Exemplo (aproximado)');assert.equal(confirmedSearchFallback(d,a,Error('geocode_unavailable'),1100),null);assert.equal(confirmedSearchFallback({...d,requiresConfirmation:false},a,Error('geocode_empty_result'),1100),null);
});
test('only explicit municipality, no house-number request, scope and query bound',async()=>{
 const calls=[];const core=createCnefePlacesCore({session:async()=>sessionA,search:async(...args)=>{calls.push(args);return [a];}});
 await assert.rejects(core.searchPredictions('Rua Exemplo','bad'),/municipality_required/);
 assert.deepEqual(await core.searchPredictions('Rua Exemplo 12',code),[]);assert.equal(calls.length,0);
 const [s]=await core.searchPredictions('R. Exemplo',code);assert.deepEqual(calls[0].slice(0,4),['a','Rua Exemplo',code,20]);
 await assert.rejects(core.selectPrediction(s,'2208007'),/details_unavailable/);
 const d=await core.selectPrediction({...s,latitude:0,longitude:0},code);assert.equal(d.latitude,a.lat);
});
test('session refresh, stale selection, expiry, cancellation and query replacement',async()=>{
 let current=sessionA,now=0,release;
 const core=createCnefePlacesCore({session:async()=>current,clock:()=>now,search:async(_a,q,_c,_l,signal)=>{
  if(q==='Rua Demorada')return new Promise(resolve=>{release=()=>{assert.equal(signal.aborted,true);resolve([a]);};});return [a];
 }});
 const [s]=await core.searchPredictions('Rua Exemplo',code);current={account:'b',token:'b'};await assert.rejects(core.selectPrediction(s,code),/places_cancelled/);
 current=sessionA;const [t]=await core.searchPredictions('Rua Exemplo',code);now=120000;await assert.rejects(core.selectPrediction(t,code),/details_unavailable/);
 const p=core.searchPredictions('Rua Demorada',code);await Promise.resolve();await Promise.resolve();await core.searchPredictions('Rua Exemplo',code);release();await assert.rejects(p,/places_cancelled/);
 core.cancel();await assert.rejects(core.selectPrediction(t,code),/details_unavailable/);
});
test('malformed transport response and auth failure do not trigger fallback',async()=>{
 const core=createCnefePlacesCore({session:async()=>sessionA,search:async()=>[{...a,eligible_for_ride:true}]});
 await assert.rejects(core.searchPredictions('Rua Exemplo',code),/places_invalid_response/);
 const unauth=createCnefePlacesCore({session:async()=>null,search:async()=>{throw Error('unexpected');}});
 await assert.rejects(unauth.searchPredictions('Rua Exemplo',code),/configuration_missing/);
});

test('global search validates every municipal identity and binds selected candidate to original query',async()=>{
 const registry=code=>({'2611101':['Petrolina','PE'],'2207009':['Oeiras','PI']})[code]??null;
 const a1={...a,municipality_code:'2611101'},b1=row(2,{municipality_code:'2207009',municipality:'Oeiras',uf:'PI',lat:-7.02,lng:-42.13});
 let output=[a1,b1];const calls=[];
 const core=createCnefePlacesCore({global:true,registry,session:async()=>sessionA,search:async(...args)=>{calls.push(args);return output}});
 const results=await core.searchPredictions('Rua Exemplo',null);assert.equal(results.length,2);assert.equal(calls[0][2],null);
 const d=await core.selectPrediction(results.find(x=>x.placeId===b1.id),null);assert.equal(d.components.cidade,'Oeiras');assert.equal(d.eligibleForRide,false);assert.equal(d.requiresConfirmation,true);
 await assert.rejects(core.selectPrediction(results[0],'2611101'),/details_unavailable/);
 output=[b1];await assert.rejects(core.searchPredictions('Rua Exemplo','2611101'),/invalid_response/);
 output=[{...b1,municipality:'Picos'}];await assert.rejects(core.searchPredictions('Rua Exemplo',null),/invalid_response/);
});
