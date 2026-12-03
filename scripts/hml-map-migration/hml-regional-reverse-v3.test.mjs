import test from 'node:test';
import assert from 'node:assert/strict';
import {ORIGIN,parseReverseV3,createReverseClient} from './hml-regional-reverse-client.ts';
const point={lat:-5.5255,lng:-47.477};
const ref={id:'way:123',label:'Rua Teste',city:'Imperatriz',uf:'MA',distance_m:7,source:'OSM_VALHALLA',kind:'road_geometry'};
const body={source:'APOIS_OWN_REVERSE_V3',status:'nearby_road_reference',reference:ref,approximate:true,requires_confirmation:true,eligible_for_ride:false};
test('V3 reference never supplies a GPS replacement',()=>{const r=parseReverseV3(body,point);assert.equal(r.point,null);assert.equal(r.referenceSource,'OSM_VALHALLA');assert.equal(r.eligibleForRide,false);for(const x of [{...body,eligible_for_ride:true},{...body,reference:{...ref,lat:point.lat}},{...body,reference:{...ref,distance_m:51}},{...body,reference:{...ref,label:'Estrada Sem Nome'}},{...body,reference:{...ref,kind:'numbered_address'}},{...body,reference:{...ref,uf:'SP'}}])assert.throws(()=>parseReverseV3(x,point));});
test('ambiguous or unavailable means no invented address',()=>{assert.throws(()=>parseReverseV3({...body,status:'ambiguous',reference:null},point),/geocode_empty_result/);assert.throws(()=>parseReverseV3({...body,status:'unavailable',reference:null},point),/geocode_service_unavailable/);});
test('explicit V3 version and no external or V1 retry',async()=>{let calls=0;const session={access_token:'a.b.c',user:{id:'11111111-1111-4111-8111-111111111111'}};const lookup=createReverseClient({origin:ORIGIN,version:3,session:async()=>session,send:async(url,opts)=>{calls++;assert.match(url,/\/maps\/v3\/reverse\?/);assert.equal(opts.headers.Authorization,'Bearer a.b.c');return Response.json(body)}});assert.equal((await lookup(point)).point,null);assert.equal(calls,1);});
