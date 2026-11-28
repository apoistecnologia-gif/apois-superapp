// Shared regional route client; no Google provider, direct table access or fare calculation.
// Candidate endpoint: do not publish APK until the authenticated route endpoint is live.
export const ROUTE_ORIGIN="https://apois-mobile-hml-apoistecnologia-dev.apps.rm3.7wse.p1.openshiftapps.com";
const URL=ROUTE_ORIGIN+"/maps/v1/route";
type Point={lat:number;lng:number};
export type RegionalRouteRequest={origin:Point;destination:Point;intermediates?:Point[];stops?:Point[]};
export type RegionalRouteResult={distanceMeters:number;durationSeconds:number;encodedPolyline:string;provider:"valhalla";steps:{lat:number;lng:number;distanceMeters:number;instruction:string}[]};
type Session={access_token:string;user:{id:string}};
const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const point=(v:unknown):v is Point & Record<string,unknown>=>object(v)&&finite(v['lat'])&&finite(v['lng'])&&v['lat']>=-18.6&&v['lat']<=-1&&v['lng']>=-46.8&&v['lng']<=-34.5;
const positive=(v:unknown):v is number=>finite(v)&&v>0;
const fail=():never=>{throw Error("regional_route_invalid");};
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const meters=(a:Point,b:Point)=>{const r=Math.PI/180,x=Math.sin((a.lat-b.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((a.lng-b.lng)*r/2)**2;return 12742017.6*Math.asin(Math.sqrt(Math.min(1,Math.max(0,x))));};
export function normalizeRegionalRequest(v:RegionalRouteRequest):{origin:Point;destination:Point;stops:Point[]}{
 if(!object(v)||!point(v.origin)||!point(v.destination)||Object.keys(v).some(k=>!["origin","destination","intermediates","stops"].includes(k))||(Object.hasOwn(v,"intermediates")&&Object.hasOwn(v,"stops")))return fail();
 const stops=Object.hasOwn(v,"intermediates")?v.intermediates:Object.hasOwn(v,"stops")?v.stops:[];
 if(!Array.isArray(stops)||stops.length>3||!stops.every(point))return fail();
 const points=[v.origin,...stops,v.destination].map(({lat,lng})=>({lat,lng}));
 if(points.some((p,i)=>i>0&&meters(p,points[i-1]!)<1))return fail();
 return {origin:points[0]!,destination:points[points.length-1]!,stops:points.slice(1,-1)};
}
export function decodeRegionalRoute(value:string):Point[]{
 if(typeof value!=="string"||value.length<4||value.length>2000000)return fail();
 let i=0,lat=0,lng=0;const points:Point[]=[];
 function next(){let n=0,factor=1;for(let j=0;j<7;j++){if(i>=value.length)return fail();const b=value.charCodeAt(i++)-63;if(b<0||b>63)return fail();n+=(b%32)*factor;if(b<32)return n%2?-(n+1)/2:n/2;factor*=32;}return fail();}
 while(i<value.length){lat+=next();lng+=next();const p={lat:lat/1e5,lng:lng/1e5};if(!point(p)||points.length>=100000)return fail();points.push(p);}
 if(points.length<2)return fail();return points;
}
export function parseRegionalRoute(raw:unknown,request:RegionalRouteRequest):RegionalRouteResult{
 const req=normalizeRegionalRequest(request);
 if(!object(raw)||!exact(raw,["ok","provider","distanceMeters","distanceKm","durationSeconds","durationMinutes","encodedPolyline","steps"])||raw['ok']!==true||raw['provider']!=="valhalla"||!positive(raw['distanceMeters'])||!positive(raw['distanceKm'])||!positive(raw['durationSeconds'])||!positive(raw['durationMinutes'])||typeof raw['encodedPolyline']!=="string"||!Array.isArray(raw['steps'])||raw['steps'].length>10000)return fail();
 if(Math.abs(raw['distanceMeters']-raw['distanceKm']*1000)>0.01||Math.abs(raw['durationSeconds']-raw['durationMinutes']*60)>0.01)return fail();
 const points=decodeRegionalRoute(raw['encodedPolyline']);
 if(meters(points[0]!,req.origin)>155||meters(points[points.length-1]!,req.destination)>155)return fail();
 let cursor=0;
 for(const stop of req.stops){while(cursor<points.length&&meters(points[cursor]!,stop)>155)cursor++;if(cursor>=points.length)return fail();cursor++;}
 const steps=raw['steps'].map((step:unknown)=>{
  if(!object(step)||!exact(step,["lat","lng","distanceMeters","instruction"])||!point(step)||!finite(step['distanceMeters'])||step['distanceMeters']<0||typeof step['instruction']!=="string"||!step['instruction'].trim()||step['instruction'].length>1000)return fail();
  return {lat:step.lat,lng:step.lng,distanceMeters:step['distanceMeters'],instruction:step['instruction']};
 });
 return {distanceMeters:raw['distanceMeters'],durationSeconds:raw['durationSeconds'],encodedPolyline:raw['encodedPolyline'],provider:"valhalla",steps};
}
function validSession(s:Session|null):s is Session{return !!s&&uuid(s.user.id)&&typeof s.access_token==="string"&&s.access_token.length<=4096&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s.access_token);}
export function createRegionalRouteClient({origin,session,send=fetch,timeoutMs=11000}:{origin:string;session:()=>Promise<Session|null>;send?:typeof fetch;timeoutMs?:number}){
 if(origin!==ROUTE_ORIGIN||!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>15000)throw Error("regional_route_config");
 return async(request:RegionalRouteRequest,signal?:AbortSignal):Promise<RegionalRouteResult>=>{
  const body=normalizeRegionalRequest(request);
  const controller=new AbortController();
  const cancel=()=>controller.abort();signal?.addEventListener("abort",cancel,{once:true});if(signal?.aborted)cancel();
  const timer=setTimeout(cancel,timeoutMs);
  const ensure=()=>{if(controller.signal.aborted)throw new DOMException("Route request cancelled","AbortError");};
  let rejectAbort:(()=>void)|undefined;
  const work=async()=>{
   ensure();const before=await session();ensure();if(!validSession(before))throw Error("regional_route_session");
   const response=await send(URL,{method:"POST",body:JSON.stringify(body),headers:{Authorization:"Bearer "+before.access_token,"Content-Type":"application/json"},credentials:"omit",redirect:"error",cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal});
   ensure();if(!response.ok||response.redirected||(response.url&&response.url!==URL)||!/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type")??"")||!response.body)throw Error("regional_route_unavailable");
   const limit=8*1024*1024,declared=response.headers.get("content-length");if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit))throw Error("regional_route_unavailable");
   const reader=response.body.getReader(),chunks:Uint8Array[]=[];let total=0;
   try{for(;;){ensure();const {value,done}=await reader.read();ensure();if(done)break;total+=value.byteLength;if(total>limit)throw Error("regional_route_unavailable");chunks.push(value);}}
   catch(e){void reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
   const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
   const route=parseRegionalRoute(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)),body);
   const after=await session();ensure();if(!validSession(after)||after.user.id!==before.user.id||after.access_token!==before.access_token)throw Error("regional_route_session_changed");return route;
  };
  try{const aborted=new Promise<never>((_,reject)=>{rejectAbort=()=>reject(new DOMException("Route request cancelled","AbortError"));controller.signal.addEventListener("abort",rejectAbort,{once:true});if(controller.signal.aborted)rejectAbort();});return await Promise.race([work(),aborted]);}
  finally{clearTimeout(timer);signal?.removeEventListener("abort",cancel);if(rejectAbort)controller.signal.removeEventListener("abort",rejectAbort);}
 };
}
