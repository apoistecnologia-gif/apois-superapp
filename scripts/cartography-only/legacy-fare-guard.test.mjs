import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewedCents,decideLegacyFare,readLegacyCounterquote} from './legacy-fare-guard.mjs';
const original={confirmedCents:19633,previewTotal:196.33,requestKey:'r',signature:'s',quote:null};
const quote={requestKey:'r',signature:'s',cents:12205};
const response={ok:false,error_code:'price_changed',fare_amount_cents:12205,estimated_price:122.05};
test('visible initial fare is sent in cents',()=>assert.deepEqual(decideLegacyFare(original),{ok:true,cents:19633}));
test('preview changed during await blocks submission',()=>assert.equal(decideLegacyFare({...original,previewTotal:122.05}).ok,false));
test('counterquote requires explicit new consent',()=>assert.equal(decideLegacyFare({...original,quote}).ok,false));
test('second click confirms only server counterquote',()=>assert.deepEqual(decideLegacyFare({...original,confirmedCents:12205,quote}),{ok:true,cents:12205}));
test('changed request key or payload invalidates quote',()=>{for(const change of [{requestKey:'another'},{signature:'another'}])assert.equal(decideLegacyFare({...original,confirmedCents:12205,quote,...change}).ok,false)});
test('invalid amounts fail closed',()=>{for(const n of [null,0,-1,NaN,Infinity,1.2])assert.equal(decideLegacyFare({...original,confirmedCents:n}).ok,false);assert.equal(reviewedCents('122.05'),null)});
test('Supabase HTTP 409 counterquote is decoded',async()=>assert.equal(await readLegacyCounterquote(null,{context:{status:409,clone:()=>({json:async()=>response})}}),12205));
test('other response statuses and network failure are not quotes',async()=>{assert.equal(await readLegacyCounterquote(null,{context:{status:500,clone:()=>({json:async()=>response})}}),null);assert.equal(await readLegacyCounterquote(null,new Error('offline')),null)});
test('inconsistent server price is rejected',async()=>assert.equal(await readLegacyCounterquote({...response,estimated_price:196.33},null),null));
test('malformed response fails closed',async()=>assert.equal(await readLegacyCounterquote(null,{context:{status:409,clone:()=>({json:async()=>{throw Error('invalid JSON')}})}}),null));

test('04 Dec physical counterquote requires fresh consent for exact observed values',async()=>{
 const preview={confirmedCents:12362,previewTotal:123.62,requestKey:'fixture-04dec',signature:'unchanged-fixture',quote:null};
 assert.deepEqual(decideLegacyFare(preview),{ok:true,cents:12362});
 const counter=await readLegacyCounterquote(null,{context:{status:409,clone:()=>({json:async()=>({ok:false,error_code:'price_changed',fare_amount_cents:12563,estimated_price:125.63})})}});
 assert.equal(counter,12563);
 const updated={...preview,quote:{requestKey:preview.requestKey,signature:preview.signature,cents:counter}};
 assert.equal(decideLegacyFare(updated).ok,false);
 assert.deepEqual(decideLegacyFare({...updated,confirmedCents:12563}),{ok:true,cents:12563});
 assert.equal(decideLegacyFare({...updated,confirmedCents:12563,signature:'changed-route-or-payment'}).ok,false);
 assert.equal(decideLegacyFare({...updated,confirmedCents:12563,requestKey:'new-intent'}).ok,false);
});
