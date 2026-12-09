import {test} from 'node:test';
import assert from 'node:assert/strict';
import {offerPickupSeparation,usableOfferAddress,offerScope} from './driver-offer-map.candidate.mjs';
const p={lat:-7.35,lng:-41.47};
test('coincident coordinates in rural test area',()=>assert.equal(offerPickupSeparation(p,p),0));
test('submeter vs three meters vs beyond 25m',()=>{
 const at=m=>({...p,lat:p.lat+m/111195});
 assert.ok(offerPickupSeparation(p,at(.3))<1);
 assert.ok(Math.abs(offerPickupSeparation(p,at(3))-3)<.02);
 assert.ok(offerPickupSeparation(p,at(26))>25);
});
test('GPS invalid or missing never reports proximity',()=>{
 for(const a of [null,{}, {lat:NaN,lng:0},{lat:91,lng:0},{lat:0,lng:181}])assert.equal(offerPickupSeparation(a,p),null);
});
test('generic label cannot displace a real reference',()=>{
 assert.equal(usableOfferAddress('Ponto de embarque no mapa',''),null);
 assert.equal(usableOfferAddress('Ponto de embarque no mapa','Localidade rural (referência aproximada)'),'Localidade rural (referência aproximada)');
});
test('offer authorization and expiry stay independent of proximity',()=>{
 const input={user:'fixture-user',ride:'fixture-ride',profile:'auto',origin:p,pickup:p,destination:{lat:-9.4,lng:-40.5},stops:[],expires:10000,now:9999,connected:true,active:false,busy:false,currentFix:true,offered:true};
 assert.ok(offerScope(input));
 for(const delta of [{now:10000},{connected:false},{active:true},{busy:true},{currentFix:false},{offered:false}])assert.equal(offerScope({...input,...delta}),null);
});
