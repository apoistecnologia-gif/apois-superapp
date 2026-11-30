import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {ConfirmedNavigationLaunch}=await import(pathToFileURL(process.env.APOIS_ESRI_WEB_POLICY).href);
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const rideId=id(4),sessionId=id(5),identity={authUserId:id(1),profileUserId:id(2),driverId:id(3)};
const proof=status=>({identity:{...identity},row:{id:rideId,status,category:'carros',driver_id:id(3),accepted_driver_id:id(3)}});
const event=action=>({sessionId,rideId,revision:0,action});
async function fixture({phase='TRIP',close=async()=>true,read,handle=()=>true,enabled=true}={}){
 let reads=0,closes=0,returns=0,finishes=0,external=0;
 const launch=new ConfirmedNavigationLaunch({enabled,verify:async q=>{
  reads++;return read?read(q,reads):proof(q.phase==='COMPLETED'?'finalizada':q.phase==='PICKUP'||q.phase==='BOARDING'?'motorista_a_caminho':'em_viagem');
 },openNative:async()=>({state:'opened',sessionId}),closeNative:async()=>{closes++;return close();},
 handleFinish:async()=>{finishes++;return true;},handleEsriReturn:(action,ride,p,current)=>{
  assert.equal(ride,rideId);assert.equal(p,phase);assert.ok(current());returns++;return handle(action);
 }});
 assert.equal(await launch.launch({rideId,phase,openExternal:async()=>{external++;}}),enabled?'internal':'external');
 return {launch,counts:()=>({reads,closes,returns,finishes,external})};
}
test('Esri finish reveals original UI without invoking the mutation',async()=>{
 const f=await fixture();assert.equal(await f.launch.receiveNativeIntent(event('ESRI_OPEN_FINISH')),'handled');
 assert.equal(await f.launch.receiveNativeIntent(event('ESRI_OPEN_FINISH')),'ignored');
 assert.deepEqual(f.counts(),{reads:3,closes:1,returns:1,finishes:0,external:0});
});
test('rating requires completed proof and never calls finish',async()=>{
 const f=await fixture();assert.equal(await f.launch.receiveNativeIntent(event('ESRI_OPEN_RATING')),'handled');
 assert.equal(f.counts().finishes,0);
 const bad=await fixture({read:()=>proof('em_viagem')});assert.equal(await bad.launch.receiveNativeIntent(event('ESRI_OPEN_RATING')),'stale');
 assert.equal(bad.counts().closes,0);
});
test('pickup external returns to original controls, does not launch external automatically',async()=>{
 const f=await fixture({phase:'PICKUP'});
 assert.equal(await f.launch.receiveNativeIntent(event('ESRI_OPEN_FINISH')),'ignored');
 assert.equal(await f.launch.receiveNativeIntent(event('ESRI_RETURN_EXTERNAL')),'handled');
 assert.equal(f.counts().external,0);
});
test('wrong reference or extra payload is ignored, ambiguous close blocks',async()=>{
 const f=await fixture({close:async()=>false});
 for(const bad of [{...event('ESRI_OPEN_FINISH'),rideId:id(8)},{...event('ESRI_OPEN_FINISH'),sessionId:id(9)},{...event('ESRI_OPEN_FINISH'),revision:2},{...event('ESRI_OPEN_FINISH'),amount:1}])
  assert.equal(await f.launch.receiveNativeIntent(bad),'ignored');
 assert.equal(await f.launch.receiveNativeIntent(event('ESRI_OPEN_FINISH')),'uncertain');
 assert.equal(f.counts().returns,0);
 await assert.rejects(f.launch.runExternal(async()=>assert.fail()));
});
test('assignment loss after detach prevents callback; no auto replay',async()=>{
 const f=await fixture({read:(q,n)=>n===3?{...proof('em_viagem'),row:{...proof('em_viagem').row,accepted_driver_id:id(9)}}:proof('em_viagem')});
 assert.equal(await f.launch.receiveNativeIntent(event('ESRI_OPEN_FINISH')),'stale');
 assert.equal(f.counts().returns,0);assert.equal(f.counts().finishes,0);
});
test('hard disabled preserves original fallback',async()=>{
 const f=await fixture({enabled:false});
 assert.equal(await f.launch.receiveNativeIntent(event('ESRI_OPEN_FINISH')),'ignored');
 assert.deepEqual(f.counts(),{reads:0,closes:0,returns:0,finishes:0,external:1});
});
