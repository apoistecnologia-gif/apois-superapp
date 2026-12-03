import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegionalPlacesCore,regionalSuggestions,regionalDetails,confirmedSearchFallback,normalizeRegionalQuery,groupRegionalSuggestions} from './regional-places-core.mjs';
const row=(id,lat,lng,more={})=>({osm_node_id:String(id),kind:'place',label:'Picos',city:null,neighborhood:null,lat,lng,eligible_for_ride:false,...more});
const a=row(1,-7.0769,-41.4667),b=row(2,-9.40,-40.5),c=row(3,-7.0769,-41.4667);
const sessionA={account:'a',token:'access-a'},sessionB={account:'b',token:'access-b'};
test('exact duplicate collapses, homonyms remain distinct, GPS bias ranks actual nearby location',()=>{
 const s=regionalSuggestions([b,c,a],'Picos',{lat:a.lat,lng:a.lng});
 assert.equal(s.length,2);
 assert.equal(s[0].row.lat,a.lat);
 assert.equal(s[0].suggestion.distanceMeters,0);
 assert.match(s[0].suggestion.secondaryText,/Localidade · Confira a localização no mapa/);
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

test('street abbreviations and fallback preserve query and authenticated selection',async()=>{
 assert.equal(normalizeRegionalQuery('  Av.  São José, 12 '),'Avenida São José, 12');
 assert.equal(normalizeRegionalQuery('Rua Raul Lins'),'Rua Raul Lins');
 assert.equal(normalizeRegionalQuery('R. Raul Lins'),'Rua Raul Lins');
 assert.equal(normalizeRegionalQuery('Petrolina PE'),'Petrolina PE');
 const queries=[];
 const core=createRegionalPlacesCore({session:async()=>sessionA,search:async(_a,q)=>{queries.push(q);return q.startsWith('Rua')?[]:[a];}});
 const [item]=await core.searchPredictions('R. Raul Lins');
 assert.deepEqual(queries,['Rua Raul Lins','R. Raul Lins']);
 assert.equal((await core.selectPrediction(item)).latitude,a.lat);
});
test('nearby known-context locality duplicates collapse, distinct addresses and homonyms remain',()=>{
 const rows=[row(10,-9.4,-40.5,{city:'Petrolina'}),row(11,-9.4001,-40.5001,{city:'Petrolina'}),row(12,-9.4001,-40.5001,{city:'Juazeiro'}),row(13,-9.4,-40.5,{kind:'address',city:'Petrolina'}),row(14,-9.4001,-40.5001,{kind:'address',city:'Petrolina'})];
 assert.equal(regionalSuggestions(rows,'Picos',{lat:-9.4,lng:-40.5}).length,4);
 const unknown=regionalSuggestions([a,b],'Picos',{lat:a.lat,lng:a.lng});
 assert.match(unknown[0].suggestion.secondaryText,/Confira a localização no mapa.*0 m de você \(linha reta\)/);
 assert.doesNotMatch(unknown[1].suggestion.secondaryText,/-\d+\.\d+/);
 assert.equal(regionalDetails(unknown[0].row,new Date(0)).components.cidade,undefined);
 assert.equal(regionalDetails(unknown[1].row,new Date(0)).components.cidade,undefined);
});
test('exact label and prefix outrank arbitrary matching tokens',()=>{
 const x=row(20,-7.08,-41.46,{label:'Petrolina'});
 const y=row(21,-7.08,-41.46,{label:'Petrolina de Teste'});
 const z=row(22,-7.08,-41.46,{label:'Bairro Petrolina'});
 assert.deepEqual(regionalSuggestions([z,y,x],'Petrolina').map(v=>v.row.osm_node_id),['20','21','22']);
});

test('known-context distant results retain straight-line distance and neighbourhood-only is not a city',()=>{
 const far=row(31,-7.8934388,-40.0883136,{label:'Rua Exemplo',kind:'address',city:'Município informado'});
 const near=row(32,-9.38,-40.49,{label:'Rua Exemplo',kind:'address',neighborhood:'Bairro Exemplo'});
 const [local,remote]=regionalSuggestions([far,near],'Rua Exemplo',{lat:-9.3817334,lng:-40.4968875});
 assert.equal(local.row.osm_node_id,'32');
 assert.match(local.suggestion.secondaryText,/Bairro Exemplo.*Confira a localização no mapa.*linha reta/);
 assert.match(remote.suggestion.secondaryText,/Município informado.*171,5 km de você \(linha reta\)/);
 assert.equal(regionalDetails(near,new Date(0)).components.cidade,undefined);
 assert.doesNotMatch(regionalDetails(far,new Date(0)).subLabel,/de você/);
});

 test('POI category presentation uses Portuguese and preserves node/polygon identities',()=>{
 const p={...a,osm_type:'node',osm_id:'501',kind:'poi',label:'Loja Exemplo',category:'car_repair',city:'Picos',uf:'PI',candidate:true,requires_confirmation:true};
 const duplicate={...p,osm_type:'way',osm_id:'502',lat:p.lat+.0001};
 const distant={...p,osm_id:'503',lat:p.lat+.01};
 const unknown={...p,osm_id:'504',label:'Outro local',category:'unrecognized_tag'};
 const rows=regionalSuggestions([p,duplicate,distant,unknown],'Loja Exemplo');
 assert.equal(rows.length,4);assert.equal(groupRegionalSuggestions(rows.map(x=>x.suggestion)).length,3);assert.match(rows[0].suggestion.secondaryText,/Oficina mecânica/);
 assert.match(rows.find(x=>x.row.osm_id==='504').suggestion.secondaryText,/Estabelecimento/);
 assert.doesNotMatch(rows.find(x=>x.row.osm_id==='504').suggestion.secondaryText,/unrecognized_tag/);
 assert.match(regionalDetails(p).subLabel,/Oficina mecânica/);
 });

test('nearby references group without losing original IDs, including shopping areas and named terminals',()=>{
 const poi=(id,type,label,category,lat,lng,kind='poi')=>({...a,osm_type:type,osm_id:String(id),kind,label,category,lat,lng,city:'Município QA',uf:'PI',geometry:type==='node'?'Point':'MultiPolygon',candidate:true,requires_confirmation:true});
 const rows=[
 poi(701,'node','Terminal municipal','rodoviária',-7.0783,-41.4619),
 poi(702,'way','Terminal nome oficial','rodoviária',-7.0778,-41.4617),
 poi(703,'way','Shopping Exemplo','mall',-7.079,-41.46),
 poi(704,'relation','Shopping Exemplo','',-7.079,-41.4602,'place'),
 poi(705,'way','Shopping Exemplo','mall',-7.0794,-41.4601),
 poi(706,'node','Cinema Shopping Exemplo','cinema',-7.079,-41.46),
 poi(707,'node','UBS Exemplo','hospital',-7.08,-41.46),
 poi(708,'node','Shopping Exemplo','mall',-7.10,-41.46)
 ];
 const raw=regionalSuggestions(rows,'Exemplo').map(x=>x.suggestion);
 const groups=groupRegionalSuggestions(raw);
 assert.equal(groups.length,5);assert.equal(groups.flatMap(g=>g.items).length,rows.length);
 assert.equal(new Set(groups.flatMap(g=>g.items.map(s=>s.placeId))).size,rows.length);
 assert.ok(groups.some(g=>g.label?.startsWith('Rodoviárias próximas')&&g.items.length===2));
 assert.ok(groups.some(g=>g.label?.startsWith('Shopping Exemplo')&&g.items.length===3));
 assert.match(raw.find(x=>x.placeId.includes(':707:')).secondaryText,/UBS · classificação a verificar/);
 assert.doesNotMatch(raw.find(x=>x.placeId.includes(':707:')).secondaryText,/· Hospital(?: ·|$)/);
});
test('prefix matches complete lexical tokens without changing numbered address semantics',()=>{
 const x=row(801,-7.4,-41.47,{label:'Itainópolis',city:'Itainópolis'});
 const y=row(802,-7.4,-41.47,{label:'Rua Itai',city:'Outro'});
 assert.equal(regionalSuggestions([y,x],'Itai')[0].row.osm_node_id,'801');
});
