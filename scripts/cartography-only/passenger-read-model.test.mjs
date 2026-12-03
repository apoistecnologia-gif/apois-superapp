import test from "node:test";
import assert from "node:assert/strict";
import {uniqueOwnedNotifications,passengerRating,pushAvailability,isCurrentScope,acceptRideSnapshot} from "./passenger-read-model.template.ts";
test("same row once, distinct fees and accounts not conflated",()=>{
 const a={id:"a",user_id:"u",title:"Taxa",data:{fee_id:"1"}},b={...a,id:"b",data:{fee_id:"2"}};
 assert.deepEqual(uniqueOwnedNotifications([a,a,b,{...a,id:"c",user_id:"other"}],"u"),[a,b]);
});
test("rating requires actual count and valid average",()=>{
 for(const [v,c] of [[null,0],[5,0],[5,null],[6,1],[0,1],[NaN,1],[4.9,0.5]])assert.equal(passengerRating(v,c),null);
 assert.equal(passengerRating(5,1),5);assert.equal(passengerRating(4.25,4),4.25);
});
test("permission alone never proves token registration",()=>{
 assert.equal(pushAvailability("granted",null,true,false),"permission_only");
 assert.equal(pushAvailability("granted","token",true,false),"registered");
 assert.equal(pushAvailability("unsupported",null,true,true),"disabled");
 assert.equal(pushAvailability("unsupported",null,false,true),"unavailable");
 assert.equal(pushAvailability("error",null,true,false),"error");
});

test("account and request generation must both match",()=>{
 assert.equal(isCurrentScope("u",2,"u",2),true);
 assert.equal(isCurrentScope("u",2,"v",2),false);
 assert.equal(isCurrentScope("u",2,"u",3),false);
 assert.equal(isCurrentScope(null,2,null,2),false);
});
test("stale snapshots cannot revive a completed ride; redispatch allowed",()=>{
 const a={id:"a",updated_at:"2026-12-03T00:00:00Z",status:"motorista_a_caminho"};
 const b={...a,updated_at:"2026-12-03T00:00:01Z",status:"procurar_motorista"};
 assert.equal(acceptRideSnapshot(a,b),true);
 assert.equal(acceptRideSnapshot(b,a),false);
 assert.equal(acceptRideSnapshot({...b,status:"finalizada"},{...b,updated_at:"2026-12-03T00:00:02Z"}),false);
 assert.equal(acceptRideSnapshot(a,{...b,updated_at:"bad"}),false);
});
