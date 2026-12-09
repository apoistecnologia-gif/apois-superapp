// HML reverse address candidate. Do not snap the passenger to the OSM node.
import {MAPS_ORIGIN,isOriginalSession} from "./cartography-session";
export const ORIGIN=MAPS_ORIGIN;
const SHA="edd896e13cbafb17b11c589e8d72249e66e7ea6618db4cd54d1a655629decfcf";
type Point={lat:number;lng:number};
type Session={access_token:string;user:{id:string}};
type Candidate={nodeId:string;label:string;city:string|null;neighborhood:string|null;point:Point;distance:number;approximate:true;requiresConfirmation:true;eligibleForRide:false};
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v:unknown,k:string[]):v is Record<string,unknown>=>object(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const number=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const text=(v:unknown):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=300&&!/[\u0000-\u001f\u007f-\u009f]/.test(v);
const regional=(p:unknown):p is Point=>object(p)&&number(p["lat"])&&number(p["lng"])&&p["lat"]>=-18.6&&p["lat"]<=-1&&p["lng"]>=-46.8&&p["lng"]<=-34.5;
const regionalV3=(p:unknown):p is Point=>object(p)&&number(p["lat"])&&number(p["lng"])&&p["lat"]>=-18.6&&p["lat"]<=-1&&p["lng"]>=-49&&p["lng"]<=-34.5;
export function meters(a:Point,b:Point){const r=Math.PI/180,x=Math.sin((a.lat-b.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((a.lng-b.lng)*r/2)**2;return 12742017.6*Math.asin(Math.sqrt(Math.max(0,Math.min(1,x))));}
const fail=():never=>{throw Error("geocode_invalid_response")};
export function parseReverse(v:unknown,request:Point):Candidate{
 if(!regional(request)||!exact(v,["source","extract_sha256","candidate","status","address"])||v["source"]!=="OSM_PBF"||v["extract_sha256"]!==SHA||v["candidate"]!==true)return fail();
 if(["ambiguous","no_nearby_address"].includes(String(v["status"]))&&v["address"]===null)throw Error("geocode_empty_result");
 const a=v["address"];
 if(v["status"]!=="nearby_address"||!exact(a,["osm_node_id","label","city","neighborhood","lat","lng","distance_m","approximate","requires_confirmation","eligible_for_ride"]))return fail();
 const lat=a["lat"],lng=a["lng"],distance=a["distance_m"],nodeId=a["osm_node_id"],label=a["label"],city=a["city"],neighborhood=a["neighborhood"];
 if(!number(lat)||!number(lng)||!regional({lat,lng})||!number(distance)||distance<0||distance>40||meters(request,{lat,lng})>40.2||Math.abs(meters(request,{lat,lng})-distance)>0.25||typeof nodeId!=="string"||!/^[1-9][0-9]{0,23}$/.test(nodeId)||!text(label)||!(city===null||text(city))||!(neighborhood===null||text(neighborhood))||a["approximate"]!==true||a["requires_confirmation"]!==true||a["eligible_for_ride"]!==false)return fail();
 return {nodeId,label,city,neighborhood,point:{lat,lng},distance,approximate:true,requiresConfirmation:true,eligibleForRide:false};
}
// V3 returns a nearby reference, not the point or a confirmed street number.
const northeasternUF=new Set(["AL","BA","CE","MA","PB","PE","PI","RN","SE"]);
export function parseReverseV3(v:unknown,request:Point){
 if(!regionalV3(request)||!exact(v,["source","status","reference","approximate","requires_confirmation","eligible_for_ride"])||v["source"]!=="APOIS_OWN_REVERSE_V3"||v["approximate"]!==true||v["requires_confirmation"]!==true||v["eligible_for_ride"]!==false)return fail();
 if(v["reference"]===null){
  if(v["status"]==="ambiguous"||v["status"]==="no_nearby_address")throw Error("geocode_empty_result");
  if(v["status"]==="unavailable")throw Error("geocode_service_unavailable");
  return fail();
 }
 const r=v["reference"];
 if(!exact(r,["id","label","city","uf","distance_m","source","kind"])||!text(r["id"])||!text(r["label"])||!text(r["city"])||typeof r["uf"]!=="string"||!northeasternUF.has(r["uf"])||!number(r["distance_m"])||r["distance_m"]<0||r["distance_m"]>1500)return fail();
 const kind=r["kind"],source=r["source"];
 if(!(v["status"]==="nearby_address"&&kind==="numbered_address"&&source==="OSM_PBF_V2"&&/^node:[1-9][0-9]{0,23}$/.test(r["id"])&&r["distance_m"]<=40||v["status"]==="nearby_road_reference"&&kind==="road_geometry"&&source==="OSM_VALHALLA"&&/^way:[1-9][0-9]{0,23}$/.test(r["id"])&&r["distance_m"]<=50||v["status"]==="nearby_street_cluster"&&kind==="street_cluster"&&source==="IBGE_CNEFE_2022"&&r["distance_m"]<=40||v["status"]==="nearby_rural_locality"&&kind==="rural_locality"&&(source==="OSM_PBF_V2"&&/^(?:node|way|relation):[1-9][0-9]{0,23}$/.test(r["id"])||source==="IBGE_LOCALIDADES_2022"&&/^ibge:[0-9]{7,20}$/.test(r["id"]))&&r["distance_m"]<=1500))return fail();
 if(/^(?:rua|estrada|logradouro|via) sem (?:nome|denomina[cç][aã]o)(?:\b|$)|^(?:sem nome|unknown|unnamed)$/i.test(r["label"].trim()))return fail();
 return {nodeId:r["id"],label:r["label"],city:r["city"],neighborhood:null,point:null,distance:r["distance_m"],approximate:true as const,requiresConfirmation:true as const,eligibleForRide:false as const,referenceSource:source,referenceKind:kind,uf:r["uf"]};
}
// Android may use external location services: HML requires explicit opt-in and technical failure only.
export function allowNativeReverseFallback(enabled:unknown,error:unknown){return enabled==="true"&&error instanceof Error&&["geocode_service_unavailable","geocode_timeout","geocode_network_error"].includes(error.message);}
const valid=(s:Session|null):s is Session=>!!s&&isOriginalSession(s)&&typeof s.user?.id==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s.user.id)&&typeof s.access_token==="string"&&s.access_token.length<=4096&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s.access_token);
export function createReverseClient({origin,session,send=fetch,timeoutMs=8500,version=3}:{origin:string;session:()=>Promise<Session|null>;send?:typeof fetch;timeoutMs?:number;version?:1|3}){
 if(origin!==ORIGIN||![1,3].includes(version)||!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>10000)throw Error("geocode_configuration_missing");
 return async(point:Point,signal?:AbortSignal,owner?:string)=>{
  if(!(version===3?regionalV3(point):regional(point)))throw Error("geocode_invalid_coordinates");
  const request={lat:Number(point.lat.toFixed(8)),lng:Number(point.lng.toFixed(8))};
  const url=ORIGIN+(version===3?"/maps/v3/reverse":"/maps/v1/reverse")+"?lat="+request.lat.toFixed(8)+"&lng="+request.lng.toFixed(8);
  const controller=new AbortController(),cancel=()=>controller.abort();
  signal?.addEventListener("abort",cancel,{once:true});if(signal?.aborted)cancel();
  const timer=setTimeout(cancel,timeoutMs);
  let rejectAbort:(()=>void)|undefined;
  const ensure=()=>{if(controller.signal.aborted)throw Error(signal?.aborted?"geocode_cancelled":"geocode_timeout");};
  async function work(){
   ensure();const before=await session();ensure();
   if(!valid(before)||(owner!==undefined&&before.user.id!==owner))throw Error("geocode_authentication_required");
   const r=await send(url,{method:"GET",headers:{Authorization:"Bearer "+before.access_token,Accept:"application/json"},redirect:"error",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal});
   ensure();if(r.status===401||r.status===403)throw Error("geocode_authentication_required");
   if(r.status===429)throw Error("geocode_rate_limited");
   if(!r.ok)throw Error("geocode_service_unavailable");
   if(r.redirected||(r.url&&r.url!==url)||!/^application\/json(?:\s*;|$)/i.test(r.headers.get("content-type")??"")||!r.body)return fail();
   const limit=8192,n=r.headers.get("content-length");if(n!==null&&(!/^\d+$/.test(n)||Number(n)>limit))return fail();
   const reader=r.body.getReader(),chunks:Uint8Array[]=[];let size=0;
   try{for(;;){ensure();const {value,done}=await reader.read();ensure();if(done)break;size+=value.byteLength;if(size>limit)return fail();chunks.push(value);}}
   finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
   const bytes=new Uint8Array(size);let i=0;for(const c of chunks){bytes.set(c,i);i+=c.byteLength;}
   const raw=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
   const result=version===3?parseReverseV3(raw,request):parseReverse(raw,request);
   const after=await session();ensure();if(!valid(after)||after.user.id!==before.user.id||after.access_token!==before.access_token)throw Error("geocode_cancelled");
   return result;
  }
  try{const stopped=new Promise<never>((_,reject)=>{rejectAbort=()=>reject(Error(signal?.aborted?"geocode_cancelled":"geocode_timeout"));controller.signal.addEventListener("abort",rejectAbort,{once:true});if(controller.signal.aborted)rejectAbort();});return await Promise.race([work(),stopped]);}
  finally{clearTimeout(timer);signal?.removeEventListener("abort",cancel);if(rejectAbort)controller.signal.removeEventListener("abort",rejectAbort);}
 };
}
