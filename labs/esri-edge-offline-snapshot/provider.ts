// Actual Esri protocol adapter; no credentials or requests at import time.
import type {Provider,RouteRequest} from "./core.ts";
const ROOT="https://route-api.arcgis.com/arcgis/rest/services/World/Route/NAServer/Route_World";
const OAUTH="https://www.arcgis.com/sharing/rest/oauth2/token";
type Dict=Record<string,unknown>;
const object=(v:unknown):v is Dict=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const tokenPattern=/^[A-Za-z0-9._~+/-]+=*$/;
async function readJson(r:Response,limit:number):Promise<Dict>{
 if(!r.ok||r.redirected||!r.headers.get("content-type")?.toLowerCase().startsWith("application/json")||!r.body)throw Error("provider_response");
 const reader=r.body.getReader();const decoder=new TextDecoder("utf-8",{fatal:true});let bytes=0,raw="";
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>limit){await reader.cancel();throw Error("provider_size")}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode();const parsed:unknown=JSON.parse(raw);if(!object(parsed)||"error" in parsed)throw Error("provider_shape");return parsed}finally{reader.releaseLock()}
}
async function post(url:string,form:URLSearchParams,limit:number,send:typeof fetch){
 if(![OAUTH,ROOT,ROOT+"/retrieveTravelModes",ROOT+"/solve"].includes(url))throw Error("endpoint");
 const r=await send(url,{method:"POST",body:form,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000),headers:{"Accept":"application/json","Content-Type":"application/x-www-form-urlencoded"}});
 if(r.url&&r.url!==url)throw Error("redirect");
 return readJson(r,limit);
}
export function approvedMode(raw:unknown):Dict|null{
 if(!object(raw)||!Array.isArray(raw.supportedTravelModes)||raw.supportedTravelModes.length>100)return null;
 const modes=raw.supportedTravelModes.filter(m=>object(m)&&m.name==="Driving Time");
 if(modes.length!==1)return null;
 const m=modes[0];if(typeof m.id!=="string"||!m.id||m.type!=="AUTOMOBILE"||m.impedanceAttributeName!=="TravelTime"||JSON.stringify(m).length>32768)return null;
 return m;
}
function canonical(v:unknown):unknown{
 if(Array.isArray(v))return v.map(canonical);
 if(object(v))return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
 return v;
}
export async function modeDigest(mode:Dict){return [...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(canonical(mode)))))].map(x=>x.toString(16).padStart(2,"0")).join("")}
function safeMetadata(v:unknown):boolean{
 if(Array.isArray(v))return v.every(safeMetadata);
 if(object(v))return Object.entries(v).every(([k,x])=>!["token","access_token","client_secret","apikey","api_key","authorization","url"].includes(k.toLowerCase())&&safeMetadata(x));
 return typeof v!=="string"||!/^https?:\/\//i.test(v);
}
export function providerForm(q:RouteRequest,token:string,mode:Dict){
 return new URLSearchParams({f:"json",token,stops:JSON.stringify({spatialReference:{wkid:4326},features:[q.origin,q.destination].map((p,i)=>({geometry:{x:p[0],y:p[1]},attributes:{Name:i?"Destination":"Origin"}}))}),travelMode:JSON.stringify(mode),findBestSequence:"false",preserveFirstStop:"true",preserveLastStop:"true",returnDirections:"true",returnRoutes:"true",returnStops:"true",outSR:"4326",directionsLanguage:"pt-BR",directionsLengthUnits:"esriNAUKilometers",outputLines:"esriNAOutputLineTrueShapeWithMeasure",directionsOutputType:"esriDOTFeatureSets",outputGeometryPrecision:"0",outputGeometryPrecisionUnits:"esriMeters",ignoreInvalidLocations:"false"});
}
export class EsriProvider implements Provider {
 #cached:{token:string;expires:number}|null=null;
 #pending:Promise<string>|null=null;
 #metadata:{root:Dict;modes:Dict;mode:Dict;expires:number}|null=null;
 constructor(private id:string,private secret:string,private expectedModeSha256:string,private send:typeof fetch=fetch,private clock=Date.now){
  if(!/^[0-9a-f]{64}$/.test(expectedModeSha256))throw Error("reviewed_mode_required");
  if(![id,secret].every(v=>typeof v==="string"&&v.length>0&&v.length<=4096&&/^[!-~]+$/.test(v)))throw Error("oauth_configuration");
 }
 private async token(){
  const now=this.clock();if(this.#cached&&this.#cached.expires>now)return this.#cached.token;
  if(this.#pending)return this.#pending;
  const started=now;this.#pending=(async()=>{
   const d=await post(OAUTH,new URLSearchParams({f:"json",grant_type:"client_credentials",client_id:this.id,client_secret:this.secret}),65536,this.send);
   const t=d.access_token,ttl=d.expires_in;
   if(typeof t!=="string"||t.length<16||t.length>8192||!tokenPattern.test(t)||typeof ttl!=="number"||!Number.isInteger(ttl)||ttl<=60||ttl>86400||this.clock()>=started+(ttl-60)*1000)throw Error("oauth_response");
   this.#cached={token:t,expires:started+(ttl-60)*1000};return t;
  })();
  try{return await this.#pending}finally{this.#pending=null}
 }
 private async data(){
  if(this.#metadata&&this.#metadata.expires>this.clock())return this.#metadata;
  const token=await this.token();
  const body=()=>new URLSearchParams({f:"json",token});
  const root=await post(ROOT,body(),262144,this.send);
  const modes=await post(ROOT+"/retrieveTravelModes",body(),262144,this.send);
  const mode=approvedMode(modes);
  if(!mode||await modeDigest(mode)!==this.expectedModeSha256||!safeMetadata(root)||!safeMetadata(modes))throw Error("metadata_unapproved");
  this.#metadata={root,modes,mode,expires:this.clock()+60000};return this.#metadata;
 }
 async metadata(kind:"root"|"modes"){const d=await this.data();return d[kind]}
 async solve(q:RouteRequest){
  const d=await this.data(),token=await this.token();
  return post(ROOT+"/solve",providerForm(q,token,d.mode),2*1024*1024,this.send);
 }
}
