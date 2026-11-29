import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegionalPlacesCore,regionalSuggestions,regionalDetails,confirmedSearchFallback} from './regional-places-core.mjs';
const row=(id,lat,lng,more={})=>({osm_node_id:String(id),kind:'place',label:'Picos',city:null,neighborhood:null,lat,lng,eligible_for_ride:false,...more});
const a=row(1,-7.0769,-41.4667),b=row(2,-9.40,-40.5),c=row(3,-7.0769,-41.4667);
const sessionA={account:'a',token:'access-a'},sessionB={account:'b',token:'access-b'};
test('exact duplicate collapses, homonyms remain distinct, GPS bias ranks actual nearby location',()=>{
 const s=regionalSuggestions([b,c,a],'Picos',{lat:a.lat,lng:a.lng});
 assert.equal(s.length,2);
 assert.equal(s[0].row.lat,a.lat);
 assert.equal(s[0].suggestion.distanceMeters,0);
 assert.match(s[0].suggestion.secondaryText,/Localidade OSM/);
 assert.notEqual(s[0].suggestion.secondaryText,s[1].suggestion.secondaryText);
});
test('exact accent-insensitive matches first; no city/state invented',()=>{
 const x=row(4,-9.4,-40.5,{label:'São José',city:'Petrolina'});
 const y=row(5,-9.4,-40.51,{label:'São José do Egito'});
 assert.equal(regionalSuggestions([y,x],'Sao Jose')[0].row.osm_node_id,'4');
 const d=regionalDetails(x,new Date(0));
 assert.equal(d.components.cidade,'Petrolina');
 assert.equal(d.components.estado,undefined);
 assert.equal(d.source,'osm_regional');assert.equal(d.eligibleForRide,false);
});
test('invalid coordinates and eligibility claims rejected',()=>{
 for(const x of [row(1,0,0),{...a,eligible_for_ride:true},{...a,osm_node_id:'bad'}])
   assert.throws(()=>regionalSuggestions([x],'Picos'),/places_invalid_response/);
});
test('select only server results for current session; client-supplied coordinates ignored',async()=>{
 let identity=sessionA;
 const core=createRegionalPlacesCore({session:async()=>identity,search:async()=>[a]});
 const [s]=await core.searchPredictions('Picos');
 const d=await core.selectPrediction({...s,lat:0,lng:0,place:{lat:0}});
 assert.equal(d.latitude,a.lat);
 await assert.rejects(core.selectPrediction({placeId:'osm:node:99'}),/places_details_unavailable/);
 identity=sessionB;
 await assert.rejects(core.selectPrediction(s),/places_cancelled/);
});
test('cancel in-flight search and clear selection on query replacement',async()=>{
 let release;
 const core=createRegionalPlacesCore({session:async()=>sessionA,search:async(_a,q,_l,signal)=>{
  if(q==='Picos')return new Promise(resolve=>{release=()=>{assert.equal(signal.aborted,true);resolve([a]);};});
  return [b];
 }});
 const pending=core.searchPredictions('Picos');
 await Promise.resolve();await Promise.resolve();
 const newer=await core.searchPredictions('Outro');
 release();await assert.rejects(pending,/places_cancelled/);
 assert.equal((await core.selectPrediction(newer[0])).latitude,b.lat);
 core.cancel();await assert.rejects(core.selectPrediction(newer[0]),/places_details_unavailable/);
});
test('expired selection and token refresh cannot replay a stale result',async()=>{
 let now=0,identity=sessionA;
 const core=createRegionalPlacesCore({session:async()=>identity,search:async()=>[a],clock:()=>now});
 const [s]=await core.searchPredictions('Picos');now=120001;
 await assert.rejects(core.selectPrediction(s),/places_details_unavailable/);
 now=0;const [t]=await core.searchPredictions('Picos');identity={...sessionA,token:'new'};
 await assert.rejects(core.selectPrediction(t),/places_cancelled/);
});

test('explicit confirmation falls back to verified search label only for empty reverse and same pin',()=>{
 const d=regionalDetails(a,new Date(1000));const p={lat:a.lat,lng:a.lng};const empty=Error('geocode_empty_result');
 assert.deepEqual(confirmedSearchFallback(d,p,empty,1100),{label:'Picos (aproximado)',address:'Picos (aproximado)',subLabel:'',components:{}});
 for(const error of ['geocode_timeout','geocode_authentication_required','geocode_service_unavailable','geocode_invalid_response'])assert.equal(confirmedSearchFallback(d,p,Error(error),1100),null);
 assert.equal(confirmedSearchFallback(d,{lat:p.lat+.001,lng:p.lng},empty,1100),null);
 assert.equal(confirmedSearchFallback(d,p,empty,121001),null);
 assert.equal(confirmedSearchFallback({...d,eligibleForRide:true},p,empty,1100),null);
 assert.equal(confirmedSearchFallback({...d,source:'map_selection'},p,empty,1100),null);
});
