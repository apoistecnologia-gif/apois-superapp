import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseManualPickup,clearPickupChoice,resolvePickup,emptyPickupChoice,currentPickupRoute} from './pickup-intent.ts';
const gps=Object.freeze({latitude:-9.39,longitude:-40.50,accuracy:8,timestamp:123});
const selected={latitude:-9.3901,longitude:-40.5001,label:"Referência de teste",formattedAddress:"Referência de teste (aproximada)",placeId:"map:test",source:"map_selection"};
test("GPS is the initial default and changes automatically without a manual selection",()=>{
 assert.equal(resolvePickup(emptyPickupChoice,"qa",gps).point,gps);
 const changed={...gps,latitude:-9.391};
 assert.equal(resolvePickup(emptyPickupChoice,"qa",changed).point,changed);
 assert.equal(resolvePickup(emptyPickupChoice,"qa",null).point,null);
 assert.equal(resolvePickup(emptyPickupChoice,"qa",gps).intent,resolvePickup(emptyPickupChoice,"qa",changed).intent);
});
test("manual choice is explicit, independent of GPS, and scoped to its account",()=>{
 const choice=chooseManualPickup(emptyPickupChoice,"qa",selected);
 assert.notEqual(choice.point,selected);
 assert.equal(resolvePickup(choice,"qa",gps).point,choice.point);
 assert.equal(resolvePickup(choice,"qa",null).point,choice.point);
 assert.equal(resolvePickup(choice,"other",gps).point,gps);
 assert.equal(resolvePickup(choice,null,null).point,null);
 assert.equal(gps.latitude,-9.39);
 const clear=clearPickupChoice(choice);
 assert.equal(resolvePickup(clear,"qa",gps).point,gps);
 assert.notEqual(resolvePickup(clear,"qa",gps).intent,resolvePickup(choice,"qa",gps).intent);
 assert.equal(clearPickupChoice(clear),clear);
});
test("reject unconfirmed search results, invalid coordinates, missing account or missing reference",()=>{
 for(const invalid of [{...selected,source:"osm_regional"},{...selected,latitude:NaN},{...selected,longitude:181},{...selected,label:" "},{...selected,formattedAddress:""},{...selected,placeId:""}])assert.throws(()=>chooseManualPickup(emptyPickupChoice,"qa",invalid));
 assert.throws(()=>chooseManualPickup(emptyPickupChoice,null,selected));
});
test("any manual choice invalidates previous route, even less than 85m and even at identical coordinates",()=>{
 const auto=resolvePickup(emptyPickupChoice,"qa",gps);
 const choice=chooseManualPickup(emptyPickupChoice,"qa",selected),manual=resolvePickup(choice,"qa",gps);
 assert.equal(currentPickupRoute(auto.intent,manual.intent,manual.manual,{lat:gps.latitude,lng:gps.longitude}),false);
 assert.equal(currentPickupRoute(manual.intent,manual.intent,manual.manual,{lat:gps.latitude,lng:gps.longitude}),false);
 assert.equal(currentPickupRoute(manual.intent,manual.intent,manual.manual,{lat:selected.latitude,lng:selected.longitude}),true);
 const next=resolvePickup(chooseManualPickup(choice,"qa",selected),"qa",gps);
 assert.equal(currentPickupRoute(manual.intent,next.intent,next.manual,{lat:selected.latitude,lng:selected.longitude}),false);
 const cleared=resolvePickup(clearPickupChoice(choice),"qa",gps);
 assert.equal(currentPickupRoute(manual.intent,cleared.intent,null,{lat:selected.latitude,lng:selected.longitude}),false);
});

import {offerUnmappedPoint,acceptsUnmappedPoint,canOfferUnmappedPoint,unmappedReference,UNMAPPED_LABEL} from './pickup-intent.ts';
test("coordinate-only confirmation requires definitive empty result, never service/auth failures or favorites",()=>{
 assert.equal(canOfferUnmappedPoint(Error("geocode_empty_result"),false),true);
 assert.equal(canOfferUnmappedPoint(Error("geocode_empty_result"),true),false);
 for(const code of ["geocode_timeout","geocode_network_error","geocode_authentication_required","geocode_rate_limited","geocode_service_unavailable","geocode_invalid_response","geocode_cancelled"])assert.equal(canOfferUnmappedPoint(Error(code),false),false);
 assert.deepEqual(unmappedReference(),{label:UNMAPPED_LABEL,address:UNMAPPED_LABEL,subLabel:"",components:{}});
});
test("second confirmation binds exact visible pin, original session, consecutive request and TTL",()=>{
 const p={lat:-7.4,lng:-41.4},s={user:{id:"qa"},access_token:"synthetic"};
 const offer=offerUnmappedPoint(p,s,10,1000);
 assert.equal(acceptsUnmappedPoint(offer,p,s,11,1001),true);
 assert.equal(acceptsUnmappedPoint(offer,{...p,lat:p.lat+0.000001},s,11,1001),false);
 assert.equal(acceptsUnmappedPoint(offer,p,{...s,access_token:"changed"},11,1001),false);
 assert.equal(acceptsUnmappedPoint(offer,p,{...s,user:{id:"other"}},11,1001),false);
 assert.equal(acceptsUnmappedPoint(offer,p,s,12,1001),false);
 assert.equal(acceptsUnmappedPoint(offer,p,s,11,121001),false);
 assert.equal(acceptsUnmappedPoint(offer,p,s,11,999),false);
 assert.equal(acceptsUnmappedPoint(null,p,s,11,1001),false);
 assert.throws(()=>offerUnmappedPoint({lat:-7.4,lng:-48},s,10,1000));
});

import {ridePickupName} from './pickup-intent.ts';
test('ride pickup reference is honest and tied to actual route origin',()=>{
 const point={latitude:-7.447,longitude:-41.478},origin={lat:point.latitude,lng:point.longitude};
 assert.equal(ridePickupName(origin,point,'Rua identificada'),'Rua identificada');
 for(const label of [null,'','Origem','Carregando...'])assert.match(ridePickupName(origin,point,label),/endereço não identificado/);
 assert.match(ridePickupName({lat:-9.39,lng:-40.5},point,'Rua antiga'),/endereço não identificado/);
});

import {normalizeAddressNumber,confirmedAddressNumber,withConfirmedAddressNumber} from './pickup-intent.ts';
test('manual point requires number or explicit no-number, preserves exact coordinates and replaces old reference',()=>{
 for(const bad of [""," ","número desconhecido","123456789","-1","Rua A",null])assert.equal(normalizeAddressNumber(bad),null);
 assert.equal(normalizeAddressNumber("125a"),"125A");assert.equal(normalizeAddressNumber("S/N"),"s/n");
 const point={latitude:-9.4,longitude:-40.5,label:"Rua A",formattedAddress:"Rua A, Petrolina"};
 assert.equal(confirmedAddressNumber(point.formattedAddress),null);
 const first=withConfirmedAddressNumber(point,"125");
 assert.equal(confirmedAddressNumber(first.formattedAddress),"125");
 assert.equal(first.latitude,point.latitude);assert.equal(first.longitude,point.longitude);
 const second=withConfirmedAddressNumber(first,"s/n");
 assert.equal(second.formattedAddress,"Rua A, Petrolina · Nº informado: s/n");
 assert.throws(()=>withConfirmedAddressNumber(point,""));
});
