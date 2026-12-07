import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reconcileDriverSession,driverSessionStorage,resolveDriverUser,createDriverRecoveryLoop} from './driver-session-continuity.ts';
const issuer='https://fixture.invalid/auth/v1',now=Date.now(),exp=Math.floor(now/1000)+1000;
const jwt=(over={})=>'header.'+Buffer.from(JSON.stringify({sub:'user1',session_id:'sid1',iss:issuer,exp,...over})).toString('base64url')+'.signature';
const raw=JSON.stringify({access_token:jwt(),refresh_token:'old',user:{id:'user1'},expires_at:exp});
const native={accessToken:jwt({exp:exp+100}),refreshToken:'new'};
test('newer native pair for same project, account and session only',()=>{
 const merged=JSON.parse(reconcileDriverSession(raw,native,issuer,now));
 assert.equal(merged.refresh_token,'new');assert.equal(merged.expires_at,exp+100);assert.equal(merged.user.id,'user1');
 for(const change of [{sub:'user2'},{session_id:'sid2'},{iss:'https://foreign.invalid/auth/v1'},{exp},{exp:exp-1}]){
  assert.equal(reconcileDriverSession(raw,{...native,accessToken:jwt({exp:exp+100,...change})},issuer,now),raw);
 }
 assert.equal(reconcileDriverSession(null,native,issuer,now),null);
});
test('explicit logout cannot be undone by delayed native result',async()=>{
 const values=new Map([['session',raw]]);
 const port={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 let release;const store=driverSessionStorage(port,'session',issuer,()=>new Promise(r=>{release=r}));
 const read=store.getItem('session');store.removeItem('session');release(native);
 assert.equal(await read,null);assert.equal(await store.getItem('session'),null);
});
test('same existing storage key remains across new storage adapter',async()=>{
 const values=new Map([['session',raw]]);
 const port={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const a=driverSessionStorage(port,'session',issuer,async()=>native);
 assert.equal(JSON.parse(await a.getItem('session')).refresh_token,'new');
 const b=driverSessionStorage(port,'session',issuer,async()=>null);
 assert.equal(JSON.parse(await b.getItem('session')).refresh_token,'new');
});
test('network failures are not logout; retry can recover',async()=>{
 let attempt=0;
 const auth={getUser:async()=>++attempt===3?{data:{user:{id:'u'}},error:null}:{data:{user:null},error:Error('offline')},getSession:async()=>({data:{session:{}},error:null})};
 assert.deepEqual(await resolveDriverUser(auth,async()=>{}),{state:'authenticated',user:{id:'u'}});
 const unavailable=await resolveDriverUser({...auth,getUser:async()=>{throw Error('offline')}},async()=>{});
 assert.equal(unavailable.state,'unavailable');
 const logout=await resolveDriverUser({getUser:async()=>({data:{user:null},error:Error('missing')}),getSession:async()=>({data:{session:null},error:null})},async()=>{});
 assert.equal(logout.state,'signed_out');
});

test('native recovery does not read or change unrelated storage',async()=>{
 const values=new Map([['session',raw],['other','courier-or-pkce']]);let calls=0;
 const port={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const store=driverSessionStorage(port,'session',issuer,async()=>{calls++;throw Error('native unavailable')});
 assert.equal(await store.getItem('other'),'courier-or-pkce');assert.equal(calls,0);
 assert.equal(await store.getItem('session'),raw);assert.equal(calls,1);
 assert.equal(values.get('other'),'courier-or-pkce');
});
test('account replacement wins while prior native read is pending',async()=>{
 const values=new Map([['session',raw]]);
 const port={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 let release;const store=driverSessionStorage(port,'session',issuer,()=>new Promise(r=>{release=r}));
 const read=store.getItem('session');
 const replacement=JSON.stringify({access_token:jwt({sub:'user2',session_id:'sid2'}),refresh_token:'replacement',user:{id:'user2'}});
 store.setItem('session',replacement);release(native);
 assert.equal(await read,replacement);assert.equal(values.get('session'),replacement);
});
test('expired native credentials cannot replace an existing session',()=>{
 const expired=Math.floor(now/1000)-1;
 const old=JSON.stringify({access_token:jwt({exp:expired-100}),refresh_token:'expired-old',user:{id:'user1'}});
 assert.equal(reconcileDriverSession(old,{accessToken:jwt({exp:expired}),refreshToken:'expired-new'},issuer,now),old);
});

test('bootstrap retries after outage, then stops after success',async()=>{
 let calls=0;
 const loop=createDriverRecoveryLoop(async()=>++calls===2);
 await loop.retry();await loop.retry();await loop.retry();
 assert.equal(calls,2);
});
test('bootstrap is single flight and disposal invalidates late completion',async()=>{
 let calls=0,release;
 const loop=createDriverRecoveryLoop(async current=>{
  calls++;await new Promise(r=>{release=r});assert.equal(current(),false);return true;
 });
 const pending=loop.retry();await loop.retry();assert.equal(calls,1);
 loop.dispose();release();await pending;await loop.retry();assert.equal(calls,1);
});
test('transient rejected bootstrap remains retryable',async()=>{
 let calls=0;const loop=createDriverRecoveryLoop(async()=>{if(++calls===1)throw Error('offline');return true;});
 await loop.retry();await loop.retry();await loop.retry();assert.equal(calls,2);
});
