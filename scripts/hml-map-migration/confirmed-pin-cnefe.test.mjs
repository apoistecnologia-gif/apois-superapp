import test from 'node:test';
import assert from 'node:assert/strict';
import {confirmedSearchFallback} from './regional-places-core.mjs';
const now=Date.parse('2026-11-30T22:00:00Z');
const point={lat:-9.39,lng:-40.5};
const empty=Error('geocode_empty_result');
const cnefe={source:'ibge_cnefe_street',placeId:'cnefe2022:street:'+'a'.repeat(32),eligibleForRide:false,requiresConfirmation:true,latitude:point.lat,longitude:point.lng,selectedAt:new Date(now).toISOString(),label:'Rua Raulins',components:{cidade:'Petrolina',estado:'PE'}};
test('confirmed CNEFE pin may recover approximate label only after empty reverse',()=>{
 const v=confirmedSearchFallback(cnefe,point,empty,now);
 assert.equal(v.label,'Rua Raulins (aproximado)');assert.equal(v.address,'Rua Raulins (aproximado) · Petrolina');
 assert.equal(v.eligibleForRide,undefined);
});
test('reject stale, moved, malformed, unconfirmed, unknown city or invalid source',()=>{
 for(const d of [{...cnefe,requiresConfirmation:false},{...cnefe,eligibleForRide:true},{...cnefe,placeId:'osm:node:1'},{...cnefe,selectedAt:new Date(now-120001).toISOString()},{...cnefe,selectedAt:new Date(now+1).toISOString()},{...cnefe,source:'google_places'},{...cnefe,components:{cidade:'Petrolina',estado:'BA'}}])assert.equal(confirmedSearchFallback(d,point,empty,now),null);
 assert.equal(confirmedSearchFallback(cnefe,{lat:point.lat+0.001,lng:point.lng},empty,now),null);
});
test('transport, authorization and other failures remain fail closed',()=>{
 for(const e of [Error('geocode_unavailable'),Error('geocode_unauthorized'),Error('network'),null])assert.equal(confirmedSearchFallback(cnefe,point,e,now),null);
});
test('OSM behavior unchanged',()=>{
 const osm={...cnefe,source:'osm_regional',placeId:'osm:node:123'};
 assert.equal(confirmedSearchFallback(osm,point,empty,now).label,'Rua Raulins (aproximado)');
});
