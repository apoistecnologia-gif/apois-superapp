// HML only: the original Supabase remains the sole ride/price authority.
export const RECEIPT_URL='https://cartografia-hml.apoisbrasil.com.br/navigation/v1/receipt';
export const EDGE_URL='https://tbbzkrfupmqdywnzgnms.supabase.co/functions/v1/request-ride-navigation-hml';
const AUTH='https://tbbzkrfupmqdywnzgnms.supabase.co/auth/v1';
type Point={lat:number;lng:number};
type Session={access_token:string;user:{id:string}};
type Payload={request_key:string;category:string;payment_method?:string|null;origin:Point;destination:Point;intermediates?:unknown[];[key:string]:unknown};
export type PilotQuote={requestKey:string;cents:number;distanceKm:number;durationMin:number};
export type PilotPrepared={quote:PilotQuote;receipt:string;polyline:string;signature:string;sessionId:string;account:string;expiresAt:number};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const positive=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>0;
// Match the server-side temporary HML test zones; not municipal limits or commercial coverage.
const area=(v:Point)=>v&&Number.isFinite(v.lat)&&Number.isFinite(v.lng)?(v.lat>=-9.65&&v.lat<=-9.10&&v.lng>=-40.8&&v.lng<=-40.2?'petrolina_juazeiro':v.lat>=-7.50&&v.lat<=-7.40&&v.lng>=-41.53&&v.lng<=-41.43?'itainopolis_urban_qa':null):null;
const point=(v:Point)=>area(v)!==null;
export function pilotScope(enabled:boolean,category:string|null|undefined,method:string|null|undefined,stops:number,origin:Point|null|undefined,destination:Point|null|undefined):boolean{
 return enabled&&category==='carros'&&method==='cash'&&stops===0&&!!origin&&!!destination&&point(origin)&&area(origin)===area(destination);
}
export const eligible=(enabled:boolean,p:Payload)=>Array.isArray(p.intermediates)&&pilotScope(enabled,p.category,p.payment_method,p.intermediates.length,p.origin,p.destination);
function sessionClaims(s:Session|null):{sessionId:string;expiresAt:number}|null{
 if(!s||!uuid(s.user.id)||typeof s.access_token!=='string'||s.access_token.length>4096)return null;
 try{const p=s.access_token.split('.');if(p.length!==3||p.some(x=>!/^[A-Za-z0-9_-]+$/.test(x)))return null;
 const c=JSON.parse(atob(p[1]!.replaceAll('-','+').replaceAll('_','/').padEnd(Math.ceil(p[1]!.length/4)*4,'=')));
 if(c.iss!==AUTH||c.sub!==s.user.id||c.role!=='authenticated'||c.is_anonymous===true||!uuid(c.session_id)||!Number.isSafeInteger(c.exp))return null;
 return {sessionId:c.session_id,expiresAt:c.exp};
 }catch{return null}
}
function validSession(s:Session|null):s is Session{
 const c=sessionClaims(s);return c!==null&&c.expiresAt>Date.now()/1000;
}
function signature(p:Payload){return JSON.stringify(p)}
export class PilotError extends Error{readonly code:string;constructor(code:string){super(code);this.code=code}}
const stop=(code:string):never=>{throw new PilotError(code)};
export function createPilotRideClient({session,key,send=fetch}:{session:()=>Promise<Session|null>;key:string;send?:typeof fetch}){
 if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw new PilotError('pilot_configuration');
 const auth=async()=>{const s=await session();if(!validSession(s))return stop('pilot_session');return s};
 // Access-token renewal does not change the signed receipt's authenticated session.
 const check=async(s:Session)=>{const x=await auth();if(x.user.id!==s.user.id||sessionClaims(x)?.sessionId!==sessionClaims(s)?.sessionId)stop('pilot_session_changed');return x};
 async function post(url:string,body:unknown,s:Session){
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),20000);
  try{
   const response=await send(url,{method:'POST',headers:{authorization:'Bearer '+s.access_token,'content-type':'application/json',...(url===EDGE_URL?{apikey:key}:{})},body:JSON.stringify(body),signal:controller.signal,redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
   if(response.redirected||(response.url&&response.url!==url)||!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')??''))return stop('pilot_unavailable');
   // Bound the response before allocating or parsing it on low-memory phones.
   const maxBytes=512*1024,declared=response.headers.get('content-length');
   if(!response.body||declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>maxBytes))return stop('pilot_unavailable');
   const reader=response.body.getReader(),chunks:Uint8Array[]=[];let total=0;
   try{
    for(;;){
     if(controller.signal.aborted)return stop('pilot_connection_uncertain');
     const {value,done}=await reader.read();if(done)break;
     total+=value.byteLength;if(total>maxBytes)return stop('pilot_unavailable');chunks.push(value);
    }
   }finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
   const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
   const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);if(text.length>230000)return stop('pilot_unavailable');
   const data:unknown=JSON.parse(text);if(!record(data))return stop('pilot_unavailable');
   await check(s);
   if(!response.ok||data['ok']!==true){const code=data['error_code'];return stop(typeof code==='string'&&/^[a-z0-9_]{1,80}$/.test(code)?code:'pilot_unavailable')}
   return data;
  }catch(e){if(e instanceof PilotError)throw e;return stop('pilot_connection_uncertain')}finally{clearTimeout(timer)}
 }
 function validate(p:Payload){if(!eligible(true,p)||!uuid(p.request_key)||!point(p.origin)||!point(p.destination))stop('pilot_invalid_points')}
 const body=(p:Payload,q:Pick<PilotPrepared,'receipt'|'polyline'>)=>({...p,origin:{lat:p.origin.lat,lng:p.origin.lng},destination:{lat:p.destination.lat,lng:p.destination.lng},navigation_receipt:q.receipt,navigation_polyline:q.polyline});
 return {
  async prepare(p:Payload,current:()=>boolean):Promise<PilotPrepared>{
   validate(p);const s=await auth();if(!current())return stop('pilot_review_changed');const started=Date.now();
   const a=await post(RECEIPT_URL,{action:'confirm_manual_pins',requestKey:p.request_key,origin:{lat:p.origin.lat,lng:p.origin.lng},destination:{lat:p.destination.lat,lng:p.destination.lng},category:'carros',paymentMethod:'cash',intermediates:[]},s);
   if(!current())return stop('pilot_review_changed');
   if(typeof a['navigation_receipt']!=='string'||a['navigation_receipt'].length>4200||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(a['navigation_receipt'])||typeof a['navigation_polyline']!=='string'||a['navigation_polyline'].length<2||a['navigation_polyline'].length>200000||!positive(a['distanceMeters'])||!positive(a['durationSeconds']))return stop('pilot_invalid_receipt');
   const q={receipt:a['navigation_receipt'],polyline:a['navigation_polyline']};
   const price=await post(EDGE_URL,{...body(p,q),action:'navigation_quote',expected_price_cents:0},await check(s));
   if(!current())return stop('pilot_review_changed');
   const cents=price['fare_amount_cents'],km=price['distance_km'],min=price['duration_min'];
   if(price['quote']!==true||price['request_key']!==p.request_key||!positive(cents)||!Number.isSafeInteger(cents)||!positive(km)||!positive(min)||price['estimated_price']!==cents/100||km!==Math.round(a['distanceMeters']/1000*100)/100||min!==Math.max(1,Math.ceil(a['durationSeconds']/60)))return stop('pilot_invalid_quote');
   return {quote:{requestKey:p.request_key,cents,distanceKm:km,durationMin:min},...q,signature:signature(p),sessionId:sessionClaims(s)!.sessionId,account:s.user.id,expiresAt:started+55000};
  },
  async submit(p:Payload,q:PilotPrepared,current:()=>boolean){
   validate(p);const s=await auth();if(s.user.id!==q.account||sessionClaims(s)?.sessionId!==q.sessionId||signature(p)!==q.signature||!current())return stop('pilot_review_changed');
   // A previous uncertain submission must be retried with the original key.
   // The server resolves a committed request before checking receipt expiry.
   const result=await post(EDGE_URL,{...body(p,q),action:'navigation_create',expected_price_cents:q.quote.cents},s);
   if(!uuid(result['rideId'])||result['estimated_price']!==q.quote.cents/100||
      result['fare_amount_cents']!==q.quote.cents||result['distance_km']!==q.quote.distanceKm||
      result['duration_min']!==q.quote.durationMin)return stop('pilot_connection_uncertain');
   return result;
  }
 }
}
