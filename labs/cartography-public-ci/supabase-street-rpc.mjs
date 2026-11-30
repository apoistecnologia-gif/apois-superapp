// Offline candidate for a service-only PostgreSQL RPC transport.
// Not deployed. Never import in a mobile bundle. Caller provides pilot authorization.
import {createStreetSearchHandler} from './street-search-boundary.mjs';
const MAX=65536;
export function createSupabaseStreetLookup({origin,serverKey,send=fetch}={}){
 const u=new URL(origin);
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.pathname!=='/'||u.search||u.hash||typeof serverKey!=='string'||serverKey.length<20||serverKey.length>4096||/[\s\p{C}]/u.test(serverKey)||typeof send!=='function')throw Error('invalid_server_configuration');
 // Require server credential format, never accept a publishable key. A legacy
 // JWT must be independently verified by deployment configuration as service_role.
 if(!serverKey.startsWith('sb_secret_'))throw Error('server_secret_required');
 const endpoint=new URL('/rest/v1/rpc/apois_cnefe_lab_search_v1',u).href;
 return async(q,municipality,limit,{signal}={})=>{
  if(typeof q!=='string'||q.trim().length<3||q.length>120||/[\p{C}]/u.test(q)||!/^(2611101|2918407|2208007|2205003)$/.test(municipality)||!Number.isInteger(limit)||limit<1||limit>20)throw Error('invalid_search');
  const deadline=AbortSignal.timeout(2000),combined=signal?AbortSignal.any([signal,deadline]):deadline;
  if(combined.aborted)throw Error('search_cancelled');
  const r=await send(endpoint,{method:'POST',headers:{apikey:serverKey,'content-type':'application/json',accept:'application/json'},body:JSON.stringify({p_query:q,p_municipality:municipality,p_limit:limit}),redirect:'error',credentials:'omit',cache:'no-store',signal:combined});
  if(combined.aborted||r.redirected||(r.url&&r.url!==endpoint)||r.status!==200||!r.headers.get('content-type')?.startsWith('application/json')||Number(r.headers.get('content-length'))>MAX){await r.body?.cancel().catch(()=>{});throw Error('rpc_unavailable');}
  const reader=r.body?.getReader();if(!reader)throw Error('rpc_unavailable');
  const chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;if(combined.aborted||(size+=value.byteLength)>MAX)throw Error('rpc_unavailable');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  if(combined.aborted)throw Error('rpc_unavailable');
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  const rows=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if(!Array.isArray(rows)||rows.length>limit)throw Error('rpc_unavailable');
  return rows;
 };
}
export function createSupabaseStreetGateway({authorize,origin,serverKey,send}={}){
 return createStreetSearchHandler({authorize,lookup:createSupabaseStreetLookup({origin,serverKey,send})});
}
