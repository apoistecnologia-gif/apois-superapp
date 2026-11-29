import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {ConfirmedNavigationLaunch}=await import(pathToFileURL(process.env.APOIS_BOARDING_POLICY).href);
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const identity={authUserId:id(1),profileUserId:id(2),driverId:id(3)},rideId=id(4);
const proof=(status='motorista_a_caminho',i=identity)=>({identity:i,row:{id:rideId,status,category:'carros',driver_id:i.driverId,accepted_driver_id:i.driverId}});
const fixture=verify=>new ConfirmedNavigationLaunch({enabled:true,verify,openNative:async()=>assert.fail('unexpected native'),closeNative:async()=>true});
test('one boarding attempt, existing arrival/start callback, then release navigation gate',async()=>{
 let state='motorista_a_caminho',starts=0;
 const f=fixture(async()=>proof(state));
 await f.runBoarding(rideId,async(check,current)=>{
  await check('BOARDING');assert.equal(current(),true);
  await assert.rejects(f.runBoarding(rideId,async()=>assert.fail()));
  assert.equal(await f.launch({rideId,phase:'PICKUP',openExternal:async()=>assert.fail()}),'busy');
  state='motorista_chegou';await check('ARRIVED');starts++;
  state='em_viagem';await check('TRIP');
 });
 assert.equal(starts,1);
 await assert.rejects(f.runBoarding(rideId,async()=>assert.fail()));
});
test('account or assignment change while GPS is pending prevents start',async()=>{
 let state=proof();const f=fixture(async()=>state);
 await assert.rejects(f.runBoarding(rideId,async check=>{
  state=proof('motorista_chegou',{...identity,authUserId:id(9)});
  await check('ARRIVED');assert.fail('must not start');
 }));
});
test('invalidation after initial read and unavailable arrival prevent old PIN mutation',async()=>{
 const f=fixture(async()=>proof());
 await assert.rejects(f.runBoarding(rideId,async check=>{await f.invalidate();await check('BOARDING');assert.fail()}));
 await assert.rejects(f.runBoarding(rideId,async check=>{await check('ARRIVED');assert.fail()}));
});
test('unconfirmed trip acknowledgement does not authorize destination launch',async()=>{
 const f=fixture(async()=>proof('motorista_chegou'));
 await assert.rejects(f.runBoarding(rideId,async check=>{await check('ARRIVED');await check('TRIP');assert.fail()}));
});
test('disabled behavior remains original, no proof reads',async()=>{
 const f=new ConfirmedNavigationLaunch({verify:async()=>assert.fail()});
 let calls=0;await f.runBoarding(rideId,async(check,current)=>{await check('ARRIVED');assert.equal(current,undefined);calls++});assert.equal(calls,1);
});
