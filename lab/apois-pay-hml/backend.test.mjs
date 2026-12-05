import test from 'node:test';
import assert from 'node:assert/strict';
import {createRideHmlBackend} from './backend.mjs';
const setup=fixture=>createRideHmlBackend({mode:'simulation_only',loadRide:async()=>fixture,client:{submit:async x=>x}});
test('snapshot sintético, autorização, valores de servidor e bloqueios',async()=>{
const fixture={id:'hml-ride',passenger_id:'hml-passenger',driver_id:'hml-driver',status:'finalizada',payment_method:'pix',fare_amount_cents:1500,payment_provider:null,provider_payment_id:null};
const submit=setup(fixture);
const out=await submit({actorId:'hml-passenger',rideId:'hml-ride',totalCents:1});
assert.equal(out.totalCents,1500);assert.equal(out.recipients[0].grossCents,1500);assert.equal(out.feeCents,0);
await assert.rejects(submit({actorId:'hml-other',rideId:'hml-ride'}));
await assert.rejects(submit({actorId:'real-id',rideId:'hml-ride'}));
await assert.rejects(setup({...fixture,payment_method:'cash'})({actorId:'hml-passenger',rideId:'hml-ride'}));
await assert.rejects(setup({...fixture,provider_payment_id:'hml-provider'})({actorId:'hml-passenger',rideId:'hml-ride'}));
assert.throws(()=>createRideHmlBackend({mode:'production',loadRide:async()=>fixture,client:{submit:async x=>x}}));
});
