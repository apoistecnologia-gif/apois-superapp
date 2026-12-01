import test from 'node:test';
import assert from 'node:assert/strict';
import {createCnefeEdge} from './supabase-cnefe-edge.mjs';
const origin='https://example.invalid',pilot='11111111-1111-4111-8111-111111111111',session='22222222-2222-4222-8222-222222222222';
const now=()=>1700000000000;
const token='e30.'+Buffer.from(JSON.stringify({iss:origin+'/auth/v1',sub:pilot,session_id:session,aud:'authenticated',role:'authenticated',exp:1700000060})).toString('base64url')+'.fake';
const cfg={enabled:true,quota:true,requireCurrentSession:true,origin,publishableKey:'sb_publishable_disposable_test_only',serverKey:'sb_secret_disposable_test_only',pilotIds:[pilot],now};
const req=()=>new Request(origin+'/functions/v1/apois-cnefe-hml?q=Rua+Exemplo&municipality=2611101',{headers:{authorization:'Bearer '+token}});
const authPath='/auth/v1/user',sessionPath='/rest/v1/rpc/apois_cnefe_lab_session_current_v1',quotaPath='/rest/v1/rpc/apois_cnefe_lab_search_quota_v1';
test('verified session checked both before quota and after lookup',async()=>{
 const seen=[];const h=createCnefeEdge({...cfg,send:async(u,o)=>{
  assert.equal(o.redirect,'error');assert.equal(o.credentials,'omit');
  const path=new URL(u).pathname;seen.push(path);
  if(path===authPath)return Response.json({id:pilot,role:'authenticated'});
  if(path===sessionPath){assert.equal(o.headers.apikey,cfg.serverKey);assert.equal(o.headers.authorization,undefined);assert.deepEqual(JSON.parse(o.body),{p_actor:pilot,p_session:session});return Response.json(true);}
  assert.equal(path,quotaPath);return Response.json({allowed:true,rows:[]});
 }});
 assert.equal((await h(req())).status,200);
 assert.deepEqual(seen,[authPath,sessionPath,quotaPath,authPath,sessionPath]);
});
test('revoked session does not consume quota',async()=>{
 let calls=0;const h=createCnefeEdge({...cfg,send:async u=>{calls++;return u.endsWith('/user')?Response.json({id:pilot,role:'authenticated'}):Response.json(false)}});
 assert.equal((await h(req())).status,401);assert.equal(calls,2);
});
test('revocation during lookup discards results',async()=>{
 let checks=0;const h=createCnefeEdge({...cfg,send:async u=>u.endsWith('/user')?Response.json({id:pilot,role:'authenticated'}):u.endsWith(sessionPath)?Response.json(++checks===1):Response.json({allowed:true,rows:[]})});
 assert.equal((await h(req())).status,401);assert.equal(checks,2);
});
test('session RPC rejects malformed, oversized and unavailable responses',async()=>{
 for(const bad of [Response.json('true'),Response.json([true]),Response.json({ok:true}),new Response(' '.repeat(40)+'true',{headers:{'content-type':'application/json'}}),new Response(null,{status:503})]){
  let calls=0;const h=createCnefeEdge({...cfg,send:async u=>{calls++;return u.endsWith('/user')?Response.json({id:pilot,role:'authenticated'}):bad}});
  assert.equal((await h(req())).status,401);assert.equal(calls,2);
 }
});

test('all-account mode accepts independently verified new and existing accounts without an allowlist',async()=>{
 const {pilotIds,...common}=cfg;
 const other='33333333-3333-4333-8333-333333333333';
 for(const actor of [pilot,other]){
  const jwt='e30.'+Buffer.from(JSON.stringify({iss:origin+'/auth/v1',sub:actor,session_id:session,aud:'authenticated',role:'authenticated',exp:1700000060})).toString('base64url')+'.fake';
  const request=new Request(origin+'/functions/v1/apois-cnefe-hml?q=Rua+Exemplo&municipality=2611101',{headers:{authorization:'Bearer '+jwt}});
  let quotaCalls=0;
  const h=createCnefeEdge({...common,allowAllAuthenticated:true,send:async(u,o)=>{
   const path=new URL(u).pathname;
   if(path===authPath)return Response.json({id:actor,role:'authenticated'});
   if(path===sessionPath){assert.equal(JSON.parse(o.body).p_actor,actor);return Response.json(true)}
   assert.equal(path,quotaPath);assert.equal(JSON.parse(o.body).p_actor,actor);quotaCalls++;return Response.json({allowed:true,rows:[]});
  }});
  assert.equal((await h(request)).status,200);assert.equal(quotaCalls,1);
 }
});
test('all-account mode cannot bypass session or quota or use an ambiguous allowlist',()=>{
 const {pilotIds,...common}=cfg;
 for(const extra of [{quota:false},{requireCurrentSession:false},{pilotIds:[pilot]}])assert.throws(()=>createCnefeEdge({...common,allowAllAuthenticated:true,...extra}));
});
test('all-account mode still rejects revoked sessions before quota',async()=>{
 const {pilotIds,...common}=cfg;let calls=0;
 const h=createCnefeEdge({...common,allowAllAuthenticated:true,send:async u=>{calls++;return u.endsWith('/user')?Response.json({id:pilot,role:'authenticated'}):Response.json(false)}});
 assert.equal((await h(req())).status,401);assert.equal(calls,2);
});
