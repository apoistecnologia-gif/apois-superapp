// Offline candidate for a service-only PostgreSQL RPC transport.
// Not deployed. Never import in a mobile bundle. Caller provides pilot authorization.
import {createStreetSearchHandler,StreetSearchRateLimited} from './street-search-boundary.mjs';
const MAX=65536;
export function createSupabaseStreetLookup({origin,serverKey,send=fetch,quota=false,geographic=false}={}){
 const u=new URL(origin);
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.pathname!=='/'||u.search||u.hash||typeof serverKey!=='string'||serverKey.length<20||serverKey.length>4096||/[\s\p{C}]/u.test(serverKey)||typeof send!=='function')throw Error('invalid_server_configuration');
 // Require server credential format, never accept a publishable key. A legacy
 // JWT must be independently verified by deployment configuration as service_role.
 if(!serverKey.startsWith('sb_secret_'))throw Error('server_secret_required');
 if(geographic&&!quota)throw Error('geographic_requires_quota');
 const endpoint=new URL(geographic?'/rest/v1/rpc/apois_cnefe_lab_search_geo_quota_v2':quota?'/rest/v1/rpc/apois_cnefe_lab_search_quota_v1':'/rest/v1/rpc/apois_cnefe_lab_search_v1',u).href;
 return async(q,municipality,limit,{signal,actor,bias=null}={})=>{
  if(quota&&(typeof actor!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(actor)))throw Error('verified_actor_required');
  if(typeof q!=='string'||q.trim().length<3||q.length>120||/[\p{C}]/u.test(q)||!/^(2611101|2918407|2208007|2205003)$/.test(municipality)||!Number.isInteger(limit)||limit<1||limit>20)throw Error('invalid_search');
  const deadline=AbortSignal.timeout(2000),combined=signal?AbortSignal.any([signal,deadline]):deadline;
  if(combined.aborted)throw Error('search_cancelled');
  const r=await send(endpoint,{method:'POST',headers:{apikey:serverKey,'content-type':'application/json',accept:'application/json'},body:JSON.stringify({p_query:q,p_municipality:municipality,p_limit:limit,...(quota?{p_actor:actor}:{}),...(geographic?{p_bias_lat:bias?.lat??null,p_bias_lng:bias?.lng??null}:{})}),redirect:'error',credentials:'omit',cache:'no-store',signal:combined});
  if(combined.aborted||r.redirected||(r.url&&r.url!==endpoint)||r.status!==200||!r.headers.get('content-type')?.startsWith('application/json')||Number(r.headers.get('content-length'))>MAX){await r.body?.cancel().catch(()=>{});throw Error('rpc_unavailable');}
  const reader=r.body?.getReader();if(!reader)throw Error('rpc_unavailable');
  const chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;if(combined.aborted||(size+=value.byteLength)>MAX)throw Error('rpc_unavailable');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  if(combined.aborted)throw Error('rpc_unavailable');
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  const result=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if(quota&&result?.allowed===false&&result.reason==='rate_limited'&&Array.isArray(result.rows)&&result.rows.length===0)throw new StreetSearchRateLimited();
  if(quota&&result?.allowed!==true)throw Error('rpc_unavailable');
  const rows=quota?result.rows:result;
  if(!Array.isArray(rows)||rows.length>limit)throw Error('rpc_unavailable');
  return rows;
 };
}
export function createSupabaseStreetGateway({authorize,origin,serverKey,send,quota=false,geographic=false}={}){
 return createStreetSearchHandler({authorize,requireActor:quota,geographic,lookup:createSupabaseStreetLookup({origin,serverKey,send,quota,geographic})});
}
