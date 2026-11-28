import test from "node:test";
import assert from "node:assert/strict";
import {parseProfile,parseRide,parsePin} from "./hml-passenger-read-contract.ts";
const owner="11111111-1111-4111-8111-111111111111",subject="22222222-2222-4222-8222-222222222222",id="33333333-3333-4333-8333-333333333333",driver="44444444-4444-4444-8444-444444444444",gen="55555555-5555-4555-8555-555555555555";
const p={ok:true,profile:{id:owner,auth_user_id:subject}};
const r={id,driver_id:driver,status:"motorista_a_caminho",category:"carros",origin:{lat:-9,lng:-40},destination:{lat:-9.1,lng:-40.1},intermediates:[],origin_name:"A",destination_name:"B",origin_lat:-9,origin_lng:-40,destination_lat:-9.1,destination_lng:-40.1,estimated_price:10,distance_km:1,duration_min:4,payment_method:"cash",created_at:"2026-11-28T12:00:00Z",updated_at:"2026-11-28T12:01:00Z",queued_after_ride_id:null,queued_at:null,passenger_id:owner,accepted_at:null,encoded_polyline:null,driver_name:null,driver_photo:null,driver_phone:null,driver_vehicle_model:null,driver_vehicle_color:null,driver_vehicle_plate:null,driver_rating:null,driver_latitude:null,driver_longitude:null,driver_heading:null,driver_arrived_at:null,started_at:null,completed_at:null,cancelled_at:null};
test("profile returns only verified identity; no invented fields",()=>{assert.deepEqual(parseProfile(200,p,subject),p.profile);assert.throws(()=>parseProfile(200,p,owner));assert.throws(()=>parseProfile(401,p,subject));assert.throws(()=>parseProfile(200,{...p,profile:{...p.profile,name:"fake"}},subject));});
test("ride ownership, assignment, empty active versus inaccessible ride",()=>{
 assert.equal(parseRide(200,{ok:true,ride:r,generation:gen},owner,id).generation,gen);
 assert.equal(parseRide(200,{ok:true,ride:null,generation:null},owner),null);
 assert.throws(()=>parseRide(200,{ok:true,ride:null,generation:null},owner,id));
 assert.throws(()=>parseRide(403,{ok:true,ride:r,generation:gen},owner,id),/unauthorized/);
 for(const row of [{...r,passenger_id:subject},{...r,id:gen},{...r,security_code:"1234"},{...r,driver_id:null},{...r,origin:{lat:999,lng:0}},{...r,estimated_price:-1}])assert.throws(()=>parseRide(200,{ok:true,ride:row,generation:gen},owner,id));
 assert.throws(()=>parseRide(200,{ok:true,ride:r,generation:null},owner,id));
 assert.throws(()=>parseRide(200,{ok:true,ride:{...r,status:"finalizada"},generation:null},owner));
});
test("PIN bound to the current ride, driver and assignment generation",()=>{const b={ok:true,rideId:id,driverId:driver,generation:gen,pin:"1234"};assert.equal(parsePin(200,b,id,driver,gen),"1234");for(const x of [{...b,generation:owner},{...b,driverId:owner},{...b,rideId:owner},{...b,pin:"12345"},{...b,extra:true}])assert.throws(()=>parsePin(200,x,id,driver,gen));assert.throws(()=>parsePin(409,b,id,driver,gen));});
