import test from "node:test";
import assert from "node:assert/strict";
import {uniqueOwnedNotifications,passengerRating,pushAvailability,isCurrentScope,historicalFeeNoticeReference,legacyFeePaymentNotice,ownedPassengerRide,ratingSessionScope} from "./passenger-read-model.template.ts";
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

test("historical fee notices preserve distinct references and never infer payment",()=>{
 const a={category:"payment",fee_id:"12345678-aaaa-4aaa-aaaa-aaaaaaaaaaaa"},b={...a,fee_id:"87654321-aaaa-4aaa-aaaa-aaaaaaaaaaaa"};
 assert.equal(historicalFeeNoticeReference(a),"12345678");
 assert.equal(historicalFeeNoticeReference(b),"87654321");
 for(const bad of [null,[],{}, {...a,category:"ride_update"},{...a,fee_id:"malformed"}])assert.equal(historicalFeeNoticeReference(bad),null);
});

test("legacy warning never replaces unrelated payment or reversal notices",()=>{
 const data={category:"payment",fee_id:"12345678-aaaa-4aaa-aaaa-aaaaaaaaaaaa"};
 const row={title:"Pagamento confirmado",body:"A multa foi paga e sua carteira foi atualizada.",data};
 assert.equal(legacyFeePaymentNotice(row),"12345678");
 for(const change of [{title:"Estorno confirmado"},{body:"Pagamento Pix recebido"},{data:null}])assert.equal(legacyFeePaymentNotice({...row,...change}),null);
});

test("active ride projection hides foreign owner and different route immediately",()=>{
 const row={id:"ride-A",passenger_id:"owner-A",security_code:"synthetic"};
 assert.equal(ownedPassengerRide(row,"owner-A","ride-A"),row);
 assert.equal(ownedPassengerRide(row,"owner-A","ride-B"),null);
 assert.equal(ownedPassengerRide(row,"owner-B","ride-A"),null);
 assert.equal(ownedPassengerRide(row,null,"ride-A"),null);
 assert.equal(ownedPassengerRide(null,"owner-A"),null);
});

test("rating scope distinguishes another account or session but accepts refreshed JWT",()=>{
 const make=(sub,sid,iat=1)=>({user:{id:sub},access_token:"a."+Buffer.from(JSON.stringify({sub,session_id:sid,iat})).toString("base64url")+".b"});
 assert.equal(ratingSessionScope(make("a","s",1)),ratingSessionScope(make("a","s",2)));
 assert.notEqual(ratingSessionScope(make("a","s")),ratingSessionScope(make("a","t")));
 assert.notEqual(ratingSessionScope(make("a","s")),ratingSessionScope(make("b","s")));
 assert.equal(ratingSessionScope({...make("a","s"),user:{id:"b"}}),null);
 assert.equal(ratingSessionScope(make("a","")),null);
 assert.equal(ratingSessionScope(null),null);
});
