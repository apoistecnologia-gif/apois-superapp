import test from 'node:test';
import assert from 'node:assert/strict';
import {createSupabaseStreetGateway,createSupabaseStreetLookup} from './supabase-street-rpc.mjs';
const origin='https://example.invalid',serverKey='sb_secret_disposable_fake_test_only';
const endpoint=origin+'/rest/v1/rpc/apois_cnefe_lab_search_v1';
const row={id:'cnefe2022:street:'+'a'.repeat(32),source:'IBGE_CNEFE_2022',kind:'street_cluster',label:'Rua Exemplo',municipality:'Petrolina',uf:'PE',locality:'',postcode:'',lat:-9.4,lng:-40.5,precision:'approximate_street_cluster_2022',match_type:'indexed_search',candidate:true,eligible_for_ride:false,requires_confirmation:true};
const request=()=>new Request(origin+'/maps/v2/street-search?q=Rua+Exemplo&municipality=2611101',{headers:{authorization:'Bearer a.b.c'}});
test('RPC exact method, fixed target, server-only credential and projected response',async()=>{
 let auth=0,calls=0;
 const h=createSupabaseStreetGateway({origin,serverKey,authorize:async(token)=>{assert.equal(token,'a.b.c');auth++;return true},send:async(url,o)=>{
  calls++;assert.equal(url,endpoint);assert.equal(o.method,'POST');assert.equal(o.headers.apikey,serverKey);assert.equal(o.headers.authorization,undefined);assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');assert.deepEqual(JSON.parse(o.body),{p_query:'Rua Exemplo',p_municipality:'2611101',p_limit:20});return Response.json([{...row,secret:'not exposed'}]);
 }});
 const r=await h(request());assert.equal(r.status,200);assert.deepEqual((await r.json()).rows,[row]);assert.equal(auth,2);assert.equal(calls,1);
});
test('denied or stale session never discloses results',async()=>{
 let calls=0;
 const send=async()=>{calls++;return Response.json([row])};
 const denied=createSupabaseStreetGateway({origin,serverKey,authorize:async()=>false,send});
 assert.equal((await denied(request())).status,401);assert.equal(calls,0);
 let auth=0;const stale=createSupabaseStreetGateway({origin,serverKey,authorize:async()=>++auth===1,send});
 assert.equal((await stale(request())).status,401);assert.equal(calls,1);
});
test('invalid server configuration rejected; no publishable key',()=>{
 for(const key of ['sb_publishable_fake_test_only','short','sb_secret_bad\nkey'])assert.throws(()=>createSupabaseStreetLookup({origin,serverKey:key}));
 for(const url of ['http://example.invalid','https://user@example.invalid','https://example.invalid/path','https://example.invalid/?x=1'])assert.throws(()=>createSupabaseStreetLookup({origin:url,serverKey}));
});
test('wrong city, eligibility, malformed responses and upstream errors fail closed',async()=>{
 for(const [response,status] of [[Response.json([{...row,municipality:'Picos'}]),502],[Response.json([{...row,eligible_for_ride:true}]),502],[Response.json({rows:[row]}),503],[Response.json(Array(21).fill(row)),503],[new Response('x'.repeat(65537),{headers:{'content-type':'application/json'}}),503],[Response.redirect('https://other.invalid'),503],[Response.json({error:serverKey},{status:500}),503]]){
  const h=createSupabaseStreetGateway({origin,serverKey,authorize:async()=>true,send:async()=>response});
  const r=await h(request());assert.equal(r.status,status);assert.ok(!(await r.text()).includes(serverKey));
 }
});
test('already aborted requests and malformed query do not send',async()=>{
 let calls=0;const lookup=createSupabaseStreetLookup({origin,serverKey,send:async()=>{calls++;return Response.json([])}});
 const ctrl=new AbortController();ctrl.abort();
 await assert.rejects(lookup('Rua Exemplo','2611101',20,{signal:ctrl.signal}));
 await assert.rejects(lookup('Rua Exemplo','invalid',20));
 assert.equal(calls,0);
});
