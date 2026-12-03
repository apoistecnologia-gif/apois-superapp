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
