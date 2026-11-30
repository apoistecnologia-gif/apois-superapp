import {decodeRoute,point,type Authority,type DurableGrant,type Proof,type RouteRequest} from "./core.ts";
import {grantCipher} from "./grant_cipher.ts";
// The DB adapter must use a dedicated credential and a single acknowledged
// transaction, with fresh authoritative session, assignment and evidence checks.
// No implementation based on client claims or on a cached proof is accepted.
export interface Transaction {
 verifyLive(q:RouteRequest,p:Proof):Promise<boolean>;
 put(hash:string,scope:string,sealed:string,expires:number):Promise<boolean>;
 peek(hash:string):Promise<{sealed:string;expiresMs:number}|null>;
 take(hash:string,sealed:string,solve:boolean):Promise<boolean>;
 reserve(rideHash:string,requestHash:string,phase:string,kind:string,verifiedMs:number):Promise<boolean>;
}
export interface DurableStore {
 transaction<T>(work:(t:Transaction)=>Promise<T>):Promise<T>;
}
export interface Identity {
 // Must cryptographically authenticate bearer with original Supabase AND
 // independently bind to live session, assigned driver and exact target.
 verify(auth:string,q:RouteRequest):Promise<Proof|null>;
}
export interface WirePolicy {
 // Match only reviewed SDK fields, mode, coordinates and response shape.
 // Never forward the client's supplied form to the provider.
 matches(form:URLSearchParams,q:RouteRequest):boolean;
}
const hex=async(s:string)=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,"0")).join("");
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function valid(g:DurableGrant,now:number,allowConsumed=false){
 const q=g?.q,p=g?.proof;
 return !!q&&!!p&&!!decodeRoute(JSON.stringify(q))&&
 [p.actor,p.session,p.driver,p.ride,p.evidence].every(x=>typeof x==="string"&&uuid.test(x))&&
 p.ride===q.ride&&p.phase===q.phase&&Number.isSafeInteger(p.version)&&p.version>0&&
 Number.isSafeInteger(p.verifiedMs)&&p.verifiedMs>=0&&now>=p.verifiedMs&&now-p.verifiedMs<=15000&&
 point(p.target)&&p.target.every((v,i)=>v===q.destination[i])&&
 ["USER_PIN_APPROVED","ESRI_STORED_AUTHORIZED"].includes(p.source)&&
 Number.isSafeInteger(g.expiresMs)&&g.expiresMs<=p.verifiedMs+15000&&
 (allowConsumed||g.expiresMs>now);
}
export async function durableAuthority(store:DurableStore,identity:Identity,wire:WirePolicy,secret:string,clock=Date.now):Promise<Authority>{
 const cipher=await grantCipher(secret);
 const closed=async<T>(fallback:T,work:()=>Promise<T>):Promise<T>=>{try{return await work()}catch{return fallback}};
 return {
  verify:(auth,q)=>closed<Proof|null>(null,()=>identity.verify(auth,q)),
  issue:(hash,q,p,expiresMs)=>closed(false,async()=>{
   const g={q,proof:p,expiresMs};const now=clock();
   if(!valid(g,now)||expiresMs>now+10000)return false;
   const scope=await hex("apois-esri-grant-scope-v1:"+q.ride+":"+q.phase);
   const sealed=await cipher.seal(hash,g);
   return store.transaction(async t=>valid(g,clock())&&await t.verifyLive(q,p)&&await t.put(hash,scope,sealed,expiresMs));
  }),
  take:(hash,kind,form)=>closed<DurableGrant|null>(null,()=>store.transaction(async t=>{
   const row=await t.peek(hash);if(!row||row.expiresMs<=clock())return null;
   const g=await cipher.open(hash,row.sealed);
   if(!g||g.expiresMs!==row.expiresMs||!valid(g,clock()))return null;
   const solve=kind==="solve";
   if(solve&&!wire.matches(form,g.q))return null;
   if(!await t.verifyLive(g.q,g.proof)||!valid(g,clock())||!await t.take(hash,row.sealed,solve))return null;
   return g;
  })),
  reserve:g=>closed(false,async()=>{
   if(!valid(g,clock()))return false;
   const a=await hex("apois-esri-quota-v1:"+g.q.ride),b=await hex("apois-esri-quota-v1:"+g.q.request_id);
   return store.transaction(async t=>valid(g,clock())&&await t.verifyLive(g.q,g.proof)&&await t.reserve(a,b,g.q.phase,g.q.kind,g.proof.verifiedMs));
  }),
  current:g=>closed(false,()=>store.transaction(async t=>valid(g,clock(),true)&&await t.verifyLive(g.q,g.proof)))
 }
}
