import test from 'node:test';
import assert from 'node:assert/strict';
import {createScopedPlacesCoordinator,CNEFE_MUNICIPALITIES} from './scoped-places-coordinator.mjs';
const osm={placeId:'osm:node:123'},ibge={placeId:'cnefe2022:street:'+'a'.repeat(32)};
const fixture=(row,source)=>({cancel(){},async searchPredictions(){return [row]},async selectPrediction(){return {...row,source,eligibleForRide:false,requiresConfirmation:true}}});
test('original regional path is default, explicit pilot city selects IBGE',async()=>{
 const calls=[];const regional=fixture(osm,'osm_regional'),cnefe=fixture(ibge,'ibge_cnefe_street');
 cnefe.searchPredictions=async(q,city,bias)=>{calls.push([q,city,bias]);return [ibge]};
 const p=createScopedPlacesCoordinator({regional,cnefe,enabled:true});
 assert.deepEqual(await p.searchPredictions('Rua Exemplo'),[osm]);
 assert.equal((await p.selectPrediction(osm)).source,'osm_regional');
 for(const {code} of CNEFE_MUNICIPALITIES){p.setMunicipality(code);assert.deepEqual(await p.searchPredictions('Rua Exemplo'),[ibge]);assert.equal((await p.selectPrediction(ibge)).eligibleForRide,false);}
 assert.deepEqual(calls.map(c=>c[1]),CNEFE_MUNICIPALITIES.map(c=>c.code));
 p.setMunicipality(null);await assert.rejects(p.selectPrediction(ibge),/details_unavailable/);
 assert.deepEqual(await p.searchPredictions('Rua Exemplo'),[osm]);
});
test('disabled and unknown scope never activate IBGE',()=>{
 const regional=fixture(osm,'osm_regional');
 assert.throws(()=>createScopedPlacesCoordinator({regional}).setMunicipality('2611101'),/municipality_required/);
 const p=createScopedPlacesCoordinator({regional,cnefe:fixture(ibge,'ibge_cnefe_street'),enabled:true});
 assert.throws(()=>p.setMunicipality('unknown'),/municipality_required/);
 assert.equal(p.getMunicipality(),null);
});
test('switching city invalidates pending search and old selection',async()=>{
 let resolve;const cnefe=fixture(ibge,'ibge_cnefe_street');
 cnefe.searchPredictions=()=>new Promise(r=>{resolve=r});
 const p=createScopedPlacesCoordinator({regional:fixture(osm,'osm_regional'),cnefe,enabled:true});
 p.setMunicipality('2611101');const pending=p.searchPredictions('Rua Exemplo');
 p.setMunicipality('2208007');resolve([ibge]);await assert.rejects(pending,/cancelled/);
 await assert.rejects(p.selectPrediction(ibge),/details_unavailable/);
});
test('no silent fallback on failure, no ride-eligible or mixed-source results',async()=>{
 let regionalCalls=0;const regional=fixture(osm,'osm_regional'),cnefe=fixture(ibge,'ibge_cnefe_street');
 regional.searchPredictions=async()=>{regionalCalls++;return [osm]};
 const p=createScopedPlacesCoordinator({regional,cnefe,enabled:true});p.setMunicipality('2611101');
 cnefe.searchPredictions=async()=>{throw Error('places_rate_limited')};
 await assert.rejects(p.searchPredictions('Rua Exemplo'),/rate_limited/);assert.equal(regionalCalls,0);
 cnefe.searchPredictions=async()=>[osm];await assert.rejects(p.searchPredictions('Rua Exemplo'),/invalid_response/);
 cnefe.searchPredictions=async()=>[ibge];await p.searchPredictions('Rua Exemplo');
 cnefe.selectPrediction=async()=>({...ibge,source:'ibge_cnefe_street',eligibleForRide:true,requiresConfirmation:true});
 await assert.rejects(p.selectPrediction(ibge),/invalid_location/);
});
