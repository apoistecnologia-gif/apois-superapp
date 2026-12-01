import test from 'node:test';
import assert from 'node:assert/strict';
import {createStreetSearchHandler} from './street-search-boundary.mjs';
import {createSupabaseStreetLookup} from './supabase-street-rpc.mjs';
import {createCnefeSearchClient} from '../../scripts/hml-map-migration/cnefe-search-client.mjs';
const actor='11111111-1111-4111-8111-111111111111';
const url='https://example.invalid/maps/v2/street-search?q=Rua+Exemplo&municipality=2611101';
const request=s=>new Request(url+s,{headers:{authorization:'Bearer a.b.c'}});
test('optional coarse pair, malformed and repeated coordinates fail closed; old API unchanged',async()=>{
 let captured=[],calls=0;
 const h=createStreetSearchHandler({geographic:true,requireActor:true,authorize:async()=>actor,lookup:async(q,c,l,o)=>{calls++;captured.push(o.bias);return []}});
 assert.equal((await h(request('&bias_lat=-9.39&bias_lng=-40.50'))).status,200);
 assert.equal((await h(request(''))).status,200);
 for(const bad of ['&bias_lat=-9.39','&bias_lat=-9.391&bias_lng=-40.50','&bias_lat=NaN&bias_lng=-40.50','&bias_lat=-9.39&bias_lng=-50.00','&bias_lat=-9.39&bias_lat=-9.38&bias_lng=-40.50'])assert.equal((await h(request(bad))).status,400);
 assert.equal(calls,2);assert.deepEqual(captured,[{lat:-9.39,lng:-40.5},null]);
 const legacy=createStreetSearchHandler({authorize:async()=>true,lookup:async()=>[]});
 assert.equal((await legacy(request('&bias_lat=-9.39&bias_lng=-40.50'))).status,400);
});
test('mobile sends coarse coordinates; quota RPC keeps server key private',async()=>{
 const origin='https://example.invalid',token='a.b.c',session=async()=>({account:actor,token});
 const key='sb_publishable_disposable_test_only',secret='sb_secret_disposable_test_only';
 let seen;
 const search=createCnefeSearchClient({origin,session,transport:'supabase-edge',publishableKey:key,geographic:true,send:async(u,o)=>{const url=new URL(u);assert.equal(url.pathname,'/functions/v1/apois-cnefe-geo-hml');const p=url.searchParams;seen=[p.get('bias_lat'),p.get('bias_lng')];assert.equal(o.headers.apikey,key);return Response.json({source:'IBGE_CNEFE_2022',candidate:true,rows:[]})}});
 await search(actor,'Rua Exemplo','2611101',20,undefined,{lat:-9.391234,lng:-40.502345});assert.deepEqual(seen,['-9.39','-40.50']);
 assert.throws(()=>createSupabaseStreetLookup({origin,serverKey:secret,geographic:true}),/geographic_requires_quota/);
 const lookup=createSupabaseStreetLookup({origin,serverKey:secret,quota:true,geographic:true,send:async(u,o)=>{assert.match(u,/search_geo_quota_v2$/);assert.equal(o.headers.apikey,secret);assert.deepEqual(JSON.parse(o.body),{p_query:'Rua Exemplo',p_municipality:'2611101',p_limit:20,p_actor:actor,p_bias_lat:-9.39,p_bias_lng:-40.5});return Response.json({allowed:true,rows:[]})}});
 await lookup('Rua Exemplo','2611101',20,{actor,bias:{lat:-9.39,lng:-40.5}});
});
