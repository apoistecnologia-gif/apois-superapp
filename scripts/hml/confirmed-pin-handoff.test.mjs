import assert from 'node:assert/strict';
import test from 'node:test';
import {pathToFileURL} from 'node:url';
const {ConfirmedNavigationLaunch}=await import(pathToFileURL(process.env.APOIS_PIN_POLICY).href);
const {createDriverProofReader}=await import(pathToFileURL(process.env.APOIS_PIN_PROOF).href);
const rideId='00000000-0000-4000-8000-000000000001';
const identity={authUserId:'00000000-0000-4000-8000-000000000002',driverId:'00000000-0000-4000-8000-000000000003',profileUserId:'00000000-0000-4000-8000-000000000004'};
const row=status=>({id:rideId,status,category:'carros',driver_id:identity.driverId,accepted_driver_id:identity.driverId});
const event={action:'OPEN_PIN',rideId,sessionId:'native',revision:0};
function fixture({boarding,close,handle}={}){
 let opens=0,reads=0,handled=0;
 const launch=new ConfirmedNavigationLaunch({enabled:true,verify:async r=>{
   if(r.phase==='PICKUP')return {row:row('motorista_a_caminho'),identity};
   if(r.phase!=='BOARDING')return null;
   reads++;return boarding?boarding(reads):{row:row('motorista_chegou'),identity};
 },openNative:async()=>{opens++;return {state:'opened',sessionId:'native'};},
 closeNative:close??(async()=>true),handlePin:(id,current)=>{assert.equal(id,rideId);assert.equal(current(),true);handled++;return handle?handle():true;}});
 return {launch,open:()=>launch.launch({rideId,phase:'PICKUP',openExternal:async()=>{throw Error('unexpected external');}}),counts:()=>({opens,reads,handled})};
}
test('PIN opens once after acknowledged close and two fresh checks',async()=>{
 const f=fixture();assert.equal(await f.open(),'internal');
 assert.equal(await f.launch.receiveNativeIntent(event),'handled');
 assert.equal(await f.launch.receiveNativeIntent(event),'ignored');
 assert.deepEqual(f.counts(),{opens:1,reads:2,handled:1});
});
test('wrong native references and extra fields are ignored',async()=>{
 const f=fixture();await f.open();
 for(const bad of [{...event,sessionId:'other'},{...event,revision:1},{...event,rideId:'other'},{...event,pin:'1234'}])assert.equal(await f.launch.receiveNativeIntent(bad),'ignored');
 assert.equal(f.counts().reads,0);
});
test('ambiguous close never opens PIN or another navigator',async()=>{
 const f=fixture({close:async()=>false});await f.open();
 assert.equal(await f.launch.receiveNativeIntent(event),'uncertain');
 assert.equal(await f.open(),'uncertain');assert.equal(f.counts().handled,0);
});
test('revoked or reassigned ride after close does not open dialog',async()=>{
 const f=fixture({boarding:n=>({identity,row:{...row('motorista_chegou'),accepted_driver_id:n===1?identity.driverId:'other'}})});
 await f.open();assert.equal(await f.launch.receiveNativeIntent(event),'stale');assert.equal(f.counts().handled,0);
});
test('concurrent handoff and session invalidation block old dialog',async()=>{
 let resolve;const f=fixture({boarding:n=>n===1?new Promise(r=>resolve=r):null});await f.open();
 const pending=f.launch.receiveNativeIntent(event);
 assert.equal(await f.launch.receiveNativeIntent(event),'ignored');
 await f.launch.invalidate();resolve({identity,row:row('motorista_chegou')});
 assert.equal(await pending,'stale');assert.equal(f.counts().handled,0);
});
test('BOARDING proof accepts pickup or arrival but never trip or different driver',async()=>{
 let state='motorista_a_caminho',owner=identity.driverId;
 const verify=createDriverProofReader({getSession:async()=>({userId:identity.authUserId,token:'fixture'}),getUser:async()=>identity.authUserId,readProfile:async()=>({id:identity.driverId,user_id:identity.profileUserId}),readRide:async()=>({...row(state),driver_id:owner,accepted_driver_id:owner})});
 assert.ok(await verify({rideId,phase:'BOARDING'}));
 state='motorista_chegou';assert.ok(await verify({rideId,phase:'BOARDING'}));
 state='em_viagem';assert.equal(await verify({rideId,phase:'BOARDING'}),null);
 state='motorista_chegou';owner='other';assert.equal(await verify({rideId,phase:'BOARDING'}),null);
});
