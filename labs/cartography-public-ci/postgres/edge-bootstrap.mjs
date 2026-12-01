// Default-off executable configuration. No logs, no secret serialization.
import {createCnefeEdge} from './supabase-cnefe-edge.mjs';
const unavailable=()=>Response.json({error:'search_disabled'},{status:503,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
export function createCnefeEdgeFromEnv(getEnv,{send=fetch,now=Date.now}={}){
 if(typeof getEnv!=='function'||getEnv('APOIS_CNEFE_EDGE_ENABLED')!=='true')return unavailable;
 try{
  const origin=getEnv('SUPABASE_URL');
  if(origin!==getEnv('APOIS_CNEFE_EXPECTED_ORIGIN'))return unavailable;
  const publishableKey=JSON.parse(getEnv('SUPABASE_PUBLISHABLE_KEYS')).default;
  const serverKey=JSON.parse(getEnv('SUPABASE_SECRET_KEYS')).default;
  const allowAllAuthenticated=getEnv('APOIS_CNEFE_ALL_AUTHENTICATED')==='true';
  const pilotIds=allowAllAuthenticated?undefined:JSON.parse(getEnv('APOIS_CNEFE_PILOT_IDS'));
  return createCnefeEdge({enabled:true,origin,publishableKey,serverKey,pilotIds,allowAllAuthenticated,send,now,quota:true,requireCurrentSession:true});
 }catch{return unavailable}
}
