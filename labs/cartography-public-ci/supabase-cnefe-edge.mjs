// Edge-compatible composition, with explicit route mapping and default-off switch.
// Not deployed. All configuration must come from server-side environment secrets.
import {createPilotAuthorization} from './supabase-pilot-auth.mjs';
import {createSupabaseStreetGateway} from './supabase-street-rpc.mjs';
const response=(status,error)=>Response.json({error},{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
export function createCnefeEdge({enabled=false,origin,publishableKey,serverKey,pilotIds,send=fetch,now=Date.now,quota=false,requireCurrentSession=false,allowAllAuthenticated=false}={}){
 if(enabled!==true)return async()=>response(503,'search_disabled');
 if(allowAllAuthenticated===true&&(quota!==true||requireCurrentSession!==true))throw Error('authenticated_mode_requires_quota_and_session');
 if(publishableKey===serverKey)throw Error('credential_separation_required');
 const authorize=createPilotAuthorization({origin,publishableKey,pilotIds,send,now,returnActor:quota,allowAllAuthenticated,sessionKey:requireCurrentSession?serverKey:undefined});
 const gateway=createSupabaseStreetGateway({origin,serverKey,authorize,send,quota});
 return async req=>{
  const url=new URL(req.url);
  if(!['/apois-cnefe-hml','/functions/v1/apois-cnefe-hml'].includes(url.pathname))return response(404,'not_found');
  if(!['GET','OPTIONS'].includes(req.method))return response(405,'method_not_allowed');
  if(req.body||url.href.length>1500||url.hash||req.headers.has('content-encoding'))return response(400,'invalid_request');
  const mapped=new URL('https://edge.invalid/maps/v2/street-search');mapped.search=url.search;
  const headers=new Headers(req.headers);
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
