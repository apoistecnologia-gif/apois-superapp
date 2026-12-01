import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createCnefeEdge} from './supabase-cnefe-edge.mjs';
import {createCnefeSearchClient} from '../../scripts/hml-map-migration/cnefe-search-client.mjs';
import {createCnefePlacesCore} from '../../scripts/hml-map-migration/cnefe-places-core.mjs';
const origin='https://example.invalid',pilot='11111111-1111-4111-8111-111111111111',sessionId='ffffffff-ffff-4fff-8fff-ffffffffffff';
const now=()=>1700000000000;
const publishableKey='sb_publishable_disposable_test_only',serverKey='sb_secret_disposable_test_only';
const token='e30.'+Buffer.from(JSON.stringify({iss:origin+'/auth/v1',sub:pilot,session_id:sessionId,aud:'authenticated',role:'authenticated',exp:1700000060})).toString('base64url')+'.fake';
const cfg={enabled:true,quota:true,requireCurrentSession:true,origin,publishableKey,serverKey,pilotIds:[pilot],now};
function sql(statement,args={}){
 assert.equal(process.env.PGHOST,'127.0.0.1');assert.equal(process.env.PGDATABASE,'cnefe_lab');
 return execFileSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1',...Object.entries(args).flatMap(([k,v])=>['-v',k+'='+v])],{input:statement,encoding:'utf8',timeout:5000}).trim();
}
test('real PostgreSQL session and quota RPC through Edge composition and mobile client',async()=>{
 assert.equal(sql('SELECT current_database();'),'cnefe_lab');
 const selected=JSON.parse(sql("SELECT json_build_object('q',label,'city',municipality_code,'name',municipality) FROM apois_cnefe_lab.street WHERE municipality_code='2611101' AND label !~ '[[:digit:]]' AND length(label) BETWEEN 3 AND 120 ORDER BY id LIMIT 1;"));
 sql("INSERT INTO auth.sessions VALUES (:'sid'::uuid,:'actor'::uuid,NULL); TRUNCATE apois_cnefe_lab.quota_global,apois_cnefe_lab.quota_actor;",{sid:sessionId,actor:pilot});
 let current={account:pilot,token},authChecks=0,sessionChecks=0,queries=0;
 const handler=createCnefeEdge({...cfg,send:async(url,opts)=>{
  const path=new URL(url).pathname;
  if(path==='/auth/v1/user'){authChecks++;assert.equal(opts.headers.authorization,'Bearer '+token);return Response.json({id:pilot,role:'authenticated'});}
  assert.equal(opts.headers.apikey,serverKey);assert.equal(opts.headers.authorization,undefined);
  const body=JSON.parse(opts.body);
  if(path.endsWith('/apois_cnefe_lab_session_current_v1')){sessionChecks++;return Response.json(sql("SET ROLE service_role; SELECT public.apois_cnefe_lab_session_current_v1(:'actor'::uuid,:'sid'::uuid);",{actor:body.p_actor,sid:body.p_session})==='t');}
  assert.ok(path.endsWith('/apois_cnefe_lab_search_quota_v1'));queries++;
  return Response.json(JSON.parse(sql("SET ROLE service_role; SELECT public.apois_cnefe_lab_search_quota_v1(:'actor'::uuid,:'q',:'city',:'lim'::int);",{actor:body.p_actor,q:body.p_query,city:body.p_municipality,lim:String(body.p_limit)})));
 }});
 const session=async()=>current;
 const search=createCnefeSearchClient({origin,transport:'supabase-edge',publishableKey,session,send:(url,opts)=>{
  assert.equal(new URL(url).pathname,'/functions/v1/apois-cnefe-hml');assert.equal(opts.headers.apikey,publishableKey);assert.equal(opts.headers.authorization,'Bearer '+token);assert.equal(opts.redirect,'error');return handler(new Request(url,opts));
 }});
 const core=createCnefePlacesCore({session,search});
 const [prediction]=await core.searchPredictions(selected.q,selected.city);assert.ok(prediction);
 const details=await core.selectPrediction(prediction,selected.city);assert.equal(details.components.cidade,selected.name);assert.equal(details.eligibleForRide,false);assert.equal(details.requiresConfirmation,true);
 assert.equal(authChecks,2);assert.equal(sessionChecks,2);assert.equal(queries,1);
 const [numeric]=await core.searchPredictions('Avenida 3','2611101');assert.ok(numeric);
 const numericDetails=await core.selectPrediction(numeric,'2611101');assert.equal(numericDetails.components.cidade,'Petrolina');assert.equal(numericDetails.eligibleForRide,false);assert.equal(numericDetails.requiresConfirmation,true);
 assert.deepEqual(await core.searchPredictions('Avenida 7 de Setembro 12','2611101'),[]);
 assert.equal(queries,2);
 sql("UPDATE apois_cnefe_lab.quota_actor SET day_count=100 WHERE actor=:'actor'::uuid;",{actor:pilot});
 await assert.rejects(core.searchPredictions(selected.q,selected.city),/places_rate_limited/);assert.equal(queries,3);
 sql("DELETE FROM auth.sessions WHERE id=:'sid'::uuid;",{sid:sessionId});
 await assert.rejects(core.searchPredictions(selected.q,selected.city),/places_search_unavailable/);assert.equal(queries,3);
 console.log('CNEFE_REAL_POSTGRES_EDGE_MOBILE_CONTRACT_OK');
});
test('mobile transport rejects private credentials and unknown routing modes',()=>{
 for(const key of [undefined,serverKey,'bad'])assert.throws(()=>createCnefeSearchClient({origin,session:async()=>null,transport:'supabase-edge',publishableKey:key}));
 assert.throws(()=>createCnefeSearchClient({origin,session:async()=>null,transport:'unknown'}));
});
