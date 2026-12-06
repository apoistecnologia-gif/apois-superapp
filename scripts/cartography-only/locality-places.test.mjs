import test from 'node:test';import assert from 'node:assert/strict';
import {createLocalitySearchClient,createLocalityPlacesCore} from './locality-places.mjs';
const session=async()=>({account:'a',token:'aaa.bbb.ccc'}),origin='https://cartografia-hml.apoisbrasil.com.br';
const geo={id:'geonames:3399115',label:'Riacho da Gameleira',city:'',uf:'PI',municipality:'',lat:-7.4,lng:-41.5,category:'Curso de água intermitente',source:'GeoNames',precision:'representative_point_only',requires_confirmation:true,eligible_for_ride:false};
const official={...geo,id:'ibge:0000001',label:'Localidade Exemplo',city:'Itainópolis',municipality:'2205003',category:'Povoado',source:'IBGE_LOCALIDADES_2022'};
const reply=rows=>Response.json({source:'APOIS_LOCALITY_REFERENCES_V1',candidate:true,rows});
test('pins fixed origin, omits precise GPS, and rejects unverified municipality',async()=>{
 let rows=[geo];
 const client=createLocalitySearchClient({origin,session,send:async(url,o)=>{const u=new URL(url);assert.equal(u.pathname,'/maps/v3/locality-search');assert.equal(u.searchParams.get('uf'),'PI');assert.ok(!u.searchParams.has('lat')&&!u.searchParams.has('lng'));assert.equal(o.credentials,'omit');return reply(rows)}});
 assert.deepEqual(await client('a','Gameleira',{uf:'PI'},20),[geo]);
 await assert.rejects(client('a','Gameleira',{uf:'PI',code:'2205003'},20),/invalid_response/);
 rows=[{...geo,city:'Itainópolis',municipality:'2208007'}];await assert.rejects(client('a','Gameleira',{uf:'PI'},20),/invalid_response/);
});
test('reference selection is account-scoped and does not trust edited coordinates',async()=>{
 let active=await session(),now=0;
 const core=createLocalityPlacesCore({session:async()=>active,search:async()=>[geo,official],clock:()=>now});
 const rows=await core.searchPredictions('Gameleira',null,{lat:-7.4,lng:-41.5});
 assert.match(rows[0].secondaryText,/Município não identificado/);assert.match(rows[0].secondaryText,/GeoNames/);
 const d=await core.selectPrediction({...rows[0],latitude:0});assert.equal(d.latitude,geo.lat);assert.equal(d.source,'apois_locality_reference');assert.equal(d.requiresConfirmation,true);assert.equal(d.eligibleForRide,false);assert.equal(d.components.cidade,undefined);
 active={account:'b',token:'aaa.bbb.ccc'};await assert.rejects(core.selectPrediction(rows[0]),/cancelled/);
 active=await session();await core.searchPredictions('Gameleira',null);now=120000;await assert.rejects(core.selectPrediction(rows[0]),/details_unavailable/);
});
test('transport errors and invalid candidates remain closed',async()=>{
 const client=createLocalitySearchClient({origin,session,send:async()=>new Response('',{status:401})});await assert.rejects(client('a','Gameleira',null,20),/auth_required/);
 const c=createLocalityPlacesCore({session,search:async()=>[{...geo,eligible_for_ride:true}]});await assert.rejects(c.searchPredictions('Gameleira',null),/invalid_response/);
});
