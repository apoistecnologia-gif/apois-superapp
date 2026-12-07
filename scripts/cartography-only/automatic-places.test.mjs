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
 assert.equal(friendlyContext(ibge.secondaryText),'Centro · Itainópolis – PI · Trecho da via');
 assert.equal(friendlyContext(ibge.secondaryText+' · 8,5 km de você (linha reta)'),'Centro · Itainópolis – PI · Trecho da via · 8,5 km de você (linha reta)');
 assert.equal(friendlyContext('Localidade OSM · município não identificado'),'Localidade · Município não identificado');
 assert.equal(friendlyContext('Picos · PI · Rodoviária · 33 km de você (linha reta)'),'Picos · PI · Rodoviária · 33 km de você (linha reta)');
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

test('municipality suffix is not forwarded as a CNEFE street token; OSM keeps the full query',async()=>{
 const seen=[];
 const regional={...provider([],'osm_regional'),async searchPredictions(q){seen.push(['osm',q]);return []}};
 const cnefe={...provider([],'ibge_cnefe_street'),async searchPredictions(q,scope){seen.push(['ibge',q,scope]);return []}};
 const c=make({regional,cnefe});
 for(const [query,street,code] of [
  ['Rua Raul Lins, Petrolina - PE','Rua Raul Lins','2611101'],
  ['Rua 15 Petrolina','Rua 15','2611101'],
  ['56300-000, Petrolina','56300-000','2611101'],
  ['Rua Exemplo, Itainopolis – PI.','Rua Exemplo','2205003'],
  ['Rua Picos','Rua Picos','2205003']
 ]){
  seen.length=0;await c.searchPredictions(query,bias);
  assert.deepEqual(seen,[['osm',query],['ibge',street,code]]);
 }
 for(const query of ['Picos','Petrolina - PI','Petrolina Juazeiro']){
  seen.length=0;await c.searchPredictions(query,bias);
  assert.deepEqual(seen,[['osm',query]]);
 }
});
test('ambiguous GPS near the Petrolina/Juazeiro boundary does not guess a CNEFE municipality',()=>{
 const midpoint={lat:(-9.3891-9.4167)/2,lng:(-40.5031-40.5033)/2};
 assert.equal(inferSearchScope('Rua Exemplo',midpoint),null);
 assert.equal(inferSearchScope('Rua Exemplo, Juazeiro - BA',midpoint),'2918407');
 assert.equal(inferSearchScope('Rua Exemplo',{lat:-9.3891,lng:-40.5031}),'2611101');
 assert.equal(inferSearchScope('Rua Exemplo',{lat:-9.4167,lng:-40.5033}),'2918407');
});

test('exact municipality outranks Juazeiro do Norte even for a closer matching POI',async()=>{
 const ba={...osm,placeId:'osm:v2:way:1057362930:poi',primaryText:'Supermercado Sacola Cheia',secondaryText:'Juazeiro · BA · supermercado',regionalMunicipality:'Juazeiro',regionalUf:'BA',distanceMeters:450000};
 const ce={...osm,placeId:'osm:v2:node:14020839902:poi',primaryText:'Supermercado Juazeiro',secondaryText:'Juazeiro do Norte · CE · supermercado',regionalMunicipality:'Juazeiro do Norte',regionalUf:'CE',distanceMeters:10};
 const rows=await make({regional:provider([ce,ba],'osm_regional'),enabled:false}).searchPredictions('Supermercado Juazeiro',bias);
 assert.equal(rows[0].placeId,ba.placeId);assert.equal(rows.length,1);await assert.rejects(make().selectPrediction(ce),/details_unavailable/);
});

test('explicit POI search never waits for or fails due to street-only CNEFE provider',async()=>{
 const terminal={...osm,placeId:'osm:v2:way:12345:poi',primaryText:'Terminal Rodoviário de Picos',secondaryText:'Picos · PI · rodoviária',regionalMunicipality:'Picos',regionalUf:'PI',distanceMeters:45000};
 let streetCalls=0;
 const failing={...provider([],'ibge_cnefe_street'),async searchPredictions(){streetCalls++;throw Error('places_invalid_response')}};
 const c=make({regional:provider([terminal],'osm_regional'),cnefe:failing});
 for(const q of ['Rodoviária','Rodoviária de Picos','Terminal Rodoviário Picos','Hospital Picos','Farmácia Picos']){
   const rows=await c.searchPredictions(q,bias);assert.equal(rows[0].placeId,terminal.placeId);
 }
 assert.equal(streetCalls,0);
 await assert.rejects(c.searchPredictions('Rua Hospital, Picos',bias),/invalid_response/);
 assert.equal(streetCalls,1);
});

test('explicit scope excludes structured wrong cities and states even if no matching rows',async()=>{
 const wrong={...osm,placeId:'osm:v2:node:700:poi',primaryText:'Hospital',regionalMunicipality:'Juazeiro do Norte',regionalUf:'CE'};
 const badUf={...wrong,placeId:'osm:v2:node:701:poi',regionalMunicipality:'Juazeiro',regionalUf:'CE'};
 const c=make({regional:provider([wrong,badUf],'osm_regional'),enabled:false});
 assert.deepEqual(await c.searchPredictions('Hospital Juazeiro',bias),[]);
 await assert.rejects(c.selectPrediction(wrong),/details_unavailable/);
});

test('regional destinations do not call local CNEFE and reject structured wrong-state or wrong-city rows',async()=>{
 const far={...osm,placeId:'osm:v2:node:812:poi',primaryText:'Hospital Exemplo',regionalMunicipality:'Natal',regionalUf:'RN',distanceMeters:850000};
 const near={...far,placeId:'osm:v2:node:813:poi',regionalMunicipality:'Petrolina',regionalUf:'PE',distanceMeters:30};
 let calls=0;const cnefe={...provider([],'ibge_cnefe_street'),async searchPredictions(){calls++;return []}};
 const c=make({regional:provider([near,far],'osm_regional'),cnefe});
 assert.deepEqual((await c.searchPredictions('Hospital Natal RN',bias)).map(x=>x.placeId),[far.placeId]);
 assert.equal(calls,0);
 assert.equal(inferSearchScope('Rua Exemplo, São Luís - MA',bias),null);
 assert.equal(inferSearchScope('Rua Exemplo, Sao Luis - MA',bias),null);
 assert.equal(inferSearchScope('Rua Exemplo, Juazeiro do Norte - CE',bias),null);
 assert.equal(inferSearchScope('Rua Exemplo, Juazeiro - BA',bias),'2918407');
 const ce={...far,regionalMunicipality:'Juazeiro do Norte',regionalUf:'CE'};
 const ba={...near,regionalMunicipality:'Juazeiro',regionalUf:'BA'};
 const d=make({regional:provider([ba,ce],'osm_regional'),cnefe});
 assert.deepEqual((await d.searchPredictions('Hospital Juazeiro do Norte CE',bias)).map(x=>x.placeId),[ce.placeId]);
});

import {nationalStates,municipalitiesByUf,municipalityByCode,municipalityMatches,resolveMunicipalityQuery,isRegionalCartographyUf} from './national-municipalities.mjs';
test('official offline directory covers all 27 UFs, with unique IBGE identities',()=>{
 assert.equal(nationalStates.length,27);
 const all=nationalStates.flatMap(s=>municipalitiesByUf(s.uf));
 assert.ok(all.length>=5500&&all.length<=5700);
 assert.equal(new Set(all.map(c=>c.code)).size,all.length);
 for(const [uf,name] of [['SP','São Paulo'],['RJ','Rio de Janeiro'],['AM','Manaus'],['RS','Porto Alegre'],['DF','Brasília'],['RR','Boa Vista'],['PI','Itainópolis'],['MA','Imperatriz'],['BA','Juazeiro']]){
  const city=municipalityMatches(name,uf)[0];assert.ok(city,name);
  assert.equal(municipalityByCode(city.code),city);
  assert.ok(municipalitiesByUf(uf).includes(city));
 }
 assert.equal(municipalitiesByUf('XX').length,0);
 assert.equal(municipalityByCode('0000000'),null);
 assert.equal(isRegionalCartographyUf('SP'),false);
 assert.equal(isRegionalCartographyUf('MA'),true);
});
test('national resolver accepts previously unlisted municipalities and preserves street and rural names',()=>{
 for(const [q,city,uf,street] of [['Rua Exemplo, São Paulo - SP','São Paulo','SP','Rua Exemplo'],['Hospital Manaus AM','Manaus','AM','Hospital'],['Hospital Oeiras PI','Oeiras','PI','Hospital'],['Brasília DF','Brasília','DF',''],['Rua Exemplo, Boa Vista RR','Boa Vista','RR','Rua Exemplo']]){
  const x=resolveMunicipalityQuery(q);assert.equal(x.city?.name,city,q);assert.equal(x.city?.uf,uf,q);assert.equal(x.streetQuery,street,q);
 }
 for(const q of ['Vila Barbosa','Rua Picos','Bairro São Paulo'])assert.equal(resolveMunicipalityQuery(q).city,null,q);
 assert.equal(resolveMunicipalityQuery('Bom Jesus').blockLocal,true);
 assert.equal(resolveMunicipalityQuery('Bom Jesus PI').city?.uf,'PI');
 assert.equal(resolveMunicipalityQuery('Petrolina PI').blockLocal,true);
});
test('national identities outside installed coverage do not call either local provider or fabricate coordinates',async()=>{
 let calls=0;
 const notCalled={...provider([],'osm_regional'),async searchPredictions(){calls++;throw Error('unexpected_provider')}};
 const c=make({regional:notCalled,cnefe:notCalled});
 for(const q of ['São Paulo SP','Rua Exemplo, Manaus AM','Hospital Porto Alegre RS','Brasília DF'])assert.deepEqual(await c.searchPredictions(q,bias),[]);
 assert.equal(calls,0);
 assert.equal(inferSearchScope('Rua Exemplo Manaus AM',bias),null);
});
test('newly recognized northeastern municipalities exclude wrong structured municipalities and never query the local CNEFE index',async()=>{
 const right={...osm,placeId:'osm:v2:node:900:poi',primaryText:'Hospital Regional',regionalMunicipality:'Oeiras',regionalUf:'PI'};
 const wrong={...right,placeId:'osm:v2:node:901:poi',regionalMunicipality:'Picos'};
 let calls=0;
 const c=make({regional:provider([wrong,right],'osm_regional'),cnefe:{...provider([],'ibge_cnefe_street'),async searchPredictions(){calls++;return []}}});
 assert.deepEqual((await c.searchPredictions('Hospital Oeiras PI',bias)).map(x=>x.placeId),[right.placeId]);
 assert.equal(calls,0);
});

import {searchPickupDisplay} from './automatic-places.mjs';
test('pickup search header reflects GPS state without pretending an address exists',()=>{
 for(const [label,position,loading,error,expected] of [["Rua Exemplo",{"latitude":-7.4,"longitude":-41.4},false,null,"Rua Exemplo"],[null,{"latitude":-7.4,"longitude":-41.4},false,null,"Localização disponível — endereço não identificado"],[null,{"latitude":-7.4,"longitude":-41.4},true,null,"Localização disponível — endereço não identificado"],[null,null,true,null,"Buscando sua localização..."],[null,null,false,null,"Localização indisponível"],[null,null,true,"GPS indisponível","Localização indisponível"],["Endereço antigo",null,false,null,"Localização indisponível"],[null,{"latitude":NaN,"longitude":0},false,null,"Localização indisponível"]])assert.equal(searchPickupDisplay(label,position,loading,error),expected);
});

test('partial final word prioritizes real local name matches returned by the provider',async()=>{
 const partial={...osm,placeId:'osm:v2:node:415520884:place',primaryText:'Itainópolis',secondaryText:'Itainópolis · PI',regionalMunicipality:'Itainópolis',regionalUf:'PI',distanceMeters:8300};
 const arbitrary={...osm,placeId:'osm:v2:node:999:poi',primaryText:'Outro lugar',secondaryText:'PI',distanceMeters:100};
 const c=make({regional:provider([arbitrary,partial],'osm_regional'),enabled:false});
 assert.equal((await c.searchPredictions('Itai',bias))[0].placeId,partial.placeId);
});

test('Itaí SP and incomplete Itainópolis PI are disambiguated without fabricating a location',async()=>{
 const x=resolveMunicipalityQuery('Itai');
 assert.equal(x.city,null);assert.equal(x.blockLocal,true);
 assert.equal(resolveMunicipalityQuery('Itaí SP').city?.uf,'SP');
 assert.equal(resolveMunicipalityQuery('Itainópolis PI').city?.uf,'PI');
 let osmCalls=0,cnefeCalls=0;
 const c=make({regional:{...provider([],'osm_regional'),async searchPredictions(){osmCalls++;return []}},cnefe:{...provider([],'ibge_cnefe_street'),async searchPredictions(){cnefeCalls++;return []}}});
 await c.searchPredictions('Itai',bias);assert.equal(osmCalls,1);assert.equal(cnefeCalls,0);
 await c.searchPredictions('Itaí SP',bias);assert.equal(osmCalls,1);assert.equal(cnefeCalls,0);
});

import {createCnefePlacesCore} from '../hml-map-migration/cnefe-places-core.mjs';
test('validated CNEFE spelling recovery outranks unrelated nearby OSM without overriding exact matches or ride guards',async()=>{
 const street={id:'cnefe2022:street:'+'b'.repeat(32),source:'IBGE_CNEFE_2022',kind:'street_cluster',precision:'approximate_street_cluster_2022',candidate:true,eligible_for_ride:false,requires_confirmation:true,match_type:'recovered_street_name',label:'RUA RAUL LINS',locality:'',postcode:'',municipality:'Petrolina',uf:'PE',lat:-9.39,lng:-40.50};
 const generic={...osm,placeId:'osm:v2:way:12345:poi',primaryText:'Mercado Central',secondaryText:'Petrolina · PE',regionalMunicipality:'Petrolina',regionalUf:'PE',distanceMeters:10};
 const wrong={...generic,placeId:'osm:v2:way:12346:street',primaryText:'Raulins',regionalMunicipality:'Juazeiro',regionalUf:'BA'};
 const seen=[];
 const cnefe=createCnefePlacesCore({session,search:async(account,q,scope)=>{seen.push(scope);return [street]}});
 const c=make({regional:provider([generic,wrong],'osm_regional'),cnefe});
 for(const q of ['Raulins','Raul Lnis','Rual Lins','Arul Lins']){
  const rows=await c.searchPredictions(q+', Petrolina - PE',bias);
  assert.equal(rows[0].placeId,street.id,q);
  assert.equal(rows.length,2);
  assert.match(rows[0].secondaryText,/Nome sugerido/);
  const selected=await c.selectPrediction(rows[0]);
  assert.equal(selected.eligibleForRide,false);
  assert.equal(selected.requiresConfirmation,true);
 }
 assert.deepEqual(seen,['2611101','2611101','2611101','2611101']);
 const exact={...generic,placeId:'osm:v2:way:12347:street',primaryText:'Raulins'};
 const d=make({regional:provider([generic,exact],'osm_regional'),cnefe});
 assert.equal((await d.searchPredictions('Raulins, Petrolina - PE',bias))[0].placeId,exact.placeId);
});

test('named malls and rural services in all four priority cities use OSM without a street-only dependency',async()=>{
 const observed=[];
 const c=make({regional:{...provider([],'osm_regional'),async searchPredictions(query){observed.push(query);return []}},cnefe:{...provider([],'ibge_cnefe_street'),async searchPredictions(){throw Error('places_invalid_response')}}});
 for(const query of ['River Shopping Petrolina PE','Juá Garden Shopping Juazeiro BA','Hospital Regional Justino Luz Picos PI','Rodoviária de Picos','UBS Vila Barbosa Itainópolis PI','Mercadinho Local Itainópolis PI','Posto de Saúde Itainópolis PI']){
  assert.deepEqual(await c.searchPredictions(query,bias),[]);
 }
 assert.equal(observed.length,7);
 for(const query of ['Rua Shopping, Petrolina PE','Avenida Hospital, Juazeiro BA','Vila Barbosa, Itainópolis PI','Bairro Shopping, Picos PI']){
  await assert.rejects(c.searchPredictions(query,bias),/invalid_response/);
 }
});
test('real CNEFE client core keeps municipality and numeric guards through four composed fixture scopes',async()=>{
 const cases=[
  ['Petrolina','PE','2611101',-9.3891,-40.5031],
  ['Juazeiro','BA','2918407',-9.4167,-40.5033],
  ['Picos','PI','2208007',-7.0769,-41.4667],
  ['Itainópolis','PI','2205003',-7.446,-41.478]
 ];
 for(const [city,uf,scope,lat,lng] of cases){
  const street={id:'cnefe2022:street:'+'c'.repeat(32),source:'IBGE_CNEFE_2022',kind:'street_cluster',precision:'approximate_street_cluster_2022',candidate:true,eligible_for_ride:false,requires_confirmation:true,match_type:'indexed_search',label:'RUA EXEMPLO',locality:'',postcode:'',municipality:city,uf,lat,lng};
  const seen=[];const cnefe=createCnefePlacesCore({session,search:async(account,q,municipality)=>{seen.push({account,q,municipality});return [street]}});
  const c=make({regional:provider([],'osm_regional'),cnefe});
  const rows=await c.searchPredictions('Rua Exemplo, '+city+' '+uf,{lat,lng});
  assert.equal(rows[0].placeId,street.id);assert.deepEqual(seen,[{account:'a',q:'Rua Exemplo',municipality:scope}]);
  const d=await c.selectPrediction(rows[0]);assert.equal(d.eligibleForRide,false);assert.equal(d.requiresConfirmation,true);assert.equal(d.components.cidade,city);
  c.cancel();await assert.rejects(c.selectPrediction(rows[0]),/details_unavailable/);
 }
});
test('combined display does not introduce a dangling separator for empty secondary context',async()=>{
 const c=make({regional:provider([{...osm,secondaryText:''}],'osm_regional'),enabled:false});
 assert.equal((await c.searchPredictions('Vila Barbosa',bias))[0].fullText,'Vila Barbosa');
});

test('empty local street search finds a remote installed city with independent selection cache',async()=>{
 const calls=[];const far={...ibge,placeId:'cnefe2022:street:'+'f'.repeat(32),primaryText:'RUA RAUL LINS',secondaryText:'Petrolina – PE · Rua aproximada · IBGE 2022',distanceMeters:350000};
 const local={...provider([],'ibge_cnefe_street'),async searchPredictions(q,code){calls.push(code);return []}};
 const c=make({regional:provider([],'osm_regional'),cnefe:local,cnefeForScope:code=>({...provider(code==='2611101'?[far]:[],'ibge_cnefe_street'),async searchPredictions(){calls.push(code);return code==='2611101'?[far]:[]},async selectPrediction(p,selected){assert.equal(selected,code);return {...p,placeId:p.placeId,label:p.primaryText,subLabel:p.secondaryText,source:'ibge_cnefe_street',eligibleForRide:false,requiresConfirmation:true}}})});
 const rows=await c.searchPredictions('Rua Raul Lins',bias);assert.equal(rows.length,1);assert.equal(rows[0].primaryText,'Rua Raul Lins');assert.equal((await c.selectPrediction(rows[0])).requiresConfirmation,true);assert.equal(new Set(calls).size,4);
 calls.length=0;assert.deepEqual(await c.searchPredictions('Rua Raul Lins, Itainópolis - PI',bias),[]);assert.deepEqual(calls,['2205003']);
 await assert.rejects(c.selectPrediction(rows[0]),/details_unavailable/);
});

test('street suffix Lins is not silently consumed as a remote municipality',()=>{
 for(const q of ['Rua Raul Lins','Raul Lins','Raulins','Rua Raul L','Rua Raul Lnis']){
  const result=resolveMunicipalityQuery(q);
  assert.equal(result.city,null,q);assert.equal(result.streetQuery,q);assert.equal(result.blockLocal,false,q);
 }
 assert.equal(resolveMunicipalityQuery('Rua Raul, Lins - SP').city?.uf,'SP');
 assert.equal(resolveMunicipalityQuery('Rua Raul Lins Petrolina').city?.uf,'PE');
});
test('irrelevant local results cannot hide remote Raul Lins variants; confirmation and scope preserved',async()=>{
 const far={...ibge,placeId:'cnefe2022:street:'+'f'.repeat(32),primaryText:'RUA RAUL LINS',secondaryText:'Petrolina – PE · Rua aproximada · IBGE 2022',distanceMeters:350000};
 const near={...osm,primaryText:'Mercado Central',distanceMeters:20};
 const calls=[];
 const c=make({regional:provider([near],'osm_regional'),cnefeForScope:code=>({
  ...provider([],'ibge_cnefe_street'),
  async searchPredictions(q){calls.push(code);return code==='2611101'?[{...far,secondaryText:far.secondaryText+(q.includes('Lnis')?' · Nome sugerido':'')}]:[]},
  async selectPrediction(p,selected){assert.equal(selected,code);return {placeId:p.placeId,label:p.primaryText,subLabel:p.secondaryText,source:'ibge_cnefe_street',eligibleForRide:false,requiresConfirmation:true}}
 })});
 for(const q of ['Rua Raul Lins','Raul Lins','Rua Raulins','Raulins','Rua Raul L','Rua Raul Lnis']){
  calls.length=0;const rows=await c.searchPredictions(q,bias);
  assert.equal(rows[0].placeId,far.placeId,q);assert.equal(calls.length,3);
  const d=await c.selectPrediction(rows[0]);assert.equal(d.requiresConfirmation,true);assert.equal(d.eligibleForRide,false);
 }
 calls.length=0;await c.searchPredictions('Rua Raul Lins, Itainópolis PI',bias);assert.equal(calls.length,0);
 calls.length=0;await c.searchPredictions('Hospital',bias);assert.equal(calls.length,0);
 calls.length=0;await c.searchPredictions('Rua Raul Lins 12',bias);assert.equal(calls.length,0);
});
test('matching local name avoids fan-out',async()=>{
 const near={...ibge,primaryText:'RUA RAUL LINS'};
 let calls=0;
 const c=make({regional:provider([],'osm_regional'),cnefe:provider([near],'ibge_cnefe_street'),cnefeForScope:()=>{calls++;throw Error('unexpected_scope')}});
 assert.equal((await c.searchPredictions('Raulins',bias))[0].placeId,near.placeId);assert.equal(calls,0);
});
test('remote fallback authorization failure cannot be masked by local noise',async()=>{
 const c=make({cnefeForScope:()=>({...provider([],'ibge_cnefe_street'),async searchPredictions(){throw Error('places_auth_required')}})});
 await assert.rejects(c.searchPredictions('Rua Raul Lins',bias),/auth_required/);
});

test('global coordinator sends one query, independent of GPS; explicit city remains scoped',async()=>{
 const calls=[];const far={...ibge,primaryText:'RUA RAUL LINS',secondaryText:'Petrolina – PE · Rua aproximada',regionalMunicipality:'Petrolina',regionalUf:'PE',distanceMeters:350000};
 const local={...osm,primaryText:'Mercado Central',distanceMeters:20};
 const c=make({globalCnefe:true,regional:provider([local],'osm_regional'),cnefe:{...provider([far],'ibge_cnefe_street'),async searchPredictions(q,code){calls.push([q,code]);return [far]}},cnefeForScope:()=>{throw Error('no fan-out')}});
 assert.equal((await c.searchPredictions('Raulins',bias))[0].placeId,far.placeId);assert.deepEqual(calls,[['Raulins',null]]);
 assert.equal((await c.selectPrediction(far)).requiresConfirmation,true);
 calls.length=0;await c.searchPredictions('Rua Exemplo, Oeiras - PI',bias);assert.deepEqual(calls,[['Rua Exemplo','2207009']]);
 calls.length=0;await c.searchPredictions('Hospital',bias);assert.equal(calls.length,0);
});

test('public locality source only for eligible reference queries, never a POI or road',async()=>{
 const calls=[],reference={placeId:'geonames:3399115',primaryText:'Riacho da Gameleira',secondaryText:'Município não identificado · PI · GeoNames',regionalMunicipality:'',regionalUf:'PI'};
 const l={cancel(){},async searchPredictions(q,scope){calls.push([q,scope]);return [reference]},async selectPrediction(p){return {placeId:p.placeId,label:p.primaryText,subLabel:p.secondaryText,source:'apois_locality_reference',eligibleForRide:false,requiresConfirmation:true}}};
 const c=make({regional:provider([],'osm_regional'),cnefe:provider([],'ibge_cnefe_street'),globalCnefe:true,locality:l});
 const rows=await c.searchPredictions('Riacho da Gameleira',bias);assert.ok(rows.some(x=>x.placeId===reference.placeId));assert.deepEqual(calls,[['Riacho da Gameleira',null]]);
 assert.equal((await c.selectPrediction(reference)).requiresConfirmation,true);
 calls.length=0;await c.searchPredictions('Rua Raul Lins',bias);await c.searchPredictions('Hospital',bias);assert.equal(calls.length,0);
});

test('hydrographic names with municipal homonyms retain the full name; explicit city still scopes',()=>{
 for(const q of ['Riacho da Gameleira','Rio Picos','Lagoa de Petrolina']){const c=resolveMunicipalityQuery(q);assert.equal(c.city,null,q);assert.equal(c.streetQuery,q);assert.equal(c.blockLocal,false);}
 const c=resolveMunicipalityQuery('Riacho da Gameleira, Itainópolis - PI');assert.equal(c.city?.code,'2205003');assert.equal(c.streetQuery,'Riacho da Gameleira');
});

test('exact numbered matches preempt approximate street suggestions; disabled provider preserves old path',async()=>{
 const p={placeId:'cnefe2022:address:2205003:1:0',primaryText:'Rua Exemplo, 125',secondaryText:'Itainópolis'};
 const core=make({exact:{cancel(){},async searchPredictions(q,scope){assert.equal(scope,'2205003');return [p]},async selectPrediction(){return {placeId:p.placeId,source:'ibge_cnefe_address',eligibleForRide:false,requiresConfirmation:false}}}});
 const found=await core.searchPredictions('Rua Exemplo 125, Itainópolis - PI',bias);assert.deepEqual(found,[p]);assert.equal((await core.selectPrediction(p)).requiresConfirmation,false);
});

test('explicit national address reaches exact provider outside regional coverage, never local fallback',async()=>{
 let calls=0;const no={...provider([],'osm_regional'),async searchPredictions(){throw Error('regional fallback called')}};
 const id='cnefe2022:address:3550308:1:0',p={placeId:id,primaryText:'Rua Exemplo, 125',secondaryText:'São Paulo'};let result=[p];
 const exact={cancel(){},async searchPredictions(q,scope){calls++;assert.equal(scope,'3550308');assert.equal(q,'Rua Exemplo 125');return result},async selectPrediction(_,scope){assert.equal(scope,'3550308');return {placeId:id,source:'ibge_cnefe_address',eligibleForRide:false,requiresConfirmation:false}}};
 const c=make({regional:no,cnefe:no,exact});assert.deepEqual(await c.searchPredictions('Rua Exemplo 125, São Paulo - SP',bias),[p]);assert.equal((await c.selectPrediction(p)).eligibleForRide,false);
 result=[];assert.deepEqual(await c.searchPredictions('Rua Exemplo 125, São Paulo - SP',bias),[]);assert.equal(calls,2);await assert.rejects(c.selectPrediction(p),/details_unavailable/);
 result=[{...p,placeId:'cnefe2022:address:2205003:1:0'}];await assert.rejects(c.searchPredictions('Rua Exemplo 125, São Paulo - SP',bias),/invalid_response/);
});

test('postal code after an explicit city preserves municipality and reaches the exact lookup',async()=>{
 const id='cnefe2022:address:3550308:1:0',p={placeId:id,primaryText:'Rua Exemplo, 125',secondaryText:'São Paulo'};
 const exact={cancel(){},async searchPredictions(q,scope){assert.equal(q,'Rua Exemplo 125 CEP 12345-678');assert.equal(scope,'3550308');return [p]}};
 const no={...provider([],'osm_regional'),async searchPredictions(){throw Error('unexpected regional fallback')}};
 const c=make({exact,regional:no,cnefe:no});
 assert.deepEqual(await c.searchPredictions('Rua Exemplo 125, São Paulo - SP, CEP 12345-678',bias),[p]);
});
