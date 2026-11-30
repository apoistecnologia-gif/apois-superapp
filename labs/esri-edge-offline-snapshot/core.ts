// Stateless Supabase Edge boundary. All proof/grants/quota must be durable;
// no original bearer stored, no commercial credentials sent to the SDK.
export const SLUG="apois-esri-hml";
export const ROOT="/"+SLUG+"/Route/NAServer/Route_World";
export const SDK_SLUG="apois-esri-sdk-hml";
export const SDK_ROOT="/"+SDK_SLUG+"/Route/NAServer/Route_World";
export type GatewayBoundary="combined-test"|"control"|"sdk";
export const ISSUE="/"+SLUG+"/grant";
export const TARGET="/"+SLUG+"/target";
export type TargetRequest={ride:string;phase:"PICKUP"|"TRIP"};
export interface TargetReader {target(auth:string,q:TargetRequest):Promise<Proof|null>}
export const MAP_ISSUE="/"+SLUG+"/map-session";
export const MAP_CURRENT="/"+SLUG+"/map-current";
export interface MapIssuer {
 issue(auth:string,q:RouteRequest,instance:string):Promise<{session_token:string;max_age_ms:number}|null>;
 current?(auth:string,q:RouteRequest,instance:string):Promise<boolean>;
}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const JWT=/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const GRANT=/^[A-Za-z0-9_-]{43}$/;
type Point=[number,number];
export type RouteRequest={ride:string;request_id:string;phase:"PICKUP"|"TRIP";kind:"INITIAL"|"REROUTE";origin:Point;destination:Point};
export type Proof={actor:string;session:string;driver:string;ride:string;phase:string;evidence:string;version:number;target:Point;source:"USER_PIN_APPROVED"|"ESRI_STORED_AUTHORIZED";verifiedMs:number};
export type DurableGrant={q:RouteRequest;proof:Proof;expiresMs:number};
export interface Authority {
  verify(auth:string,q:RouteRequest):Promise<Proof|null>;
  issue(hash:string,q:RouteRequest,p:Proof,expiresMs:number):Promise<boolean>;
  // Transactionally increments read count or consumes solve grant once;
  // must revalidate session/assignment/provenance in same DB transaction.
  take(hash:string,kind:"metadata"|"solve",form:URLSearchParams):Promise<DurableGrant|null>;
  reserve(g:DurableGrant):Promise<boolean>;
  current(g:DurableGrant):Promise<boolean>;
}
export interface Provider {
  metadata(kind:"root"|"modes"):Promise<unknown>;
  solve(q:RouteRequest):Promise<unknown>;
}
const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store, private, max-age=0","Pragma":"no-cache","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
export const unavailable=(status=503)=>new Response(JSON.stringify({error:{code:status,message:"Route unavailable",details:[]}}),{status,headers});
const reply=(value:unknown)=>new Response(JSON.stringify(value),{status:200,headers});
export function point(v:unknown):v is Point {
 return Array.isArray(v)&&v.length===2&&v.every(x=>typeof x==="number"&&Number.isFinite(x))&&v[0]>=-40.8&&v[0]<=-40.2&&v[1]>=-9.65&&v[1]<=-9.1;
}
export function distance(a:Point,b:Point){
 const [x,y,u,v]=[...a,...b].map(n=>n*Math.PI/180);
 const h=Math.sin((v-y)/2)**2+Math.cos(y)*Math.cos(v)*Math.sin((u-x)/2)**2;
 return 12742000*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
export function decodeRoute(raw:string):RouteRequest|null{
 try{
 const q=JSON.parse(raw);
 if(!q||Object.getPrototypeOf(q)!==Object.prototype||Object.keys(q).sort().join(",")!=="destination,kind,origin,phase,request_id,ride")return null;
 // Canonical exact-key JSON required: reject duplicate top-level keys,
 // including escaped spellings, by requiring canonical member tokens.
 const keys=[...raw.matchAll(/"((?:[^"\\]|\\.)*)"\s*:/g)].map(x=>JSON.parse('"'+x[1]+'"'));
 if(keys.length!==6||new Set(keys).size!==6)return null;
 if(!UUID.test(q.ride)||typeof q.ride!=="string"||!UUID.test(q.request_id)||typeof q.request_id!=="string"||!["PICKUP","TRIP"].includes(q.phase)||!["INITIAL","REROUTE"].includes(q.kind)||!point(q.origin)||!point(q.destination)||distance(q.origin,q.destination)<5)return null;
 return q as RouteRequest;
 }catch{return null}
}
async function readBounded(req:Request,limit:number):Promise<string|null>{
 const declared=req.headers.get("content-length");
 if(declared!==null&&(!/^\d{1,6}$/.test(declared)||Number(declared)>limit||Number(declared)<=0))return null;
 if(!req.body)return null;
 const r=req.body.getReader();const chunks:Uint8Array[]=[];let total=0;
 try{
  while(true){const {value,done}=await r.read();if(done)break;total+=value.byteLength;if(total>limit){await r.cancel();return null}chunks.push(value)}
  if(total===0||(declared!==null&&total!==Number(declared)))return null;
  const b=new Uint8Array(total);let off=0;for(const c of chunks){b.set(c,off);off+=c.length}
  return new TextDecoder("utf-8",{fatal:true}).decode(b);
 }catch{return null}finally{r.releaseLock()}
}
function form(raw:string):URLSearchParams|null{
 if(raw.length>65536||/%(?![0-9a-fA-F]{2})/.test(raw))return null;
 try{const p=new URLSearchParams(raw);const keys=[...p.keys()];return keys.length<=64&&new Set(keys).size===keys.length?p:null}catch{return null}
}
async function hash(s:string){return [...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,"0")).join("")}
function mint(){return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
function validProof(p:Proof,q:RouteRequest,now:number){
 return p&&[p.actor,p.session,p.driver,p.ride,p.evidence].every(x=>typeof x==="string"&&UUID.test(x))&&p.ride===q.ride&&p.phase===q.phase&&Number.isSafeInteger(p.version)&&p.version>0&&Number.isSafeInteger(p.verifiedMs)&&p.verifiedMs>=0&&now-p.verifiedMs>=0&&now-p.verifiedMs<=7000&&point(p.target)&&p.target.every((n,i)=>n===q.destination[i])&&["USER_PIN_APPROVED","ESRI_STORED_AUTHORIZED"].includes(p.source);
}
function routeShape(value:unknown,q:RouteRequest){
 try{
 const d=value as any;if(!d||d.error||d.routes.spatialReference.wkid!==4326||d.stops.spatialReference.wkid!==4326)return null;
 const [r]=d.routes.features;if(d.routes.features.length!==1||d.stops.features.length!==2)return null;
 for(let i=0;i<2;i++){const s=d.stops.features[i],p=[s.geometry.x,s.geometry.y];if(s.attributes.Sequence!==i+1||s.attributes.Status!==0||!point(p)||distance(p,i===0?q.origin:q.destination)>150)return null}
 const paths=r.geometry.paths;if(!Array.isArray(paths)||!paths.length||paths.length>100)return null;
 let vertices=0;for(const path of paths){if(!Array.isArray(path)||path.length<2)return null;vertices+=path.length;if(vertices>30000||path.some((p:any)=>!Array.isArray(p)||!point(p.slice(0,2))))return null}
 if(distance(paths[0][0].slice(0,2),q.origin)>150||distance(paths.at(-1).at(-1).slice(0,2),q.destination)>150)return null;
 const dp=d.directionPoints,dl=d.directionLines;
 if(dp.geometryType!=="esriGeometryPoint"||dl.geometryType!=="esriGeometryPolyline"||dp.spatialReference.wkid!==4326||dl.spatialReference.wkid!==4326||!Number.isInteger(r.attributes.ObjectID))return null;
 const pfs=dp.features,lfs=dl.features;if(!Array.isArray(pfs)||pfs.length<2||pfs.length>1000||!Array.isArray(lfs)||lfs.length<1||lfs.length>2000)return null;
 const ids=new Set<number>();const coords:Point[]=[];
 for(let i=0;i<pfs.length;i++){const a=pfs[i].attributes,g=pfs[i].geometry,p=[g.x,g.y];if(!point(p)||a.RouteID!==r.attributes.ObjectID||!Number.isInteger(a.ObjectID)||ids.has(a.ObjectID)||a.Sequence!==i+1||!Number.isInteger(a.DirectionPointType)||typeof a.DisplayText!=="string"||a.DisplayText.length>4096)return null;ids.add(a.ObjectID);coords.push(p)}
 if(distance(coords[0],q.origin)>150||distance(coords.at(-1)!,q.destination)>150||pfs[0].attributes.DirectionPointType!==51||pfs.at(-1).attributes.DirectionPointType!==50)return null;
 vertices=0;for(const f of lfs){const a=f.attributes;if(a.RouteID!==r.attributes.ObjectID||!ids.has(a.DirectionPointID)||![a.Meters,a.Minutes].every(n=>typeof n==="number"&&Number.isFinite(n)&&n>=0))return null;for(const path of f.geometry.paths){vertices+=path.length;if(path.length<2||vertices>30000||path.some((p:any)=>!Array.isArray(p)||!point(p.slice(0,2))))return null}}
 if(vertices<2)return null;
 // Do not expose messages, errors, tokens or unrelated result fields.
 return {routes:d.routes,stops:d.stops,directionPoints:dp,directionLines:dl};
 }catch{return null}
}
export function makeHandler(authority:Authority|null,provider:Provider|null,clock=Date.now,map:MapIssuer|null=null,target:TargetReader|null=null,boundary:GatewayBoundary="combined-test"){
 return async(req:Request):Promise<Response>=>{
  try{
   const url=new URL(req.url);
   // The platform prefixes the function slug; accept only its exact paths.
   const incoming=url.pathname.startsWith("/functions/v1/")?url.pathname.slice("/functions/v1".length):url.pathname;
   const controlPaths=[ISSUE,MAP_ISSUE,MAP_CURRENT,TARGET];
   const routePaths=[ROOT,ROOT+"/retrieveTravelModes",ROOT+"/solve"];
   const sdkPaths=[SDK_ROOT,SDK_ROOT+"/retrieveTravelModes",SDK_ROOT+"/solve"];
   // Only the SDK-only slug can use custom opaque-grant authentication.
   // It has no grant issuance, target, session issuance or map reuse surface.
   let path=incoming;
   if(boundary==="sdk"){
    const index=sdkPaths.indexOf(incoming);if(index<0)return unavailable(404);
    path=routePaths[index];
   }else if(boundary==="control"){
    if(!controlPaths.includes(path))return unavailable(404);
   }else if(!controlPaths.includes(path)&&!routePaths.includes(path))return unavailable(404);
   if(path===TARGET?!target:path===MAP_ISSUE?!map:path===MAP_CURRENT?!map?.current:!authority||!provider)return unavailable(503); // initial deployment: closed
   if(["cookie","x-esri-authorization","proxy-authorization","x-api-key","api-key","x-http-method-override","transfer-encoding","content-encoding"].some(k=>req.headers.has(k)))return unavailable(403);
   const auth=req.headers.get("authorization"),grant=req.headers.get("x-apois-route-grant");
   if(path===TARGET){
    if(req.method!=="POST"||url.search||grant||req.headers.has("x-apois-app-instance")||!auth||auth.length>8192||!JWT.test(auth)||req.headers.get("content-type")?.split(";")[0]!=="application/json")return unavailable(400);
    const raw=await readBounded(req,256);if(raw===null)return unavailable(400);
    // Fixed canonical two-key input; no caller-supplied coordinates.
    const m=/^\s*\{\s*"ride"\s*:\s*"([0-9a-f-]{36})"\s*,\s*"phase"\s*:\s*"(PICKUP|TRIP)"\s*\}\s*$/.exec(raw);
    if(!m||!UUID.test(m[1]))return unavailable(400);
    const q:TargetRequest={ride:m[1],phase:m[2] as TargetRequest["phase"]};
    const p=await target!.target(auth,q),now=clock();
    if(!p||p.ride!==q.ride||p.phase!==q.phase||![p.actor,p.session,p.driver,p.evidence].every(x=>typeof x==="string"&&UUID.test(x))||
      !Number.isSafeInteger(p.version)||p.version<=0||!Number.isSafeInteger(p.verifiedMs)||now<p.verifiedMs||now-p.verifiedMs>7000||!point(p.target)||
      !["USER_PIN_APPROVED","ESRI_STORED_AUTHORIZED"].includes(p.source))return unavailable(403);
    return reply({ride:q.ride,phase:q.phase,driver:p.driver,longitude:p.target[0],latitude:p.target[1],source:p.source});
   }
   if(path===MAP_ISSUE||path===MAP_CURRENT){
    const instance=req.headers.get("x-apois-app-instance");
    if(req.method!=="POST"||url.search||grant||!auth||auth.length>8192||!JWT.test(auth)||!instance||!UUID.test(instance)||req.headers.get("content-type")?.split(";")[0]!=="application/json")return unavailable(400);
    const raw=await readBounded(req,4096);const q=raw===null?null:decodeRoute(raw);if(!q||q.kind!=="INITIAL")return unavailable(400);
    // Revalidation of a process-local session is a read-only operation:
    // no reserve, provider call, token echo, refund or replacement issuance.
    if(path===MAP_CURRENT)return await map!.current!(auth,q,instance)?reply({current:true}):unavailable(403);
    const result=await map!.issue(auth,q,instance);
    return result?reply(result):unavailable(403);
   }
   if(!authority||!provider)return unavailable(503);
   if(req.headers.has("x-apois-app-instance"))return unavailable(400);
   if(path===ISSUE){
    if(req.method!=="POST"||url.search||grant||!auth||auth.length>8192||!JWT.test(auth)||req.headers.get("content-type")?.split(";")[0]!=="application/json")return unavailable(400);
    const raw=await readBounded(req,4096);const q=raw===null?null:decodeRoute(raw);if(!q)return unavailable(400);
    const p=await authority.verify(auth,q);const now=clock();if(!p||!validProof(p,q,now))return unavailable(403);
    const token=mint(),expires=Math.min(now+10000,p.verifiedMs+15000);
    if(!await authority.issue(await hash(token),q,p,expires))return unavailable(403);
    return reply({grant:token,max_age_ms:Math.max(0,expires-clock())});
   }
   if(auth!==null||!grant||!GRANT.test(grant))return unavailable(403);
   const solve=path===ROOT+"/solve";
   if(solve&&req.method!=="POST"||!solve&&!["POST","GET"].includes(req.method))return unavailable(405);
   let raw:string|null;
   if(req.method==="GET"){if(req.body)return unavailable(400);raw=url.search.slice(1)}
   else{if(url.search||req.headers.get("content-type")?.split(";")[0]!=="application/x-www-form-urlencoded")return unavailable(400);raw=await readBounded(req,65536)}
   const params=raw===null?null:form(raw);if(!params)return unavailable(400);
   if(!solve&&(params.size!==1||params.get("f")!=="json"))return unavailable(400);
   // The authority must verify the exact approved SDK wire profile before consuming.
   const g=await authority.take(await hash(grant),solve?"solve":"metadata",params);
   if(!g||g.expiresMs<=clock()||!await authority.current(g))return unavailable(403);
   if(!solve){const out=await provider.metadata(path===ROOT?"root":"modes");if(g.expiresMs<=clock()||!await authority.current(g))return unavailable(403);return reply(out)}
   if(!await authority.reserve(g))return unavailable(409);
   if(!await authority.current(g))return unavailable(403);
   const result=routeShape(await provider.solve(g.q),g.q);
   if(!result||!await authority.current(g))return unavailable(502);
   return reply(result);
  }catch{return unavailable(503)}
 }
}
