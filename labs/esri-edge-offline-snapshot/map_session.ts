// Separate, disabled-by-default basemap session candidate. Never reuse routing OAuth.
// The durable gate must commit its debit BEFORE an external session is opened.
import type {Identity} from "./authority.ts";
import type {Proof,RouteRequest} from "./core.ts";
const OAUTH="https://www.arcgis.com/sharing/rest/oauth2/token";
const START="https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/sessions/start?f=json&styleFamily=arcgis&durationSeconds=43200";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TOKEN=/^[A-Za-z0-9._~+/-]+=*$/;
const validToken=(v:unknown):v is string=>typeof v==="string"&&v.length>=16&&v.length<=8192&&TOKEN.test(v);
const hash=async(s:string)=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,"0")).join("");
type Session={session_token:string;max_age_ms:number};
export interface MapGate{
 reserve(q:RouteRequest,p:Proof,actorHash:string,instanceHash:string):Promise<boolean>;
 current(q:RouteRequest,p:Proof,actorHash:string,instanceHash:string):Promise<boolean>;
}
async function json(res:Response,url:string):Promise<Record<string,unknown>>{
 if(!res.ok||res.redirected||(res.url&&res.url!==url)||!res.headers.get("content-type")?.toLowerCase().startsWith("application/json")||!res.body)throw Error("map_response");
 const reader=res.body.getReader();let bytes=0;const decoder=new TextDecoder("utf-8",{fatal:true});let raw="";
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>32768){await reader.cancel();throw Error("map_size")}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{reader.releaseLock()}
 const v=JSON.parse(raw);if(!v||typeof v!=="object"||Array.isArray(v)||"error" in v)throw Error("map_shape");return v;
}
export class BasemapProvider{
 constructor(private id:string,private secret:string,private send:typeof fetch=fetch,private clock=Date.now){
  if(![id,secret].every(x=>typeof x==="string"&&x.length>0&&x.length<=4096&&/^[!-~]+$/.test(x)))throw Error("map_oauth_configuration");
 }
 async issue():Promise<Session>{
  const t=await json(await this.send(OAUTH,{method:"POST",body:new URLSearchParams({f:"json",grant_type:"client_credentials",client_id:this.id,client_secret:this.secret}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)}),OAUTH);
  if(!validToken(t.access_token)||typeof t.expires_in!=="number"||!Number.isInteger(t.expires_in)||t.expires_in<=60)throw Error("map_oauth");
  const token=t.access_token;
  const value=await json(await this.send(START,{method:"GET",headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)}),START);
  const now=this.clock(),start=value.startTime,end=value.endTime,session=value.sessionToken;
  if(value.styleFamily!=="arcgis"||!validToken(session)||session===token||typeof start!=="number"||typeof end!=="number"||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<now-60000||start>now+5000||end<=now+60000||end>start+43200000)throw Error("map_session_shape");
  return {session_token:session,max_age_ms:Math.min(end-now-60000,43200000)};
 }
}
export class MapSessionService{
 constructor(private identity:Identity,private gate:MapGate,private provider:Pick<BasemapProvider,"issue">,private clock=Date.now){}
 async current(auth:string,q:RouteRequest,instance:string):Promise<boolean>{
  try{
   if(!UUID.test(instance)||q.kind!=="INITIAL")return false;
   const p=await this.identity.verify(auth,q);
   const fresh=()=>!!p&&this.clock()>=p.verifiedMs&&this.clock()-p.verifiedMs<=15000;
   if(!p||!fresh())return false;
   const actorHash=await hash("apois-esri-map-actor-v1:"+p.actor),instanceHash=await hash("apois-esri-map-instance-v1:"+p.actor+":"+instance);
   return fresh()&&await this.gate.current(q,p,actorHash,instanceHash)&&fresh();
  }catch{return false}
 }
 async issue(auth:string,q:RouteRequest,instance:string):Promise<Session|null>{
  try{
   if(!UUID.test(instance))return null;
   const p=await this.identity.verify(auth,q);
   const fresh=()=>!!p&&this.clock()>=p.verifiedMs&&this.clock()-p.verifiedMs<=15000;
   if(!p||!fresh())return null;
   const actorHash=await hash("apois-esri-map-actor-v1:"+p.actor),instanceHash=await hash("apois-esri-map-instance-v1:"+p.actor+":"+instance);
   if(!await this.gate.reserve(q,p,actorHash,instanceHash)||!fresh()||!await this.gate.current(q,p,actorHash,instanceHash))return null;
   const out=await this.provider.issue();
   // Never refund a possibly billed request, retry, log a token, or return the OAuth token.
   if(!fresh()||!await this.gate.current(q,p,actorHash,instanceHash))return null;
   return out;
  }catch{return null}
 }
}
