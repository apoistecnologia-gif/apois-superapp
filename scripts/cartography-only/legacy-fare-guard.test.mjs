import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewedCents,decideLegacyFare,readLegacyCounterquote,readLegacyScopeDenial,scopeDenialMessage,quoteStatusForSignature} from './legacy-fare-guard.mjs';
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

test('only exact HTTP 403 scope denial produces the account restriction message',async()=>{
 const body={ok:false,error_code:'ride_scope_denied',message:'untrusted text'};
 const err=(status,data)=>({context:{status,clone:()=>({json:async()=>data})}});
 assert.equal(await readLegacyScopeDenial(err(403,body)),true);
 for(const [status,data] of [[409,body],[500,body],[403,{...body,ok:true}],[403,{ok:false,error_code:'passenger_debt_block'}],[403,{}]])assert.equal(await readLegacyScopeDenial(err(status,data)),false);
 assert.equal(await readLegacyScopeDenial(new Error('offline')),false);
 assert.equal(await readLegacyScopeDenial({context:{status:403,clone:()=>({json:async()=>{throw Error('bad json')}})}}),false);
 assert.match(scopeDenialMessage('ride_scope_denied'),/não está autorizada/);
 for(const code of ['pilot_denied','navigation_denied'])assert.match(scopeDenialMessage(code),/não tem autorização ativa/);
 for(const code of ['price_changed','origin_denied','passenger_blocked','pilot_connection_uncertain'])assert.equal(scopeDenialMessage(code),null);
 assert.equal(await readLegacyCounterquote(null,err(403,body)),null);
});

// BHO7 observed display vs persisted price; must never auto-accept a lower counterquote either.
test('06 Dec BHO7: R$ 947.95 to R$ 793.21 requires explicit renewed consent',async()=>{
 const initial={confirmedCents:94795,previewTotal:947.95,requestKey:'bho7-fixture',signature:'same-intent',quote:null};
 assert.deepEqual(decideLegacyFare(initial),{ok:true,cents:94795});
 const counter=await readLegacyCounterquote(null,{context:{status:409,clone:()=>({json:async()=>({ok:false,error_code:'price_changed',fare_amount_cents:79321,estimated_price:793.21})})}});
 assert.equal(counter,79321);
 const updated={...initial,quote:{requestKey:initial.requestKey,signature:initial.signature,cents:counter}};
 assert.equal(decideLegacyFare(updated).ok,false);
 assert.deepEqual(decideLegacyFare({...updated,confirmedCents:79321}),{ok:true,cents:79321});
 assert.equal(decideLegacyFare({...updated,confirmedCents:79321,signature:'changed-destination'}).ok,false);
});

test('BHO7 a changed route/options hides the previous successful quote immediately, even before debounce',()=>{
 const old=JSON.stringify({origin:[-9.4,-40.5],destination:[-9.42,-40.51],stops:[],serviceDetails:{}});
 for(const changed of [{destination:[-9.43,-40.52]},{stops:[[-9.41,-40.5]]},{serviceDetails:{weightKg:5}},{categoryIds:['new']}]){
  const current=JSON.stringify({...JSON.parse(old),...changed});
  assert.equal(quoteStatusForSignature(current,old,'success'),'loading');
  assert.equal(quoteStatusForSignature(current,old,'error'),'loading');
  assert.equal(quoteStatusForSignature(current,current,'success'),'success');
 }
 assert.equal(quoteStatusForSignature('',old,'success'),'idle');
 assert.equal(quoteStatusForSignature(old,old,'loading'),'loading');
 assert.equal(quoteStatusForSignature(old,old,'error'),'error');
});
