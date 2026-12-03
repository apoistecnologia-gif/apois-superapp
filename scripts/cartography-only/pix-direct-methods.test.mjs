import test from 'node:test';import assert from 'node:assert/strict';
import {directPaymentMethods,availablePaymentChoice} from './pix-direct-methods.mjs';
const row=(code,changes={})=>({id:"test-"+code,code,is_active:true,enabled:true,requires_balance:false,...changes});
test('new trip offers cash and authorized direct Pix only, never credit or electronic Pix',()=>{
 const methods=directPaymentMethods(['credit','pix','cash','wallet','pix_direct'].map(c=>row(c)));
 assert.deepEqual(methods.map(x=>x.code),['cash','pix_direct']);
 assert.equal(methods[1].requiresBalance,false);
 assert.match(methods[1].description,/não processa/);
 assert.equal(availablePaymentChoice(methods,'credit'),'cash');
 assert.equal(availablePaymentChoice(methods,'pix'),'cash');
 assert.equal(availablePaymentChoice(methods,'pix_direct'),'pix_direct');
});
test('unavailable RPC and malformed rows never manufacture a direct Pix method',()=>{
 for(const response of [null,{},undefined])assert.deepEqual(directPaymentMethods(response).map(x=>x.code),['cash']);
 assert.deepEqual(directPaymentMethods([row('pix_direct')],true).map(x=>x.code),['cash']);
 for(const changed of [{enabled:false},{enabled:undefined},{is_active:false},{requires_balance:true},{id:null}]){
  assert.deepEqual(directPaymentMethods([row('cash'),row('pix_direct',changed)]).map(x=>x.code),['cash']);
 }
 assert.deepEqual(directPaymentMethods([row('pix_direct'),row('pix_direct')]),[]);
 assert.equal(availablePaymentChoice([],'pix_direct'),null);
 assert.equal(availablePaymentChoice(directPaymentMethods(null,true),'pix_direct'),'cash');
});
