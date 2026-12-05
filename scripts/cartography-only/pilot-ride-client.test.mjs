import test from 'node:test';
import assert from 'node:assert/strict';
import {createPilotRideClient,eligible,RECEIPT_URL,EDGE_URL} from './pilot-ride-client.ts';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const token='x.'+Buffer.from(JSON.stringify({iss:'https://tbbzkrfupmqdywnzgnms.supabase.co/auth/v1',sub:id(1),session_id:id(2),role:'authenticated',exp:Math.floor(Date.now()/1000)+600})).toString('base64url')+'.y';
const payload={action:'create',request_key:id(3),category:'carros',payment_method:'cash',origin:{lat:-9.3891,lng:-40.5031},destination:{lat:-9.4167,lng:-40.5033},intermediates:[]};
test('two steps, official quote, immutable price/key, no fallback, unknown retry',async()=>{
 let calls=[],active={access_token:token,user:{id:id(1)}},fail=false;
 const client=createPilotRideClient({key:'sb_publishable_FIXTURE',session:async()=>active,send:async(url,opts)=>{
  const body=JSON.parse(opts.body);calls.push([url,body]);assert.equal(opts.headers.authorization,'Bearer '+token);
  if(url===RECEIPT_URL){assert.equal(opts.headers.apikey,undefined);return Response.json({ok:true,navigation_receipt:'abc.def',navigation_polyline:'abcd',distanceMeters:4663,durationSeconds:395.885})}
  assert.equal(url,EDGE_URL);assert.equal(body.request_key,id(3));assert.equal(body.navigation_receipt,'abc.def');assert.equal(body.navigation_polyline,'abcd');
  if(body.action==='navigation_quote'){assert.equal(body.expected_price_cents,0);return Response.json({ok:true,quote:true,request_key:id(3),fare_amount_cents:1372,estimated_price:13.72,distance_km:4.66,duration_min:7})}
  assert.equal(body.action,'navigation_create');assert.equal(body.expected_price_cents,1372);if(fail)throw Error('lost response');
  return Response.json({ok:true,rideId:id(4),estimated_price:13.72,fare_amount_cents:1372,distance_km:4.66,duration_min:7});
 }});
 assert.equal(eligible(false,payload),false);assert.equal(eligible(true,{...payload,payment_method:'pix'}),false);assert.equal(eligible(true,{...payload,origin:{lat:-23.55,lng:-46.63}}),false);assert.equal(eligible(true,{...payload,intermediates:[payload.origin]}),false);
 const q=await client.prepare(payload,()=>true);assert.equal(q.quote.cents,1372);assert.equal(calls.length,2);
 await assert.rejects(client.submit({...payload,request_key:id(8)},q,()=>true),/pilot_review_changed/);assert.equal(calls.length,2);
 await assert.rejects(client.submit(payload,q,()=>false),/pilot_review_changed/);assert.equal(calls.length,2);
 fail=true;await assert.rejects(client.submit(payload,q,()=>true),/pilot_connection_uncertain/);
 fail=false;assert.equal((await client.submit(payload,q,()=>true)).rideId,id(4));assert.deepEqual(calls[2],calls[3]);
 active=null;await assert.rejects(client.submit(payload,q,()=>true),/pilot_session/);assert.equal(calls.length,4);
});

test('creation and replay must match every confirmed metric, and oversized responses fail closed',async()=>{
 const quote={ok:true,quote:true,request_key:id(3),fare_amount_cents:1372,estimated_price:13.72,distance_km:4.66,duration_min:7};
 const good={ok:true,rideId:id(4),estimated_price:13.72,fare_amount_cents:1372,distance_km:4.66,duration_min:7};
 let reply=Response.json(good);
 const client=createPilotRideClient({key:'sb_publishable_FIXTURE',session:async()=>({access_token:token,user:{id:id(1)}}),send:async(url,opts)=>{
  if(url===RECEIPT_URL)return Response.json({ok:true,navigation_receipt:'abc.def',navigation_polyline:'abcd',distanceMeters:4663,durationSeconds:395.885});
  if(JSON.parse(opts.body).action==='navigation_quote')return Response.json(quote);
  return reply;
 }});
 const q=await client.prepare(payload,()=>true);
 for(const change of [{fare_amount_cents:1371},{distance_km:4.67},{duration_min:8},{fare_amount_cents:undefined}]){
  reply=Response.json({...good,...change});
  await assert.rejects(client.submit(payload,q,()=>true),/pilot_connection_uncertain/);
 }
 reply=Response.json({...good,reused:true});assert.equal((await client.submit(payload,q,()=>true)).reused,true);
 reply=new Response('{}',{headers:{'content-type':'application/json','content-length':'600000'}});
 await assert.rejects(client.submit(payload,q,()=>true),/pilot_unavailable/);
 reply=new Response(new Uint8Array(600000),{headers:{'content-type':'application/json'}});
 await assert.rejects(client.submit(payload,q,()=>true),/pilot_unavailable/);
});

test('same authenticated session can refresh JWT and retry the exact committed request; another session cannot',async()=>{
 const makeToken=(subject,session,n)=>'x.'+Buffer.from(JSON.stringify({iss:'https://tbbzkrfupmqdywnzgnms.supabase.co/auth/v1',sub:subject,session_id:session,role:'authenticated',exp:Math.floor(Date.now()/1000)+600+n})).toString('base64url')+'.y';
 const first=makeToken(id(1),id(2),0),refresh=makeToken(id(1),id(2),10),secondRefresh=makeToken(id(1),id(2),20);
 let active={access_token:first,user:{id:id(1)}},calls=[],lose=true;
 const client=createPilotRideClient({key:'sb_publishable_FIXTURE',session:async()=>active,send:async(url,opts)=>{
  const body=JSON.parse(opts.body);calls.push({url,body,auth:opts.headers.authorization});
  if(url===RECEIPT_URL){active={access_token:refresh,user:{id:id(1)}};return Response.json({ok:true,navigation_receipt:'abc.def',navigation_polyline:'abcd',distanceMeters:4663,durationSeconds:395.885})}
  if(body.action==='navigation_quote')return Response.json({ok:true,quote:true,request_key:id(3),fare_amount_cents:1372,estimated_price:13.72,distance_km:4.66,duration_min:7});
  if(lose){lose=false;active={access_token:secondRefresh,user:{id:id(1)}};throw Error('lost response')}
  return Response.json({ok:true,reused:true,rideId:id(4),estimated_price:13.72,fare_amount_cents:1372,distance_km:4.66,duration_min:7});
 }});
 const q=await client.prepare(payload,()=>true);
 assert.equal(q.sessionId,id(2));assert.ok(!Object.hasOwn(q,'token'));assert.equal(calls[1].auth,'Bearer '+refresh);
 await assert.rejects(client.submit(payload,q,()=>true),/pilot_connection_uncertain/);
 assert.equal((await client.submit(payload,q,()=>true)).reused,true);
 assert.deepEqual(calls[2].body,calls[3].body);assert.equal(calls[3].auth,'Bearer '+secondRefresh);
 active={access_token:makeToken(id(1),id(9),30),user:{id:id(1)}};
 await assert.rejects(client.submit(payload,q,()=>true),/pilot_review_changed/);assert.equal(calls.length,4);
 active={access_token:makeToken(id(8),id(2),30),user:{id:id(8)}};
 await assert.rejects(client.submit(payload,q,()=>true),/pilot_review_changed/);assert.equal(calls.length,4);
});

test('Itainopolis local test uses signed receipt flow; inter-zone rides and unsupported variants remain ineligible',async()=>{
 const p={...payload,origin:{lat:-7.447,lng:-41.478},destination:{lat:-7.449,lng:-41.480}};
 assert.equal(eligible(true,p),true);
 for(const v of [{...p,destination:payload.destination},{...p,destination:{lat:-7.39,lng:-41.48}},{...p,payment_method:'pix'},{...p,category:'motos'},{...p,intermediates:[p.origin]}])assert.equal(eligible(true,v),false);
 const calls=[];
 const client=createPilotRideClient({key:'sb_publishable_FIXTURE',session:async()=>({access_token:token,user:{id:id(1)}}),send:async(url,opts)=>{
  const b=JSON.parse(opts.body);calls.push({url,body:b});
  if(url===RECEIPT_URL)return Response.json({ok:true,navigation_receipt:'abc.def',navigation_polyline:'abcd',distanceMeters:500,durationSeconds:120});
  return Response.json({ok:true,quote:true,request_key:p.request_key,fare_amount_cents:800,estimated_price:8,distance_km:0.5,duration_min:2});
 }});
 assert.equal((await client.prepare(p,()=>true)).quote.cents,800);assert.equal(calls.length,2);assert.equal(calls[0].url,RECEIPT_URL);assert.equal(calls[1].url,EDGE_URL);
});
