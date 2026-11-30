import test from 'node:test';
import assert from 'node:assert/strict';
import {createCnefeEdge} from './supabase-cnefe-edge.mjs';
const origin='https://example.invalid',pilot='11111111-1111-4111-8111-111111111111',session='22222222-2222-4222-8222-222222222222';
const now=()=>1700000000000;
const token='e30.'+Buffer.from(JSON.stringify({iss:origin+'/auth/v1',sub:pilot,session_id:session,aud:'authenticated',role:'authenticated',exp:1700000060})).toString('base64url')+'.fake';
const cfg={enabled:true,quota:true,origin,publishableKey:'sb_publishable_disposable_test_only',serverKey:'sb_secret_disposable_test_only',pilotIds:[pilot],now};
const url=origin+'/functions/v1/apois-cnefe-hml?q=Rua+Exemplo&municipality=2611101';
const request=(u=url)=>new Request(u,{headers:{authorization:'Bearer '+token}});
test('quota RPC is mandatory and actor comes only from verified identity',async()=>{
 const seen=[];const h=createCnefeEdge({...cfg,send:async(u,o)=>{
  seen.push(u);if(u.endsWith('/user'))return Response.json({id:pilot,role:'authenticated'});
  assert.equal(u,origin+'/rest/v1/rpc/apois_cnefe_lab_search_quota_v1');assert.deepEqual(JSON.parse(o.body),{p_query:'Rua Exemplo',p_municipality:'2611101',p_limit:20,p_actor:pilot});
  return Response.json({allowed:true,rows:[]});
 }});
 assert.equal((await h(request())).status,200);assert.equal(seen.length,3);
 assert.equal((await h(request(url+'&actor='+pilot))).status,400);assert.equal(seen.length,3);
});
test('exhausted quota returns 429; malformed denial and old array response fail closed',async()=>{
 for(const [payload,status] of [[{allowed:false,reason:'rate_limited',rows:[]},429],[{allowed:false,reason:'rate_limited',rows:[{}]},503],[[],503],[{allowed:false,reason:'invalid_query',rows:[]},503]]){
  const h=createCnefeEdge({...cfg,send:async u=>u.endsWith('/user')?Response.json({id:pilot,role:'authenticated'}):Response.json(payload)});
  assert.equal((await h(request())).status,status);
 }
});
test('rejected identity never reserves quota',async()=>{
 let calls=0;const h=createCnefeEdge({...cfg,send:async u=>{calls++;assert.ok(u.endsWith('/user'));return Response.json({id:session,role:'authenticated'})}});
 assert.equal((await h(request())).status,401);assert.equal(calls,1);
});
