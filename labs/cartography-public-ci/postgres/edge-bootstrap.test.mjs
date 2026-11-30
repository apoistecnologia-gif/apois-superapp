import test from 'node:test';
import assert from 'node:assert/strict';
import {createCnefeEdgeFromEnv} from './edge-bootstrap.mjs';
const origin='https://example.invalid',publishable='sb_publishable_disposable_test_only',secret='sb_secret_disposable_test_only',pilot='11111111-1111-4111-8111-111111111111';
const env={APOIS_CNEFE_EDGE_ENABLED:'true',SUPABASE_URL:origin,APOIS_CNEFE_EXPECTED_ORIGIN:origin,SUPABASE_PUBLISHABLE_KEYS:JSON.stringify({default:publishable}),SUPABASE_SECRET_KEYS:JSON.stringify({default:secret}),APOIS_CNEFE_PILOT_IDS:JSON.stringify([pilot])};
const url=origin+'/functions/v1/apois-cnefe-hml?q=Rua+Exemplo&municipality=2611101';
test('default disabled reads no credentials',async()=>{
 const names=[];const h=createCnefeEdgeFromEnv(n=>{names.push(n);return undefined});
 assert.equal((await h(new Request(url))).status,503);assert.deepEqual(names,['APOIS_CNEFE_EDGE_ENABLED']);
});
test('wrong project, absent pilot list and malformed secrets fail closed',async()=>{
 for(const change of [{APOIS_CNEFE_EXPECTED_ORIGIN:'https://other.invalid'},{APOIS_CNEFE_PILOT_IDS:'[]'},{SUPABASE_SECRET_KEYS:'bad'},{SUPABASE_PUBLISHABLE_KEYS:'{}'}]){
  const h=createCnefeEdgeFromEnv(n=>({...env,...change})[n],{send:async()=>{throw Error('unexpected')}});
  const r=await h(new Request(url));assert.equal(r.status,503);assert.ok(!(await r.text()).includes(secret));
 }
});
test('native Edge CORS supports apikey plus user authorization only',async()=>{
 const h=createCnefeEdgeFromEnv(n=>env[n],{send:async()=>{throw Error('unexpected')}});
 const preflight=(requested,origin='https://localhost')=>new Request(url,{method:'OPTIONS',headers:{origin,'access-control-request-method':'GET','access-control-request-headers':requested}});
 const r=await h(preflight('apikey, authorization'));assert.equal(r.status,204);assert.equal(r.headers.get('access-control-allow-origin'),'https://localhost');assert.equal(r.headers.get('access-control-allow-headers'),'authorization, apikey');
 assert.equal((await h(preflight('apikey, authorization, x-extra'))).status,403);
 assert.equal((await h(preflight('apikey, authorization','https://other.invalid'))).status,403);
 assert.equal((await h(new Request(url,{headers:{apikey:publishable}}))).status,401);
 assert.equal((await h(new Request(url,{headers:{apikey:secret}}))).status,403);
});
