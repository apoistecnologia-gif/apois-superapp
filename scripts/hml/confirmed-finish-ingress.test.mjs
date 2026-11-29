import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {ConfirmedNavigationLaunch}=await import(pathToFileURL(process.env.APOIS_FINISH_POLICY).href);
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const identity={authUserId:id(1),profileUserId:id(2),driverId:id(3)};
const rideId=id(4),sessionId=id(5);
const proof=()=>({identity:{...identity},row:{id:rideId,status:'em_viagem',category:'carros',driver_id:identity.driverId,accepted_driver_id:identity.driverId}});
const event={sessionId,rideId,revision:0,action:'FINISH'};
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
async function setup(overrides={}){
 let calls=0;
 const launch=new ConfirmedNavigationLaunch({enabled:true,verify:async()=>proof(),openNative:async()=>({state:'opened',sessionId}),closeNative:async()=>true,handleFinish:async(r,current)=>{assert.equal(r,rideId);assert.equal(current(),true);calls++;return true},...overrides});
 assert.equal(await launch.launch({rideId,phase:'TRIP',openExternal:async()=>assert.fail('external')}),'internal');
 return {launch,calls:()=>calls};
}
test('exact native event uses original handler once',async()=>{
 const {launch,calls}=await setup();
 for(const e of [{...event,rideId:id(9)},{...event,sessionId:id(9)},{...event,revision:1},{...event,price:10},{...event,action:'RATE'},{...event,pin:'0000'}])assert.equal(await launch.receiveNativeIntent(e),'ignored');
 assert.equal(await launch.receiveNativeIntent(event),'handled');
 assert.equal(await launch.receiveNativeIntent(event),'blocked');assert.equal(calls(),1);
});
test('account switch during verification cannot execute finish',async()=>{
 const wait=deferred();let count=0;
 const {launch,calls}=await setup({verify:()=>++count===1?Promise.resolve(proof()):wait.promise});
 const p=launch.receiveNativeIntent(event);
 await launch.invalidate();wait.resolve(proof());
 assert.equal(await p,'stale');assert.equal(calls(),0);
});
test('mismatched backend assignment and phase do not execute finish',async()=>{
 let count=0;const {launch,calls}=await setup({verify:async()=>{const p=proof();if(++count>1)p.row.accepted_driver_id=id(9);return p;}});
 assert.equal(await launch.receiveNativeIntent(event),'stale');assert.equal(calls(),0);
});
test('ambiguous completion stays locked across a new native session',async()=>{
 let calls=0,opens=0;
 const {launch}=await setup({openNative:async()=>({state:'opened',sessionId:++opens===1?sessionId:id(6)}),handleFinish:async()=>{calls++;throw Error('lost response')}});
 assert.equal(await launch.receiveNativeIntent(event),'reconcile');
 assert.equal(launch.onNativeClosed({...event,action:'SESSION_CLOSED'}),true);
 assert.equal(await launch.launch({rideId,phase:'TRIP',openExternal:async()=>assert.fail()}),'internal');
 assert.equal(await launch.receiveNativeIntent({...event,sessionId:id(6)}),'stale');assert.equal(calls,1);
});
test('default disabled mode never invokes handler',async()=>{
 const launch=new ConfirmedNavigationLaunch({verify:async()=>assert.fail(),handleFinish:async()=>assert.fail()});
 assert.equal(await launch.receiveNativeIntent(event),'ignored');
});

test('manual finish cannot overlap native ownership or pending native mutation',async()=>{
 const wait=deferred(),entered=deferred();
 const {launch}=await setup({handleFinish:async()=>{entered.resolve();return wait.promise}});
 await assert.rejects(launch.runManualFinish(rideId,async()=>assert.fail()));
 const pending=launch.receiveNativeIntent(event);await entered.promise;
 assert.equal(launch.onNativeClosed({...event,action:'SESSION_CLOSED'}),true);
 await assert.rejects(launch.runManualFinish(rideId,async()=>assert.fail()));
 wait.resolve(true);assert.equal(await pending,'stale');
 let calls=0;
 assert.equal(await launch.runManualFinish(rideId,async current=>{assert.equal(current(),true);calls++;return true}),true);
 assert.equal(calls,1);
});
test('manual retry refuses terminal or missing server proof',async()=>{
 let count=0;const {launch}=await setup({verify:async()=>++count===1?proof():null});
 assert.equal(launch.onNativeClosed({...event,action:'SESSION_CLOSED'}),true);
 await assert.rejects(launch.runManualFinish(rideId,async()=>assert.fail()));
});
test('manual finish serializes opening, concurrent clicks and account invalidation',async()=>{
 const wait=deferred();let count=0;
 const {launch}=await setup({verify:()=>++count===1?Promise.resolve(proof()):wait.promise});
 assert.equal(launch.onNativeClosed({...event,action:'SESSION_CLOSED'}),true);
 const first=launch.runManualFinish(rideId,async()=>assert.fail());
 await assert.rejects(launch.runManualFinish(rideId,async()=>assert.fail()));
 assert.equal(await launch.launch({rideId,phase:'TRIP',openExternal:async()=>assert.fail()}),'busy');
 await launch.invalidate();wait.resolve(proof());await assert.rejects(first);
});
test('disabled mode preserves original manual callback with no verification',async()=>{
 const launch=new ConfirmedNavigationLaunch({verify:async()=>assert.fail()});
 assert.equal(await launch.runManualFinish(rideId,async current=>{assert.equal(current,undefined);return undefined}),undefined);
});
