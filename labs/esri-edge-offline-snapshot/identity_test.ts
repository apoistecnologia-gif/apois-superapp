import {OriginalIdentity} from "./identity.ts";
import {PrivateSqlStore,type SqlConnection} from "./sql_store.ts";
import type {Proof,RouteRequest} from "./core.ts";
const q:RouteRequest={ride:"11111111-1111-1111-1111-111111111111",request_id:"22222222-2222-2222-2222-222222222222",phase:"PICKUP",kind:"INITIAL",origin:[-40.5,-9.4],destination:[-40.499,-9.4]};
const actor="33333333-3333-3333-3333-333333333333",session="44444444-4444-4444-4444-444444444444";
const p:Proof={actor,session,driver:"55555555-5555-5555-5555-555555555555",ride:q.ride,phase:q.phase,evidence:"66666666-6666-6666-6666-666666666666",version:1,target:q.destination,source:"USER_PIN_APPROVED",verifiedMs:1000};
const jwt=(v:object)=>"Bearer e30."+btoa(JSON.stringify(v)).replace(/=+$/,"").replace(/\+/g,"-").replace(/\//g,"_")+".fake";
const claim={iss:"https://tbbzkrfupmqdywnzgnms.supabase.co/auth/v1",aud:"authenticated",role:"authenticated",sub:actor,session_id:session,exp:1000};
Deno.test("Auth must accept token and matching identity before private proof",async()=>{
 let reads=0,calls=0;
 const a=new OriginalIdentity("sb_publishable_fixture",{read:async()=>{reads++;return p}},async()=>{calls++;return Response.json({id:actor})},()=>1000);
 if(!await a.verify(jwt(claim),q)||reads!==1||calls!==1)throw Error("approved");
 if(await a.verify(jwt({...claim,role:"service_role"}),q)||reads!==1)throw Error("role");
 const b=new OriginalIdentity("sb_publishable_fixture",{read:async()=>{reads++;return p}},async()=>Response.json({id:actor},{status:401}),()=>1000);
 if(await b.verify(jwt(claim),q)||reads!==1)throw Error("unverified");
});
Deno.test("private proof uses fixed parameterized SQL and matches version",async()=>{
 const queries:string[]=[];
 const db:SqlConnection={transaction:async work=>work({query:async(s,args)=>{queries.push(s);if(args.length!==6)throw Error("args");return [{actor,session_id:session,ride:q.ride,phase:q.phase,driver:p.driver,evidence:p.evidence,version:1,source:p.source,verified_ms:1000}]}})};
 const s=new PrivateSqlStore(db);
 if(!await s.read(actor,session,q)||!await s.transaction(t=>t.verifyLive(q,p))||await s.transaction(t=>t.verifyLive(q,{...p,version:2})))throw Error("proof");
 if(queries.some(x=>!x.includes("$1::uuid")||x.includes(actor)))throw Error("not parameterized");
});
