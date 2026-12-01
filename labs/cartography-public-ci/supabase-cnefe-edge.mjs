// Edge-compatible composition, with explicit route mapping and default-off switch.
// Not deployed. All configuration must come from server-side environment secrets.
import {createPilotAuthorization} from './supabase-pilot-auth.mjs';
import {createSupabaseStreetGateway} from './supabase-street-rpc.mjs';
const response=(status,error)=>Response.json({error},{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
// Hosted Deno can expose a zero-byte stream even on a bodyless OPTIONS.
// Do not mistake stream existence for a payload. Bound reading and fail closed.
async function emptyRequestBody(req){
 if(req.signal?.aborted||req.headers.has('transfer-encoding'))return false;
 const length=req.headers.get('content-length');
 if(length!==null&&length!=='0')return false;
 const encoding=req.headers.get('content-encoding');
 if(encoding!==null&&encoding.toLowerCase()!=='identity')return false;
 if(!req.body)return true;
 let reader,timer;
 try{
  reader=req.body.getReader();
  const deadline=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),500)});
  for(let i=0;i<8;i++){
   const chunk=await Promise.race([reader.read(),deadline]);
   if(!chunk||req.signal?.aborted)return false;
   if(chunk.done)return true;
   if(!(chunk.value instanceof Uint8Array)||chunk.value.byteLength!==0)return false;
  }
  return false;
 }catch{return false}
 finally{
  clearTimeout(timer);
  if(reader){void reader.cancel().catch(()=>{});try{reader.releaseLock()}catch{}}
 }
}
export function createCnefeEdge({enabled=false,origin,publishableKey,serverKey,pilotIds,send=fetch,now=Date.now,quota=false,requireCurrentSession=false,allowAllAuthenticated=false,geographic=false}={}){
 if(enabled!==true)return async()=>response(503,'search_disabled');
 if(allowAllAuthenticated===true&&(quota!==true||requireCurrentSession!==true))throw Error('authenticated_mode_requires_quota_and_session');
 if(geographic&&(quota!==true||requireCurrentSession!==true))throw Error('geographic_requires_quota_and_session');
 if(publishableKey===serverKey)throw Error('credential_separation_required');
 const authorize=createPilotAuthorization({origin,publishableKey,pilotIds,send,now,returnActor:quota,allowAllAuthenticated,sessionKey:requireCurrentSession?serverKey:undefined});
 const gateway=createSupabaseStreetGateway({origin,serverKey,authorize,send,quota,geographic});
 return async req=>{
  const url=new URL(req.url);
  if(!['/apois-cnefe-hml','/functions/v1/apois-cnefe-hml'].includes(url.pathname))return response(404,'not_found');
  if(!['GET','OPTIONS'].includes(req.method))return response(405,'method_not_allowed');
  if(url.href.length>1500||url.hash||!(await emptyRequestBody(req)))return response(400,'invalid_request');
  const mapped=new URL('https://edge.invalid/maps/v2/street-search');mapped.search=url.search;
  const headers=new Headers(req.headers);
  headers.delete('content-length');headers.delete('content-encoding');
  // Native Supabase clients send the public apikey header together with a user JWT.
  // The key is not authorization. The existing pilot auth still verifies the JWT.
  if(headers.has('apikey')&&headers.get('apikey')!==publishableKey)return response(403,'api_key_denied');
  headers.delete('apikey');
  if(req.method==='OPTIONS'){
   const raw=headers.get('access-control-request-headers')||'';
   const names=raw.toLowerCase().split(',').map(s=>s.trim()).filter(Boolean);
   if(names.length===2&&new Set(names).size===2&&names.includes('apikey')&&names.includes('authorization'))headers.set('access-control-request-headers','authorization');
  }
  const r=await gateway(new Request(mapped,{method:req.method,headers,signal:req.signal}));
  if(r.status===204&&r.headers.get('access-control-allow-origin')==='https://localhost'){
   const out=new Headers(r.headers);out.set('access-control-allow-headers','authorization, apikey');return new Response(null,{status:204,headers:out});
  }
  return r;
 };
}
