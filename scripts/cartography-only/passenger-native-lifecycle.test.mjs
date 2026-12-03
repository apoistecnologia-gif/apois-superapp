import test from 'node:test';
import assert from 'node:assert/strict';
import {patchPush,patchGps,patchGpsWatch} from './apply-passenger-native-lifecycle.mjs';
test('proxy is never returned from async loader; all three callers unwrap only the plain wrapper',async()=>{
 const src='const loadPlugin = async () => { const mod = await import("x"); return mod.PushNotifications; };\n'+Array(3).fill('const PushNotifications = await loadPlugin();').join('\n')+'\nexport const initializePush = async (): Promise<PushState> => { return state; };';
 const out=patchPush(src);
 assert.equal(out.split('const { plugin: PushNotifications } = await loadPlugin();').length-1,3);
 const fn=out.slice(0,out.indexOf(';\n')+1).replace('await import("x")','{PushNotifications:proxy}');
 let thenReads=0;
 const proxy=new Proxy({}, {get(_target,key){if(key==='then'){thenReads++;return ()=>{throw Error('then called');};}return undefined;}});
 const load=new Function('proxy',fn+'return loadPlugin;')(proxy);
 const result=await load();
 assert.equal(result.plugin,proxy);
 assert.equal(thenReads,0);
 assert.throws(()=>patchPush(src.replace('return mod.PushNotifications;','return null;')));
});
test('late GPS registration is cleared rather than replacing the new generation',async()=>{
 const src='  useEffect(() => {\n    mountedRef.current = true;\n    const start = async () => {\n      if (!mountedRef.current) return;\n      try {\n        watchIdRef.current = await Geolocation.watchPosition({},()=>{if (!mountedRef.current) return;updates++;});\n      } catch (watchError) {\n      }\n    };\n    void start();\n    return () => {\n      mountedRef.current = false;\n      const watchId = watchIdRef.current;\n      watchIdRef.current = null;\n      if (watchId) void Geolocation.clearWatch({ id: watchId });\n    };\n  }, [checkPermissions, refreshLocation, updateLocationState]);';
 const out=patchGpsWatch(src);
 assert.throws(()=>patchGps(src),/GPS cache anchor drift/); // Full transform must still reject incomplete input.
 const run=new Function('Geolocation','useEffect','mountedRef','watchIdRef','checkPermissions','refreshLocation','updateLocationState','updates',out+'return ()=>updates;');
 const registrations=[],cleared=[],cleanups=[];
 const geo={watchPosition(_opts,callback){return new Promise(resolve=>registrations.push({resolve,callback}));},async clearWatch({id}){cleared.push(id);}};
 const mounted={current:true},watch={current:null};
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 const setup=()=>run(geo,fn=>cleanups.push(fn()),mounted,watch,null,null,null,0);
 const oldCount=setup();
 cleanups[0]();
 const newCount=setup();
 registrations[1].resolve('new');await tick();
 registrations[0].resolve('old');await tick();
 registrations[0].callback();registrations[1].callback();
 assert.equal(oldCount(),0);assert.equal(newCount(),1);
 assert.equal(watch.current,'new');assert.deepEqual(cleared,['old']);
 cleanups[1]();await tick();
 assert.deepEqual(cleared,['old','new']);
 assert.equal(watch.current,null);
});

test('explicit original shell push disable prevents any native plugin registration',async()=>{
 const src='const loadPlugin = async () => { const mod = await import("x"); return mod.PushNotifications; };\n'+Array(3).fill('const PushNotifications = await loadPlugin();').join('\n')+'\nexport const initializePush = async (): Promise<PushState> => { calls++; return state; };';
 const patched=patchPush(src);
 const guard=patched.slice(patched.indexOf('export const initializePush')).replace('export const initializePush = async (): Promise<PushState>','const initializePush = async ()').replace('import.meta.env["VITE_APOIS_SUPERAPP_RIDES_PUSH_ENABLED"]','flag');
 const create=new Function('flag','let calls=0;let state={status:"idle",token:null,lastError:null};const setState=patch=>Object.assign(state,patch);'+guard+'return {initializePush,count:()=>calls};');
 const disabled=create("0"); assert.equal((await disabled.initializePush()).status,"unsupported"); assert.equal(disabled.count(),0);
 for(const flag of ["1",undefined]){const enabled=create(flag);await enabled.initializePush();assert.equal(enabled.count(),1);}
});
