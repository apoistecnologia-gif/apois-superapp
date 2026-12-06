import test from 'node:test';
import assert from 'node:assert/strict';
import {createCnefeSearchClient} from './cnefe-search-client.mjs';
const origin='https://tbbzkrfupmqdywnzgnms.supabase.co',publishableKey='sb_publishable_OFFLINE_TEST_ONLY';
const identity={account:'a',token:'aaa.bbb.ccc'};
const options={origin,publishableKey,transport:'supabase-edge',geographic:true,session:async()=>identity};
const response=(rows=[])=>new Response(JSON.stringify({source:'IBGE_CNEFE_2022',candidate:true,rows}),{headers:{'content-type':'application/json'}});
const query=(client,signal)=>client('a','Rua Raul Lins','2611101',20,signal,{lat:-9.3891,lng:-40.5031});
test('reject wrong project, non-HTTPS, legacy or secret keys before sending',()=>{
 for(const other of ['https://example.com','https://tbbzkrfupmqdywnzgnms.supabase.co.example.com','http://tbbzkrfupmqdywnzgnms.supabase.co'])assert.throws(()=>createCnefeSearchClient({...options,origin:other}),/search_configuration/);
 for(const key of ['sb_secret_example','aaa.bbb.ccc'])assert.throws(()=>createCnefeSearchClient({...options,publishableKey:key}),/search_configuration/);
});
test('authenticated geographic request uses fixed endpoint, rounded coordinates and no cookies/redirects',async()=>{
 const client=createCnefeSearchClient({...options,send:async(url,init)=>{
  const u=new URL(url);assert.equal(u.origin,origin);assert.equal(u.pathname,'/functions/v1/apois-cnefe-geo-hml');
  assert.equal(u.searchParams.get('bias_lat'),'-9.39');assert.equal(u.searchParams.get('bias_lng'),'-40.50');
  assert.equal(init.headers.authorization,'Bearer aaa.bbb.ccc');assert.equal(init.headers.apikey,publishableKey);
  assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');assert.equal(init.cache,'no-store');
  return response([{id:'fixture'}]);
 }});
 assert.deepEqual(await query(client),[{id:'fixture'}]);
});
test('401/403, quotas and invalid response remain distinct; no retry or fallback',async()=>{
 for(const [status,expected] of [[401,'places_auth_required'],[403,'places_auth_required'],[429,'places_rate_limited'],[503,'places_network_error']]){
  let count=0;const client=createCnefeSearchClient({...options,send:async()=>{count++;return new Response('denied',{status});}});
  await assert.rejects(query(client),new RegExp(expected));assert.equal(count,1);
 }
 for(const res of [()=>new Response('{',{headers:{'content-type':'application/json'}}),()=>new Response('{}',{headers:{'content-type':'application/jsonp'}}),()=>response(['x'.repeat(65536)])]){
  await assert.rejects(query(createCnefeSearchClient({...options,send:async()=>res()})),/places_invalid_response/);
 }
});
test('aborted search cancels fetch even without AbortSignal.any or timeout',async()=>{
 const c=new AbortController();let received;
 const client=createCnefeSearchClient({...options,send:async(_u,init)=>{received=init.signal;return new Promise((_ok,fail)=>{init.signal.addEventListener('abort',()=>fail(Error('aborted')),{once:true});});}});
 const p=query(client,c.signal);await Promise.resolve();await Promise.resolve();assert.ok(received);c.abort();
 await assert.rejects(p,/places_cancelled/);assert.equal(received.aborted,true);
});
test('a changed account or token cannot receive stale response',async()=>{
 let state=identity;const client=createCnefeSearchClient({...options,session:async()=>state,send:async()=>{state={...identity,token:'new.token.value'};return response();}});
 await assert.rejects(query(client),/places_cancelled/);
});
test('deadline maps to timeout instead of empty results',async(t)=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const client=createCnefeSearchClient({...options,send:async(_u,init)=>new Promise((_ok,fail)=>{init.signal.addEventListener('abort',()=>fail(Error('aborted')),{once:true});})});
 const p=query(client);await Promise.resolve();await Promise.resolve();t.mock.timers.tick(5000);await assert.rejects(p,/places_timeout/);
});

test('VPS regional transport is pinned and sends only the original account bearer, without geographic parameters',async()=>{
 const origin='https://cartografia-hml.apoisbrasil.com.br';
 for(const wrong of ['https://example.com','https://cartografia-hml.apoisbrasil.com.br.example.com','https://cartografia-hml.apoisbrasil.com.br:444'])assert.throws(()=>createCnefeSearchClient({origin:wrong,session:async()=>identity}),/search_configuration/);
 const c=createCnefeSearchClient({origin,session:async()=>identity,send:async(url,init)=>{
  const u=new URL(url);assert.equal(u.origin,origin);assert.equal(u.pathname,'/maps/v2/street-search');assert.deepEqual([...u.searchParams.keys()],['q','municipality','limit']);assert.equal(u.searchParams.get('municipality'),'2611101');assert.equal(init.headers.authorization,'Bearer '+identity.token);assert.equal(init.headers.apikey,undefined);assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');return response();
 }});assert.deepEqual(await query(c),[]);
});

test('global regional transport omits municipality rather than sending null',async()=>{
 const client=createCnefeSearchClient({origin:'https://cartografia-hml.apoisbrasil.com.br',session:async()=>identity,send:async url=>{const u=new URL(url);assert.equal(u.searchParams.has('municipality'),false);assert.equal(u.searchParams.get('q'),'Raulins');return response()}});
 assert.deepEqual(await client('a','Raulins',null,20),[]);
});
