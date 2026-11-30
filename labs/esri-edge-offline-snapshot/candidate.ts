// Composition only. Not the deployed entrypoint. Do not activate before
// actual SDK capture, verified metadata digest, quota/pilot and JWT boundary tests.
import {makeHandler,type GatewayBoundary} from "./core.ts";
import {durableAuthority} from "./authority.ts";
import {OriginalIdentity} from "./identity.ts";
import {PrivateSqlStore} from "./sql_store.ts";
import {createPrivateConnection} from "./postgres_transport.ts";
import {EsriProvider} from "./provider.ts";
import {BasemapProvider,MapSessionService} from "./map_session.ts";
import {reviewedWire} from "./wire_policy.ts";
export async function candidate(env:(key:string)=>string|undefined,boundary:Exclude<GatewayBoundary,"combined-test">="control"){
 const need=(key:string)=>{const v=env(key);if(!v)throw Error("missing_configuration");return v};
 // Explicit approval is separate from ordinary credential provisioning.
 if(env("ESRI_HML_GATEWAY_ENABLED")!=="true"||(boundary==="sdk"&&env("ESRI_HML_SDK_ENABLED")!=="true"))return makeHandler(null,null,Date.now,null,null,boundary);
 const host=env("ESRI_DB_HOST")??new URL(need("SUPABASE_DB_URL")).hostname;
 const store=new PrivateSqlStore(createPrivateConnection(host,need("ESRI_DB_PASSWORD"),env("ESRI_DB_CA")||undefined));
 const identity=new OriginalIdentity(need("SUPABASE_ANON_KEY"),store);
 const wire=reviewedWire(need("ESRI_REVIEWED_WIRE_PROFILE"));
 const authority=await durableAuthority(store,identity,wire,need("ESRI_GRANT_KEY"));
 const provider=new EsriProvider(need("ESRI_ROUTE_CLIENT_ID"),need("ESRI_ROUTE_CLIENT_SECRET"),need("ESRI_REVIEWED_MODE_SHA256"));
 let map=null;
 if(boundary==="control"&&env("ESRI_HML_MAP_ENABLED")==="true"){
  const id=need("ESRI_MAP_CLIENT_ID"),secret=need("ESRI_MAP_CLIENT_SECRET");
  if(id===need("ESRI_ROUTE_CLIENT_ID")||secret===need("ESRI_ROUTE_CLIENT_SECRET"))throw Error("map_credentials_must_be_separate");
  map=new MapSessionService(identity,store,new BasemapProvider(id,secret));
 }
 return makeHandler(authority,provider,Date.now,map,boundary==="control"?identity:null,boundary);
}
