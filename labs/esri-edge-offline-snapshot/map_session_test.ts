import {BasemapProvider,MapSessionService} from "./map_session.ts";
import type {Proof,RouteRequest} from "./core.ts";
const q:RouteRequest={ride:"11111111-1111-1111-1111-111111111111",request_id:"22222222-2222-2222-2222-222222222222",phase:"PICKUP",kind:"INITIAL",origin:[-40.5,-9.4],destination:[-40.499,-9.4]};
const p:Proof={actor:"33333333-3333-3333-3333-333333333333",session:"44444444-4444-4444-4444-444444444444",driver:"55555555-5555-5555-5555-555555555555",ride:q.ride,phase:q.phase,evidence:"66666666-6666-6666-6666-666666666666",version:1,target:q.destination,source:"USER_PIN_APPROVED",verifiedMs:1000};
const a=(x:unknown)=>{if(!x)throw Error("assertion")};
const inst="77777777-7777-7777-7777-777777777777";
Deno.test("no provider call without committed quota and current proof",async()=>{
 let calls=0,reserved=false,live=true;
 const svc=new MapSessionService({verify:async()=>p},{reserve:async()=>reserved,current:async()=>live},{issue:async()=>{calls++;return {session_token:"map-only-token-test",max_age_ms:1000}}},()=>1000);
 a(!await svc.issue("test",q,inst));a(calls===0);reserved=true;live=false;a(!await svc.issue("test",q,inst));a(calls===0);live=true;a(await svc.issue("test",q,inst));a(calls===1);a(!await svc.issue("test",q,"bad"));a(calls===1);
});
Deno.test("provider uses separate credential, exact session endpoint and never returns OAuth token",async()=>{
 let calls=0;const token="oauth-test-token-only",session="session-test-map-only";
 const send:typeof fetch=async(input,init)=>{calls++;const url=String(input);if(calls===1){a(url==="https://www.arcgis.com/sharing/rest/oauth2/token");a(init?.method==="POST");return Response.json({access_token:token,expires_in:3600})}
 a(url==="https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/sessions/start?f=json&styleFamily=arcgis&durationSeconds=43200");a(init?.method==="GET");a(new Headers(init?.headers).get("authorization")==="Bearer "+token);return Response.json({sessionToken:session,styleFamily:"arcgis",startTime:1000,endTime:43201000})};
 const v=await new BasemapProvider("test-map-id","test-map-secret",send,()=>1000).issue();a(v.session_token===session&&v.max_age_ms===43140000&&calls===2);
});
Deno.test("revocation after debit denies output without second provider call",async()=>{
 let live=true,calls=0;
 const svc=new MapSessionService({verify:async()=>p},{reserve:async()=>true,current:async()=>live},{issue:async()=>{calls++;live=false;return {session_token:"test-map-session-only",max_age_ms:1000}}},()=>1000);
 a(!await svc.issue("test",q,inst));a(calls===1);
});

Deno.test("cached session revalidation uses exact proof and existing scope without debit or provider",async()=>{
 let reserves=0,provider=0,checks=0,live=true,proof:Proof|null=p,now=1000;
 const svc=new MapSessionService({verify:async()=>proof},{reserve:async()=>{reserves++;return true},current:async(q1,p1,actor,instance)=>{checks++;a(q1===q&&p1===p&&actor.length===64&&instance.length===64);return live}},{issue:async()=>{provider++;return {session_token:"offline-test-token",max_age_ms:1000}}},()=>now);
 a(await svc.current("test",q,inst));
 live=false;a(!await svc.current("test",q,inst));
 live=true;proof=null;a(!await svc.current("test",q,inst));
 proof=p;now=16001;a(!await svc.current("test",q,inst));
 now=1000;a(!await svc.current("test",q,"bad"));
 a(checks===2&&reserves===0&&provider===0);
});
