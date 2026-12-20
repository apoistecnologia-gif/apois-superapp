// Node 24, offline. Pass the three composed sources BEFORE the final overlay.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {keeper, broadcast} from './driver-gps.mjs';

const flush = () => new Promise(resolve => setImmediate(resolve));
function compile(source, globals, entry) {
  const ts = source.replace(/^import [^;]+;/gm,'').replace(/^export /gm,'')
    .replaceAll('import.meta.env.DEV','false').replaceAll(/import\.meta\.env\.VITE_\w+/g,'"fixture"');
  return runInNewContext(stripTypeScriptTypes(ts)+'\n;('+entry+')',globals,{timeout:1000});
}

export function exercise(k,b,n) {
  const fixedK=keeper(k),fixedB=broadcast(b);
  async function run({fixed=true,android=true,fail=false,visible=true,offlineAck=true}={}) {
    const log=[], pending=[], clean=[], auth=[], listeners={};
    const watch=()=>log.push('watch');
    const window={localStorage:{getItem:()=> '1',setItem(){},removeItem(){}},
      addEventListener(name,fn){(listeners[name]??=[]).push(fn);},removeEventListener(){},
      dispatchEvent({type,detail}){log.push(detail.reason||type);for(const fn of listeners[type]||[]) fn({detail});},
      setInterval(){return 1;},clearInterval(){}};
    const mock={window,document:{...window,visibilityState:visible?'visible':'hidden'},localStorage:window.localStorage,
      navigator:{geolocation:{watchPosition:watch,getCurrentPosition(){},clearWatch(){}}},
      CustomEvent:class{constructor(type,{detail}){this.type=type;this.detail=detail;}},
      requestPostAuthPermissions:async()=>{await Promise.resolve();},useRef:current=>({current}),useCallback:f=>f,
      useEffect:f=>clean.push(f()),supabase:{auth:{getSession:async()=>({data:{session:{}}}),
        onAuthStateChange(f){auth.push(f);return {data:{subscription:{unsubscribe(){}}}};}},
        rpc:async(_,p)=>{log.push(p._online?'online':'offline');return {error:offlineAck?null:{message:'synthetic'}};}},
      DriverLocation:{start(){log.push('start');return new Promise(resolve=>pending.push(resolve));},
        stop:async()=>log.push('stop')},isNativeAndroidDriverLocation:()=>android,ensureForegroundLocationPermission:async()=>true};
    const api=compile(n.slice(n.indexOf('type NativeTicket973'),n.indexOf('  await DriverLocation.stop();')+'  await DriverLocation.stop();'.length)+'\n}',
      {...mock},'{startNativeDriverLocation,stopNativeDriverLocation,ownsNativeGps973}');
    const attempts=[];
    const start=api.startNativeDriverLocation;
    api.startNativeDriverLocation=(...args)=>{attempts.push('request');return start(...args);};
    compile(fixed?fixedK:k,{...mock,...api},'DriverPresenceKeeper')();
    if(android)compile(fixed?fixedB:b,{...mock,...api},'useDriverBroadcast')('synthetic',true,null,()=>false);
    await flush();
    const ack=async()=>{for(const resolve of pending.splice(0))resolve({started:!fail});await flush();};
    return {log,ack,api,auth,clean,window,mock,attempts};
  }
  test('14050: two owners invalidate the screen before ACK',async()=>{
    const {log,ack,attempts}=await run({fixed:false}); await ack();
    assert.equal(attempts.length,2);
    assert.ok(log.includes('start')&&log.includes('background_location_unavailable'),log.join(','));
  });
  test('Android: one start, no spurious offline or browser fallback',async()=>{
    const {log,ack,window,attempts}=await run();window.dispatchEvent({type:'online',detail:{}});await ack();
    assert.equal(attempts.length,1);
    assert.deepEqual(log,['start','online']);
  });
  for(const offlineAck of [true,false])test('real failure preserves RPC guard: '+offlineAck,async()=>{
    const {log,ack}=await run({fail:true,offlineAck});await ack();
    assert.ok(log.includes(offlineAck?'background_location_unavailable':'background_location_unavailable_offline_unconfirmed'));
    assert.ok(log.includes('offline')&&!log.includes('watch'));
  });
  test('logout during pending ACK cannot resurrect presence',async()=>{
    const {auth,log,ack}=await run();auth.forEach(fn=>fn('SIGNED_OUT'));await ack();
    assert.ok(log.includes('stop')&&!log.includes('background_location_unavailable')&&!log.includes('online'));
  });
  test('newer ride recovery is not rolled back by an old ACK',async()=>{
    const {api,log,ack}=await run();const recovery=api.startNativeDriverLocation({revision:0,sent:false});
    await flush();await ack();assert.equal(await recovery,true);assert.deepEqual(log,['start','start']);
  });
  test('explicit offline invalidates pending start before its ACK',async()=>{
    const {window,log,ack}=await run();
    window.dispatchEvent({type:'apois:driver-presence-change',detail:{online:false}});
    await ack();assert.deepEqual(log,['start','apois:driver-presence-change','stop','offline']);
  });
  test('hidden Android never starts; web retains browser location',async()=>{
    assert.deepEqual((await run({visible:false})).log,[]);
    assert.ok((await run({android:false})).log.includes('watch'));
  });
  test('wrong composition rejected',()=>{assert.throws(()=>keeper(fixedK));assert.throws(()=>broadcast(fixedB));});
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const read=path=>readFileSync(resolve(process.argv[2],'src',path),'utf8');
  exercise(read('components/DriverPresenceKeeper.tsx'),read('hooks/useDriverBroadcast.ts'),read('lib/driverNativeLocation.ts'));
}
