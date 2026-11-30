import test from 'node:test';
import assert from 'node:assert/strict';
import {createCnefeEdge} from './supabase-cnefe-edge.mjs';
const origin='https://example.invalid',publishableKey='sb_publishable_disposable_test_only',serverKey='sb_secret_disposable_test_only';
const pilot='11111111-1111-4111-8111-111111111111',session='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
const now=()=>1700000000000;
const token=(extra={})=>'e30.'+Buffer.from(JSON.stringify({iss:origin+'/auth/v1',role:'authenticated',aud:'authenticated',sub:pilot,session_id:session,exp:1700000060,...extra})).toString('base64url')+'.fake';
const row={id:'cnefe2022:street:'+'a'.repeat(32),source:'IBGE_CNEFE_2022',kind:'street_cluster',label:'Rua Exemplo',municipality:'Petrolina',uf:'PE',locality:'',postcode:'',lat:-9.4,lng:-40.5,precision:'approximate_street_cluster_2022',match_type:'indexed_search',candidate:true,eligible_for_ride:false,requires_confirmation:true};
const request=(jwt=token(),path='/functions/v1/apois-cnefe-hml')=>new Request(origin+path+'?q=Rua+Exemplo&municipality=2611101',{headers:{authorization:'Bearer '+jwt}});
const cfg={enabled:true,origin,publishableKey,serverKey,pilotIds:[pilot],now};
test('disabled default never constructs credentials or contacts upstream',async()=>{
 const h=createCnefeEdge({send:async()=>{throw Error('unexpected')}});
 assert.equal((await h(request())).status,503);
});
test('two independent Auth validations sandwich one read-only RPC',async()=>{
 const seen=[];
 const h=createCnefeEdge({...cfg,send:async(url,o)=>{
  seen.push(url);assert.equal(o.redirect,'error');assert.equal(o.credentials,'omit');
  if(url.endsWith('/auth/v1/user')){assert.equal(o.headers.apikey,publishableKey);assert.equal(o.headers.authorization,'Bearer '+token());return Response.json({id:pilot,role:'authenticated'})}
  assert.equal(url,origin+'/rest/v1/rpc/apois_cnefe_lab_search_v1');assert.equal(o.headers.apikey,serverKey);assert.equal(o.headers.authorization,undefined);return Response.json([{...row,private:'not exposed'}]);
 }});
 const r=await h(request());assert.equal(r.status,200);assert.deepEqual((await r.json()).rows,[row]);assert.deepEqual(seen,[origin+'/auth/v1/user',origin+'/rest/v1/rpc/apois_cnefe_lab_search_v1',origin+'/auth/v1/user']);
});
test('invalid claims and non-pilot never contact auth or RPC',async()=>{
 let calls=0;const h=createCnefeEdge({...cfg,send:async()=>{calls++;throw Error('unexpected')}});
 for(const jwt of [token({sub:other}),token({exp:1699999999}),token({iss:'https://other.invalid/auth/v1'}),token({role:'service_role'}),token({session_id:null}),token({is_anonymous:true}),'invalid'])assert.equal((await h(request(jwt))).status,401);
 assert.equal(calls,0);
});
test('remote denial, mismatched identity and second verification denial fail closed',async()=>{
 for(const user of [null,{id:other,role:'authenticated'},{id:pilot,role:'anon'},{id:pilot,role:'authenticated',is_anonymous:true}]){
  let rpc=0;const h=createCnefeEdge({...cfg,send:async(url)=>{if(url.endsWith('/user'))return user?Response.json(user):new Response(null,{status:401});rpc++;return Response.json([row])}});
  assert.equal((await h(request())).status,401);assert.equal(rpc,0);
 }
 let checks=0;const stale=createCnefeEdge({...cfg,send:async(url)=>url.endsWith('/user')?(++checks===1?Response.json({id:pilot,role:'authenticated'}):new Response(null,{status:401})):Response.json([row])});
 assert.equal((await stale(request())).status,401);
});
test('only explicit function route and methods allowed',async()=>{
 const h=createCnefeEdge({...cfg,send:async()=>{throw Error('unexpected')}});
 assert.equal((await h(request(token(),'/other'))).status,404);
 assert.equal((await h(new Request(origin+'/apois-cnefe-hml',{method:'POST',body:'x'}))).status,405);
});
