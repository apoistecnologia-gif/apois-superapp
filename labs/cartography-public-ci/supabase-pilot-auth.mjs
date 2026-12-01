// Portable server-side pilot authorization for the isolated CNEFE Edge candidate.
// Never interpret unverified JWT claims as authorization. No live calls in tests.
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const decode=t=>{try{const p=t.split('.')[1].replaceAll('-','+').replaceAll('_','/');return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(p),c=>c.charCodeAt(0))))}catch{return null}};
const isToken=t=>typeof t==='string'&&t.length<=4096&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(t);
export function createPilotAuthorization({origin,publishableKey,pilotIds,send=fetch,now=Date.now,returnActor=false,sessionKey,allowAllAuthenticated=false}={}){
 const u=new URL(origin);
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.pathname!=='/'||u.search||u.hash||typeof publishableKey!=='string'||!/^sb_publishable_[A-Za-z0-9_-]{10,200}$/.test(publishableKey)||typeof allowAllAuthenticated!=='boolean'||(allowAllAuthenticated?pilotIds!==undefined:(!Array.isArray(pilotIds)||pilotIds.length<1||pilotIds.length>20||!pilotIds.every(uuid)||new Set(pilotIds).size!==pilotIds.length))||typeof send!=='function')throw Error('pilot_configuration_invalid');
 if(sessionKey!==undefined&&(typeof sessionKey!=='string'||!/^sb_secret_[A-Za-z0-9_-]{10,200}$/.test(sessionKey)||sessionKey===publishableKey))throw Error('session_configuration_invalid');
 if(allowAllAuthenticated&&sessionKey===undefined)throw Error('current_session_required_for_all_accounts');
 const issuer=u.origin+'/auth/v1',target=issuer+'/user',pilots=new Set(pilotIds);
 const sessionTarget=u.origin+'/rest/v1/rpc/apois_cnefe_lab_session_current_v1';
 async function sessionCurrent(c,signal){
  const r=await send(sessionTarget,{method:'POST',headers:{apikey:sessionKey,'content-type':'application/json',accept:'application/json'},body:JSON.stringify({p_actor:c.sub,p_session:c.session_id}),redirect:'error',credentials:'omit',cache:'no-store',signal});
  if(signal.aborted||r.status!==200||r.redirected||(r.url&&r.url!==sessionTarget)||!/^application\/json(?:;|$)/i.test(r.headers.get('content-type')||'')||!r.body||Number(r.headers.get('content-length'))>32){await r.body?.cancel().catch(()=>{});return false;}
  const reader=r.body.getReader();let value='',size=0;const decoder=new TextDecoder('utf-8',{fatal:true});
  try{for(;;){const chunk=await reader.read();if(chunk.done)break;if(signal.aborted||(size+=chunk.value.byteLength)>32)return false;value+=decoder.decode(chunk.value,{stream:true});}value+=decoder.decode();}
  finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  return !signal.aborted&&value.trim()==='true';
 }
 const claims=token=>{const c=isToken(token)?decode(token):null;return c&&c.iss===issuer&&c.role==='authenticated'&&(c.aud==='authenticated'||Array.isArray(c.aud)&&c.aud.length===1&&c.aud[0]==='authenticated')&&uuid(c.sub)&&uuid(c.session_id)&&Number.isSafeInteger(c.exp)&&c.exp>Math.floor(now()/1000)&&c.is_anonymous!==true&&(allowAllAuthenticated||pilots.has(c.sub))?c:null};
 let active=0;
 return async(token,{signal}={})=>{
  const c=claims(token);if(!c||signal?.aborted||active>=8)return false;
  const deadline=AbortSignal.timeout(1500),combined=signal?AbortSignal.any([signal,deadline]):deadline;
  active++;
  try{
   const r=await send(target,{method:'GET',headers:{apikey:publishableKey,authorization:'Bearer '+token,accept:'application/json'},redirect:'error',credentials:'omit',cache:'no-store',signal:combined});
   if(combined.aborted||r.status!==200||r.redirected||(r.url&&r.url!==target)||!/^application\/json(?:;|$)/i.test(r.headers.get('content-type')||'')||!r.body||Number(r.headers.get('content-length'))>65536){await r.body?.cancel().catch(()=>{});return false;}
   const reader=r.body.getReader(),chunks=[];let size=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;if(combined.aborted||(size+=value.byteLength)>65536)return false;chunks.push(value)}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
   const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
   const user=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)),fresh=claims(token);
   const ok=!combined.aborted&&!!fresh&&fresh.sub===c.sub&&user?.id===c.sub&&user.role==='authenticated'&&user.is_anonymous!==true;
   if(!ok)return false;
   if(sessionKey!==undefined&&!(await sessionCurrent(fresh,combined)))return false;
   if(combined.aborted||!claims(token))return false;
   return returnActor?user.id:true;
  }catch{return false}finally{active--}
 };
}
