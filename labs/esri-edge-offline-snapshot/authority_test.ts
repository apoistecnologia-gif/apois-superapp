import {durableAuthority,type Transaction,type DurableStore} from "./authority.ts";
import type {Proof,RouteRequest} from "./core.ts";
const q:RouteRequest={ride:"11111111-1111-1111-1111-111111111111",request_id:"22222222-2222-2222-2222-222222222222",origin:[-40.5,-9.4],destination:[-40.499,-9.4],phase:"PICKUP",kind:"INITIAL"};
const p:Proof={actor:"33333333-3333-3333-3333-333333333333",session:"44444444-4444-4444-4444-444444444444",driver:"55555555-5555-5555-5555-555555555555",ride:q.ride,phase:q.phase,evidence:"66666666-6666-6666-6666-666666666666",version:1,target:q.destination,source:"USER_PIN_APPROVED",verifiedMs:1000};
const key="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const hash="a".repeat(64);
function fixture(){
 let live=true,now=1000,stored:{sealed:string;expiresMs:number}|null=null,calls=0,reads=0,commitFails=false;
 const t:Transaction={verifyLive:()=>Promise.resolve(live),put:(_h,_scope,sealed,expiresMs)=>{stored={sealed,expiresMs};return Promise.resolve(true)},peek:()=>Promise.resolve(stored),take:(_h,sealed,solve)=>{if(stored?.sealed!==sealed)return Promise.resolve(false);if(solve)stored=null;else if(++reads>4)return Promise.resolve(false);return Promise.resolve(true)},reserve:()=>{calls++;return Promise.resolve(true)}};
 const store:DurableStore={async transaction(work){const result=await work(t);if(commitFails)throw Error("commit");return result}};
 return {store,clock:()=>now,advance:(n:number)=>{now=n},revoke:()=>{live=false},failCommit:()=>{commitFails=true},calls:()=>calls};
}
Deno.test("two authority instances share durable grant; invalid solve cannot consume; replay denied",async()=>{
 const f=fixture(),id={verify:async()=>p},wire={matches:(v:URLSearchParams)=>v.get("f")==="json"};
 const a=await durableAuthority(f.store,id,wire,key,f.clock),b=await durableAuthority(f.store,id,wire,key,f.clock);
 if(!await a.issue(hash,q,p,11000)||await b.take(hash,"solve",new URLSearchParams("f=bad")))throw Error("issue");
 const g=await b.take(hash,"solve",new URLSearchParams("f=json"));if(!g||await a.take(hash,"solve",new URLSearchParams("f=json")))throw Error("consume");
 if(!await b.reserve(g)||f.calls()!==1)throw Error("quota");f.revoke();if(await a.current(g)||await a.reserve(g)||f.calls()!==1)throw Error("revocation");
});
Deno.test("expired grants and ambiguous commits deny",async()=>{
 const f=fixture(),a=await durableAuthority(f.store,{verify:async()=>p},{matches:()=>true},key,f.clock);
 if(!await a.issue(hash,q,p,11000))throw Error("issue");
 f.advance(11000);if(await a.take(hash,"solve",new URLSearchParams()))throw Error("expired");
 f.advance(1000);f.failCommit();if(await a.issue(hash,q,p,11000))throw Error("commit");
});
