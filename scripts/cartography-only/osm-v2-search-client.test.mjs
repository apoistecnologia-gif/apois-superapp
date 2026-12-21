import test from 'node:test';
import assert from 'node:assert/strict';
import {createOsmV2SearchClient} from './osm-v2-search-client.mjs';
import {createRegionalPlacesCore,confirmedSearchFallback} from '../hml-map-migration/regional-places-core.mjs';
import {createAutomaticPlacesCoordinator} from './automatic-places.mjs';
const origin='https://cartografia-hml.apoisbrasil.com.br',id={account:'a',token:'qa.only.fixture'};
const row={osm_type:'relation',osm_id:'700',kind:'poi',label:'Terminal Municipal',street:'',house_number:'',city:'Picos',uf:'PI',neighborhood:'',postcode:'',category:'rodoviária',geometry:'Polygon',place_type:'',lat:-7.08,lng:-41.46,candidate:true,eligible_for_ride:false,requires_confirmation:true};
test('V2 real object IDs survive selection, coarse bias and manual pin confirmation',async()=>{
 let identity=id,rows=[row,{...row,osm_type:'way',kind:'street',label:'Rua Exemplo'}];
 const session=async()=>identity;
 const search=createOsmV2SearchClient({origin,session,send:async(url,opts)=>{
  assert.equal(opts.headers.accept,'application/vnd.apois.address-v1+json, application/json');
  assert.deepEqual([...new URL(url).searchParams.keys()].sort(),['lat','limit','lng','q']);
  const u=new URL(url);assert.equal(u.pathname,'/maps/v2/search');assert.equal(u.searchParams.get('lat'),'-7.08');assert.equal(opts.headers.authorization,'Bearer '+id.token);return Response.json({source:'OSM_PBF_V2',candidate:true,rows});
 }});
 const regional=createRegionalPlacesCore({session,search});
 const combined=createAutomaticPlacesCoordinator({regional,session});
 const result=await combined.searchPredictions('Rodoviária de Picos',{lat:-7.0813,lng:-41.4618});
 assert.equal(result[0].placeId,'osm:v2:relation:700:poi');assert.equal(result[1].placeId,'osm:v2:way:700:street');
 const d=await combined.selectPrediction({...result[0],lat:0,lng:0});
 assert.equal(d.latitude,row.lat);assert.equal(d.requiresConfirmation,true);assert.equal(d.eligibleForRide,false);
 assert.ok(confirmedSearchFallback(d,{lat:row.lat,lng:row.lng},Error('geocode_empty_result')));
 identity={...id,token:'new.only.fixture'};await assert.rejects(combined.selectPrediction(result[0]),/cancelled/);
 identity=id;rows=[{...row,eligible_for_ride:true}];await assert.rejects(combined.searchPredictions('Rodoviária de Picos',{lat:-7.0813,lng:-41.4618}),/invalid_response/);
});
test('V2 cannot silently accept a legacy payload or an unauthorized response',async()=>{
 for(const [reply,code] of [[Response.json({}, {status:401}),'auth_required'],[Response.json({source:'OSM_PBF',candidate:true,rows:[]}),'invalid_response']]){
  const search=createOsmV2SearchClient({origin,session:async()=>id,send:async()=>reply});
  await assert.rejects(search('a','Picos',20),new RegExp(code));
 }
});

test('same real object may have address and POI roles without lost rows or implicit confirmation',async()=>{
 const rows=[{...row,osm_type:'node',osm_id:'13450590201',kind:'address',label:'Rua 15, 7',city:'Petrolina',uf:'PE',category:'',lat:-9.38,lng:-40.50},{...row,osm_type:'node',osm_id:'13450590201',kind:'poi',label:'HortiFruti Gadêlha',city:'Petrolina',uf:'PE',category:'marketplace',lat:-9.38,lng:-40.50}];
 const session=async()=>id;const regional=createRegionalPlacesCore({session,search:async()=>rows});
 const combined=createAutomaticPlacesCoordinator({regional,session});
 const results=await combined.searchPredictions('56309-412');assert.equal(results.length,2);
 assert.deepEqual(new Set(results.map(r=>r.placeId)),new Set(['osm:v2:node:13450590201:address','osm:v2:node:13450590201:poi']));
 for(const r of results){const d=await combined.selectPrediction(r);assert.equal(d.requiresConfirmation,true);assert.equal(d.eligibleForRide,false);assert.equal(confirmedSearchFallback({...d,requiresConfirmation:false},{lat:d.latitude,lng:d.longitude},Error('geocode_empty_result')),null);}
});

test('western Maranhão candidate remains selectable only as approximate discovery',async()=>{
 const west={...row,osm_type:'node',osm_id:'900',kind:'place',label:'Imperatriz',city:'Imperatriz',uf:'MA',category:'',place_type:'city',lat:-5.5255,lng:-47.477};
 const session=async()=>id;
 const search=createOsmV2SearchClient({origin,session,send:async(url)=>{
  const u=new URL(url);assert.equal(u.searchParams.get('lng'),'-47.48');
  return Response.json({source:'OSM_PBF_V2',candidate:true,rows:[west]});
 }});
 const core=createAutomaticPlacesCoordinator({regional:createRegionalPlacesCore({session,search}),session});
 const rows=await core.searchPredictions('Imperatriz MA',{lat:west.lat,lng:west.lng});
 assert.equal(rows.length,1);
 const selected=await core.selectPrediction(rows[0]);
 assert.equal(selected.longitude,west.lng);
 assert.equal(selected.eligibleForRide,false);
 assert.equal(selected.requiresConfirmation,true);
});
