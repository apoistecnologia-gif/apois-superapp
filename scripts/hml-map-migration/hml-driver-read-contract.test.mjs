import test from "node:test";
import assert from "node:assert/strict";
import {parseDriverProfile,parseDiscovery,parseAssignedRide,hmlPresenceBlock} from "./hml-driver-read-contract.ts";
const subject="11111111-1111-4111-8111-111111111111",driver="22222222-2222-4222-8222-222222222222",user="33333333-3333-4333-8333-333333333333",ride="44444444-4444-4444-8444-444444444444",generation="55555555-5555-4555-8555-555555555555";
const profile={id:driver,user_id:user,auth_user_id:subject,category:"carros",approval_status:"aprovado",subscription_status:"teste",hml_test_presence_authorized:false,is_online:false,current_lat:null,current_lng:null,current_heading:null,current_speed:null,last_location_at:null};
test("profile checks both identities and keeps document status unknown",()=>{
 const p=parseDriverProfile(200,{ok:true,profile},subject);
 assert.equal(p.id,driver);assert.equal(p.user_id,user);assert.equal("documents_status" in p,false);
 for(const bad of [{...profile,auth_user_id:user},{...profile,approval_status:"fake"},{...profile,current_lat:100,current_lng:-40},{...profile,documents_status:"approved"}])assert.throws(()=>parseDriverProfile(200,{ok:true,profile:bad},subject));
 assert.throws(()=>parseDriverProfile(403,{ok:true,profile},subject));
});
test("discovery separates active, offered and queued without fabricating a ride",()=>{
 assert.deepEqual(parseDiscovery(200,{ok:true,rides:[]}),[]);
 assert.deepEqual(parseDiscovery(200,{ok:true,rides:[{rideId:ride,state:"accepted"}]}),[{rideId:ride,state:"accepted"}]);
 assert.throws(()=>parseDiscovery(200,{ok:true,rides:[{rideId:ride,state:"accepted"},{rideId:generation,state:"accepted"}]}));
 assert.throws(()=>parseDiscovery(503,{ok:true,rides:[]}));
});
test("assigned read rejects foreign owner, generation loss and forbidden data",()=>{
 const r={id:ride,driver_id:driver,status:"em_viagem",category:"carros",payment_method:"cash",origin_lat:-9,origin_lng:-40,destination_lat:-9.1,destination_lng:-40.1};
 const b={ok:true,visibility:"accepted",generation,ride:r};
 assert.equal(parseAssignedRide(200,b,ride,driver).id,ride);
 for(const bad of [{...b,generation:null},{...b,visibility:"offered"},{...b,ride:{...r,driver_id:user}},{...b,ride:{...r,security_code:"0000"}},{...b,ride:{...r,destination_lat:100}}])assert.throws(()=>parseAssignedRide(200,bad,ride,driver));
});

test("HML GPS authorization does not infer KYC or billing and fails closed",()=>{
 const approved={...profile,hml_test_presence_authorized:true};
 assert.equal(hmlPresenceBlock(approved),null);
 for(const bad of [profile,{...approved,hml_test_presence_authorized:undefined},{...approved,hml_test_presence_authorized:"true"},{...approved,approval_status:"bloqueado"},{...approved,subscription_status:null},{...approved,subscription_status:"overdue"},{...approved,category:"motos"}])assert.notEqual(hmlPresenceBlock(bad),null);
 const projected=parseDriverProfile(200,{ok:true,profile:approved},subject);
 assert.equal(projected.hml_test_presence_authorized,true);assert.equal("documents_status" in projected,false);
});
