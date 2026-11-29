import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {ConfirmedNavigationLaunch}=await import(pathToFileURL(process.env.APOIS_RATING_POLICY).href);
const {createDriverProofReader}=await import(pathToFileURL(process.env.APOIS_RATING_PROOF).href);
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const identity={authUserId:id(1),profileUserId:id(2),driverId:id(3)},rideId=id(4),sessionId=id(5);
const proof=(status='em_viagem')=>({identity:{...identity},row:{id:rideId,status,category:'carros',driver_id:identity.driverId,accepted_driver_id:identity.driverId}});
const event={sessionId,rideId,revision:0,action:'FINISH'};
async function fixture({terminal,close,finish}={}){
 let closes=0,finishes=0,terminalReads=0;
 const launch=new ConfirmedNavigationLaunch({enabled:true,verify:async r=>{
  if(r.phase==='COMPLETED'){terminalReads++;return terminal?terminal():proof('finalizada');}
  return proof();
 },openNative:async()=>({state:'opened',sessionId}),closeNative:async()=>{closes++;return close?close():true;},handleFinish:async()=>{finishes++;return finish?finish():true;}});
 assert.equal(await launch.launch({rideId,phase:'TRIP',openExternal:async()=>assert.fail()}),'internal');
 return {launch,counts:()=>({closes,finishes,terminalReads})};
}
test('server-confirmed completion closes native surface to expose existing rating once',async()=>{
 const f=await fixture();assert.equal(await f.launch.receiveNativeIntent(event),'handled');
 assert.equal(await f.launch.receiveNativeIntent(event),'ignored');
 await assert.rejects(f.launch.runManualFinish(rideId,async()=>assert.fail('duplicate success')));
 assert.deepEqual(f.counts(),{closes:1,finishes:1,terminalReads:1});
});
test('missing, nonterminal or reassigned proof never authorizes a completion handoff',async()=>{
 for(const p of [null,proof(),{...proof('finalizada'),identity:{...identity,authUserId:id(8)}},{...proof('finalizada'),row:{...proof('finalizada').row,accepted_driver_id:id(9)}}]){
   const f=await fixture({terminal:()=>p});assert.equal(await f.launch.receiveNativeIntent(event),'reconcile');assert.equal(f.counts().closes,0);
 }
});
test('lost finish response never triggers terminal handoff or repeats native finish',async()=>{
 const f=await fixture({finish:()=>{throw Error('lost')}});
 assert.equal(await f.launch.receiveNativeIntent(event),'reconcile');assert.equal(await f.launch.receiveNativeIntent(event),'blocked');
 assert.deepEqual(f.counts(),{closes:0,finishes:1,terminalReads:0});
});
test('uncertain close stays blocked and does not open another navigator',async()=>{
 const f=await fixture({close:()=>false});
 assert.equal(await f.launch.receiveNativeIntent(event),'uncertain');
 assert.equal(await f.launch.launch({rideId,phase:'TRIP',openExternal:async()=>assert.fail()}),'uncertain');
});
test('late terminal proof cannot close a new session or account',async()=>{
 let resolve,entered;const started=new Promise(r=>entered=r);
 const f=await fixture({terminal:()=>{entered();return new Promise(r=>resolve=r);}});
 const pending=f.launch.receiveNativeIntent(event);await started;await f.launch.invalidate();resolve(proof('finalizada'));
 assert.equal(await pending,'stale');assert.equal(f.counts().closes,1);
});
test('completed read is strict and cannot authorize routing',async()=>{
 let state='finalizada',owner=identity.driverId,category='carros';
 const verify=createDriverProofReader({getSession:async()=>({userId:identity.authUserId,token:'fixture'}),getUser:async()=>identity.authUserId,readProfile:async()=>({id:identity.driverId,user_id:identity.profileUserId}),readRide:async()=>({...proof(state).row,category,accepted_driver_id:owner})});
 assert.ok(await verify({rideId,phase:'COMPLETED'}));
 assert.equal(await verify({rideId,phase:'TRIP'}),null);
 category='motos';assert.equal(await verify({rideId,phase:'COMPLETED'}),null);
 category='carros';owner=id(9);assert.equal(await verify({rideId,phase:'COMPLETED'}),null);
 owner=identity.driverId;state='em_viagem';assert.equal(await verify({rideId,phase:'COMPLETED'}),null);
});
