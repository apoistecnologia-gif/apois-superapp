// Offline only. No deployment, live accounts, payment or key in these fixtures.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {join} from 'node:path';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {sources88,transform88} from './driver-pix88.mjs';

const component=readFileSync(new URL('DriverPix88.tsx', import.meta.url),'utf8');
const logic=stripTypeScriptTypes(
  component.slice(component.indexOf('const uuid'),component.indexOf('export function DriverPixKey88'))+
  component.slice(component.indexOf('type RideState'),component.indexOf('function Countdown')).replace('export function','function')+
  '\n;({keyInfo,evp,parseAmount,parseOffer,useDriverPix88})',
);
const ride={id:'ride-one',driver_id:'driver',status:'motorista_a_caminho',payment_method:'pix_direct_apois'};
const offer={state:'offer',offer_id:'00000000-0000-4000-8000-000000000001',bank_verified:false,
  amount_cents:2410,extended:false,timed_out:false,server_now:'2026-12-21T12:00:00Z',expires_at:'2026-12-21T12:02:00Z'};
const tick=()=>new Promise(done=>setImmediate(done));

function harness() {
  const resets=[], queue=[], requests=[], timers=new Map(), signals=[];
  const events=new EventTarget(), doc=Object.assign(new EventTarget(),{hidden:false});
  events.addEventListener('apois:driver-resync-964',()=>resets.push(true));
  let auth, state=null, cleanup, deps, count=0;
  const ref={current:()=>{}};
  const api=runInNewContext(logic,{
    document:doc,performance:{now:()=>100},Event,AbortController,
    window:Object.assign(events,{setTimeout:(fn,delay)=>{timers.set(++count,{fn,delay});return count;}}),
    clearTimeout:key=>timers.delete(key),useRef:()=>ref,
    useEffect:(effect,next)=>{
      if(deps && next.every((value,i)=>value===deps[i]))return;
      cleanup?.();deps=next;cleanup=effect();
    },
    useState:()=>[state,next=>{state=next;}],
    supabase:{
      auth:{onAuthStateChange:handler=>{auth=handler;return {data:{subscription:{unsubscribe(){auth=null;}}}};}},
      rpc:(name,args)=>({abortSignal:signal=>{
        requests.push({name,...args});signals.push(signal);
        assert.ok(queue.length,'unexpected RPC');return queue.shift();
      }}),
    },
  });
  return {api,signals,requests,resets,timers,doc,queue,events,auth:(...args)=>auth(...args),
    render:(row=ride,owner='driver')=>api.useDriverPix88(row,owner),
    reply:patch=>queue.push({data:{...offer,...patch},error:null}),stop:()=>cleanup?.()};
}

test('EVP only: v4 and variant, status with masked suffix, never persist key',()=>{
  const {api}=harness();
  assert.ok(api.evp.test(offer.offer_id));
  for(const key of ['12345678901','example@example.com','+5511987654321',offer.offer_id.replace('-4','-1'),offer.offer_id.replace('-8','-e')])assert.ok(!api.evp.test(key));
  for(const state of ['pending','verified']){
    assert.equal(api.keyInfo({state,masked_key:'••••1bca'}).state,state);
    for(const mask of [null,'1234',offer.offer_id])assert.throws(()=>api.keyInfo({state,masked_key:mask}));
  }
  assert.equal(api.keyInfo({state:'none',masked_key:null}).state,'none');
  assert.throws(()=>api.keyInfo({state:'active',masked_key:null}));
  assert.doesNotMatch(component,/localStorage|sessionStorage|indexedDB|console\.|new URLSearchParams/);
  assert.match(component,/evp\.test\(key\).*\!consent/);
  assert.match(component,/session\.session\?\.user\.id!==authId/);
});

test('amount parsing uses integer cents; deadline is server-relative, not wall-clock time',()=>{
  const {api}=harness();
  for(const [s,n] of [['24,1',2410],['24.10',2410],['0,01',1],['2',200],[' 0.29 ',29]])assert.equal(api.parseAmount(s),n);
  for(const s of ['1,235','-1','+1','1e2','00','24,','2.0.1','1 2','1,1x',''])assert.equal(api.parseAmount(s),null);
  assert.equal(api.parseOffer(offer,100).deadline,120100);
  const extended={...offer,extended:true,expires_at:'2026-12-21T12:03:00Z'};
  assert.equal(api.parseOffer(extended,100).deadline,180100);
  for(const bad of [{state:'approved'},{state:'toString'},{server_now:''},{amount_cents:0},{amount_cents:1.02},
    {extended:'true'},{expires_at:extended.expires_at},{bank_verified:true},{offer_id:''},
    {state:'expired',timed_out:false},{state:'received',timed_out:true},{timed_out:undefined}]){
    assert.throws(()=>api.parseOffer({...offer,...bad},100));
  }
});

test('cash, legacy direct Pix and trips already in progress are not gated; mismatched assignment fails closed',()=>{
  const h=harness();
  for(const payment_method of ['cash','dinheiro','pix_direct'])assert.equal(h.render({...ride,payment_method}).blocked,false);
  assert.equal(h.render({...ride,status:'em_viagem'}).blocked,false);
  assert.equal(h.render(ride,'another').blocked,true);
  assert.equal(h.render(null).blocked,false);
  assert.equal(h.requests.length,0);
});

test('only reported + exact cents can submit a single receive; only the server response unlocks movement and PIN',async()=>{
  const h=harness();h.reply({});
  assert.equal(h.render().blocked,true);await tick();
  const first=h.render();assert.equal(first.blocked,true);
  first.refresh({offer:first.offer,cents:2410});assert.equal(h.requests.length,1);
  h.reply({state:'presented',extended:true,expires_at:'2026-12-21T12:03:00Z'});
  first.refresh();await tick();assert.equal(h.render().offer.extended,true);
  h.reply({state:'reported',extended:true});h.render().refresh();await tick();
  const current=h.render();assert.equal(current.blocked,true);
  current.refresh({offer:current.offer,cents:24});assert.equal(h.requests.length,3);
  let resolve;h.queue.push(new Promise(done=>{resolve=done;}));
  const op={offer:current.offer,cents:2410};current.refresh(op);current.refresh(op);
  assert.equal(h.requests.length,4);assert.equal(h.render().saving,true);assert.equal(h.render().blocked,true);
  assert.deepEqual(h.requests.at(-1),{name:'apois_ride_pix_v1',_ride_id:ride.id,_action:'receive',_offer_id:offer.offer_id,_amount_cents:2410});
  resolve({data:{...offer,state:'received'}});await tick();
  assert.equal(h.render().blocked,false);assert.equal(h.timers.size,0);
  assert.equal(h.render({...ride,status:'motorista_chegou'}).blocked,false);
  h.reply({state:'offer'});assert.equal(h.render({...ride,id:'ride-two'}).blocked,true);await tick();
  assert.equal(h.requests.at(-1)._ride_id,'ride-two');h.stop();
});

test('expiry and cancellation ask for authoritative resync only, never locally issue cancellation',async()=>{
  for(const [state,timed_out] of [['expired',true],['cancelled',false],['review',false],['review',true]]){
    const h=harness();h.reply({state,timed_out});h.render();await tick();
    assert.equal(h.render().blocked,true);
    assert.equal(h.requests.length,1);assert.equal(h.requests[0]._action,'status');
    assert.equal(h.resets.length,timed_out||state==='cancelled'?1:0);
    h.stop();assert.equal(h.timers.size,0);
  }
});

test('a reported Pix past its deadline asks for status, not receive or local cancellation',async()=>{
  const h=harness();h.reply({state:'reported',expires_at:offer.server_now});h.render();await tick();
  const current=h.render();h.reply({state:'review',timed_out:true});
  current.refresh({offer:current.offer,cents:2410});await tick();
  assert.deepEqual(h.requests.map(r=>r._action),['status','status']);
  assert.equal(h.render().blocked,true);assert.equal(h.resets.length,1);h.stop();
});

test('resume refreshes in the foreground; changed offer, stale response, logout stay blocked',async()=>{
  const h=harness();h.reply({state:'reported'});h.render();await tick();
  h.doc.hidden=true;h.doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(h.timers.size,0);h.render().refresh();assert.equal(h.requests.length,1);
  h.reply({state:'received',amount_cents:2420});h.doc.hidden=false;h.doc.dispatchEvent(new Event('visibilitychange'));await tick();
  assert.equal(h.render().blocked,true);assert.equal(h.render().offer,null);
  let resolve;h.queue.push(new Promise(done=>{resolve=done;}));h.render().refresh();
  h.auth('SIGNED_OUT',null);assert.equal(h.signals.at(-1).aborted,true);
  resolve({data:{...offer,state:'received'}});await tick();assert.equal(h.render().blocked,true);h.stop();
});

// Pass the BHO1186 composed source root for a full contract check without editing it.
export function checkAssembly88(root){
  const source=Object.fromEntries(Object.entries(sources88).map(([key,path])=>[key,readFileSync(join(root,'src',path),'utf8')]));
  const out=transform88(source), route=out.route;
  for(const anchor of ['if(pixBlocked88||!active||active.status', 'if(pixBlocked88 || !active?.id)',
    'const stillAssigned964 = () => !pixBlocked88', 'useApoisOperationalNotification("motorista", Boolean(operationalRide88)',
    'if (accepted.payment_method!=="pix_direct_apois") void setApoisOperationalNotification',
    'const inNavigationMode = isNavigationRideStatus(operationalRide88?.status)',
    'if (pixBlocked88 || !active) { lastSpokenStatusRef', 'const activeRouteKey = !pixBlocked88 && active ?',
    'const qa239ExternalOnly=():boolean=>pixBlocked88||', 'apois_pix_timeout','apois_pix_driver_cancel',
    '{!pixBlocked88 && active && qa236PinOpen', '{!pixBlocked88 && !incoming && !ratingRide && active?.status==="motorista_chegou"',
    '{!pixBlocked88 && !incoming && !ratingRide && active && active.status === "motorista_a_caminho"',
    'await handleDriverCancelRide(', '<DriverPixWait88 key={active.id}', '<RideChat86 key={active.id}', '<SafetyCard key={active.id}']){
    assert.ok(route.includes(anchor),anchor);
  }
  assert.ok(out.profile.includes('<DriverPixKey88 key={userId} authId={userId}/>'));
  assert.ok(out.recovery.includes('ride.payment_method==="pix_direct_apois"'));
  // Exercise the actual generated terminal handling, not a separate copy of it.
  const logic=route.slice(route.indexOf('const pixEnded88 ='),route.indexOf('const snapshot964 = snapshotLane964'));
  const release=route.slice(route.indexOf('if (canReceiveNext && (!previousTerminal || pixEnded88('),route.indexOf(' presentOffer(pending);'));
  assert.ok(release.startsWith('if (canReceiveNext'));
  for(const cancellation_reason of ['apois_pix_timeout','apois_pix_timeout_review','apois_pix_driver_cancel']){
    const activeRef={current:ride}, pending={id:'next-ride'}, cleanup=[], offers=[];
    const ctx={activeRef,driverId:'driver',incomingRef:{current:null},queuedRideRef:{current:null},ratingRef:{current:null},
      syncClosed:false,syncRevision:0,terminalRideIds:new Set(),retiredRideIds:new Set(),handledRidesRef:{current:new Set()},
      toast:{info(){},warning(){}},setActive:fn=>cleanup.push(fn(ride)),clearDriverRouteVisuals:()=>cleanup.push('route'),
      sanitizeSyncRow:x=>x,previousTerminal:{...ride,status:'expired',cancellation_reason},canReceiveNext:true,pending,
      presentOffer:item=>offers.push(item.id)};
    runInNewContext(stripTypeScriptTypes(logic+'\napplyActive(previousTerminal);applyActive({...previousTerminal,status:"motorista_a_caminho"});\n'+release+' presentOffer(pending);'),ctx);
    assert.equal(activeRef.current,null);assert.deepEqual(cleanup,[null,'route']);
    assert.ok(ctx.terminalRideIds.has(ride.id));assert.deepEqual(offers,['next-ride']);
  }
  for(const k of ['history','detail','receipt','earnings'])assert.ok(out[k].includes('pix_direct_apois'));
  assert.throws(()=>transform88(out));
  assert.throws(()=>transform88({...source,route:source.route.replace('data-apois-driver-tools86','drift')}));
}
