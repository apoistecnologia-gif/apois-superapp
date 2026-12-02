import test from 'node:test';import assert from 'node:assert/strict';
import {createAutomaticPlacesCoordinator,inferSearchScope,friendlyPlaceLabel,friendlyContext,visualVehiclePosition} from './automatic-places.mjs';
const bias={lat:-7.446,lng:-41.478},osm={placeId:'osm:node:12',primaryText:'Vila Barbosa',secondaryText:'Localidade OSM · município não identificado',distanceMeters:2400},ibge={placeId:'cnefe2022:street:'+'a'.repeat(32),primaryText:'RUA SEM DENOMINACAO 11',secondaryText:'Localidade: CENTRO · Itainópolis – PI · Rua aproximada · IBGE 2022',distanceMeters:7700};
const session=async()=>({account:'a',token:'t'});
const provider=(rows,source)=>({cancel(){},async searchPredictions(){return rows},async selectPrediction(p){return {placeId:p.placeId,label:p.primaryText,subLabel:p.secondaryText,source,eligibleForRide:false,...(source==='ibge_cnefe_street'?{requiresConfirmation:true}:{})}}});
const make=(o={})=>createAutomaticPlacesCoordinator({regional:provider([osm],'osm_regional'),cnefe:provider([ibge],'ibge_cnefe_street'),enabled:true,session,...o});
test('explicit supported municipality overrides GPS; rural local bias infers Itainopolis',()=>{
 assert.equal(inferSearchScope('Centro, Itainópolis – PI.'), '2205003');
 assert.equal(inferSearchScope('Rua Exemplo',bias),'2205003');
 assert.equal(inferSearchScope('Rua Exemplo Petrolina',bias),'2611101');
 assert.equal(inferSearchScope('Rua Exemplo',{lat:-3.7,lng:-38.5}),null);
});
test('unifies candidates with local-first ordering and selection routed to the original source',async()=>{
 const c=make();const items=await c.searchPredictions('Centro',bias);
 assert.equal(items.length,2);assert.equal(items[0].placeId,ibge.placeId);
 const d=await c.selectPrediction(items[0]);assert.equal(d.requiresConfirmation,true);assert.equal(d.eligibleForRide,false);
 assert.equal((await c.selectPrediction(items[1])).source,'osm_regional');
 assert.match(items[0].primaryText,/Rua sem nome oficial \(11\)/);
});
test('far homonyms are not discarded but rank below local results',async()=>{
 const far={...osm,placeId:'osm:node:34',primaryText:'Vila Barbosa',secondaryText:'Fortaleza',distanceMeters:520800};
 const c=make({regional:provider([far,osm],'osm_regional')});
 const rows=await c.searchPredictions('Vila Barbosa',bias);
 assert.equal(rows[0].placeId,osm.placeId);assert.equal(rows.at(-1).placeId,far.placeId);
});
test('session rotation and stale selection fail closed',async()=>{
 const c=make();const items=await c.searchPredictions('Centro',bias);c.cancel();
 await assert.rejects(c.selectPrediction(items[0]),/details_unavailable/);
 let n=0;await assert.rejects(make({session:async()=>({account:'a',token:++n===1?'t':'u'})}).searchPredictions('Centro',bias),/cancelled/);
});
test('one empty source can be complemented; auth failure is never hidden',async()=>{
 assert.equal((await make({regional:provider([],'osm_regional')}).searchPredictions('Centro',bias)).length,1);
 const denied={...provider([],'osm_regional'),searchPredictions:async()=>{throw Error('places_auth_required')}};
 await assert.rejects(make({regional:denied}).searchPredictions('Centro',bias),/auth_required/);
});
test('presentation never invents street numbers or vehicle category',()=>{
 assert.equal(friendlyPlaceLabel('RUA SEM DENOMINACAO 11'),'Rua sem nome oficial (11)');
 assert.match(friendlyContext(ibge.secondaryText),/Localização aproximada/);
 for(const k of ['moto','motos'])assert.equal(visualVehiclePosition(k),'25%');
 for(const k of ['carro','carros'])assert.equal(visualVehiclePosition(k),'0%');
 assert.equal(visualVehiclePosition('unknown'),null);
});

test('bare Picos query prefers the named city instead of a nearby rural street',async()=>{
 const town={...osm,placeId:'osm:node:101',primaryText:'Picos',secondaryText:'Município não identificado',distanceMeters:41000};
 const rural={...osm,placeId:'osm:node:102',primaryText:'Vila Rural',secondaryText:'Picos – PI',distanceMeters:100};
 const rows=await make({regional:provider([rural,town],'osm_regional')}).searchPredictions('Picos',bias);
 assert.equal(rows[0].placeId,town.placeId);
});
test('Rodoviária de Picos prioritizes named terminal in the explicitly requested municipality',async()=>{
 const rural={...osm,placeId:'osm:node:103',primaryText:'Vila Rural',secondaryText:'Picos – PI',distanceMeters:100};
 const station={...osm,placeId:'osm:node:104',primaryText:'Terminal Rodoviário',secondaryText:'Centro · Picos – PI',distanceMeters:45000};
 const other={...osm,placeId:'osm:node:105',primaryText:'Rodoviária',secondaryText:'Petrolina – PE',distanceMeters:20};
 const rows=await make({regional:provider([rural,other,station],'osm_regional')}).searchPredictions('Rodoviária de Picos',bias);
 assert.equal(rows[0].placeId,station.placeId);
 assert.ok(rows.some(r=>r.placeId===other.placeId));
});
