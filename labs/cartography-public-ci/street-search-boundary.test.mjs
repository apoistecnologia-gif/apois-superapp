import test from 'node:test';import assert from 'node:assert/strict';
import {createStreetSearchHandler} from './street-search-boundary.mjs';
const a={id:'cnefe2022:street:'+'a'.repeat(32),source:'IBGE_CNEFE_2022',kind:'street_cluster',label:'Rua Exemplo',municipality:'Petrolina',uf:'PE',locality:'',postcode:'',lat:-9.4,lng:-40.5,precision:'approximate_street_cluster_2022',match_type:'indexed_search',candidate:true,eligible_for_ride:false,requires_confirmation:true};
const url='https://example.invalid/maps/v2/street-search?q=Rua+Exemplo&municipality=2611101';
const request=(u=url,headers={authorization:'Bearer a.b.c'})=>new Request(u,{headers});
test('authorized exact scope, minimal response and second authorization',async()=>{
 let checks=0;const h=createStreetSearchHandler({authorize:async()=>{checks++;return true},lookup:async(q,c,l)=>{assert.deepEqual([q,c,l],['Rua Exemplo','2611101',20]);return [{...a,unrelated:'not exposed'}]}});
 const r=await h(request());assert.equal(r.status,200);assert.deepEqual((await r.json()).rows,[a]);assert.equal(checks,2);
});
test('denied auth never queries, invalid scope and duplicate fields fail',async()=>{
 let calls=0;const h=createStreetSearchHandler({authorize:async()=>false,lookup:async()=>{calls++;return [a]}});
 assert.equal((await h(request())).status,401);assert.equal((await h(request(url,{}))).status,401);assert.equal((await h(request(url+'&municipality=2208007'))).status,400);assert.equal(calls,0);
});
test('wrong municipality, eligibility, stale auth and numbered searches',async()=>{
 for(const bad of [{...a,municipality:'Picos'},{...a,eligible_for_ride:true},{...a,requires_confirmation:false}]){
  const h=createStreetSearchHandler({authorize:async()=>true,lookup:async()=>[bad]});assert.equal((await h(request())).status,502);
 }
 let checks=0;const stale=createStreetSearchHandler({authorize:async()=>++checks===1,lookup:async()=>[a]});assert.equal((await stale(request())).status,401);
 const h=createStreetSearchHandler({authorize:async()=>true,lookup:async()=>{throw Error('unexpected')}});const r=await h(request(url.replace('Exemplo','Exemplo+12')));assert.equal(r.status,200);assert.deepEqual((await r.json()).rows,[]);
});

test('official numeric names reach scoped lookup; house numbers do not',async()=>{
 const seen=[];const h=createStreetSearchHandler({authorize:async()=>true,lookup:async(q,c)=>{seen.push([q,c]);return []}});
 for(const q of ['Rua 15','Av. 3','Avenida 7 de Setembro','Praça 2','56309-412','Rua Exemplo 12','Avenida 7 de Setembro 12','Rua 15 99']){
  const u=new URL(url);u.searchParams.set('q',q);assert.equal((await h(request(u.href))).status,200);
 }
 assert.deepEqual(seen.map(x=>x[0]),['Rua 15','Av. 3','Avenida 7 de Setembro','Praça 2','56309-412']);assert.ok(seen.every(x=>x[1]==='2611101'));
});
