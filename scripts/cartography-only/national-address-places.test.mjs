import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNumberedAddress,createNationalAddressPlaces} from './national-address-places.mjs';
test('number parsing never confuses numerical street names or invents a number',()=>{
 for(const q of ['Rua 15','Rua 7 de Setembro','Rua Raul Lins','BR-407','Rua 0','Rua 125A'])assert.equal(parseNumberedAddress(q),null,q);
 for(const [q,street,number] of [['Rua Raul Lins, 125','Rua Raul Lins','125'],['Rua 15 25','Rua 15','25'],['Rua 7 de Setembro, 25A','Rua 7 de Setembro','25A'],['Raul Lins 00125','Raul Lins','125']])assert.deepEqual(parseNumberedAddress(q),{street,number});
});
const row={source:'IBGE_CNEFE_2022',kind:'address_point',precision:'original_census_coordinate_2022',street:'RUA EXEMPLO',number:'125',locality:'Centro',postcode:'12345678',municipality:'São Paulo',municipality_code:'3550308',uf:'SP',lat:-23.55,lng:-46.63,requires_confirmation:false,eligible_for_direct_selection:true};
test('national address lookup accepts exact verified results, rejects stale and mismatched selection',async()=>{
 let session={account:'fixture',token:'fixture.auth.token'},data={source:'IBGE_CNEFE_2022',status:'found',rows:[row]};
 const core=createNationalAddressPlaces({session:async()=>session,send:async(url,o)=>{assert.equal(url,'https://cartografia-hml.apoisbrasil.com.br/maps/v3/address-point');assert.equal(o.redirect,'error');assert.deepEqual(JSON.parse(o.body),{street:'Rua Exemplo',number:'125',municipality:'3550308'});return Response.json(data)}});
 const a=await core.searchPredictions('Rua Exemplo 125','3550308');assert.equal(a.length,1);
 const d=await core.selectPrediction(a[0],'3550308');assert.equal(d.source,'ibge_cnefe_address');assert.equal(d.requiresConfirmation,false);assert.equal(d.components.numero,'125');assert.equal(d.eligibleForRide,false);
 await assert.rejects(core.selectPrediction(a[0],'2611101'),/details_unavailable/);
 session={account:'another',token:'another.auth.token'};await assert.rejects(core.selectPrediction(a[0],'3550308'),/cancelled/);
 data={...data,rows:[{...row,number:'126'}]};await assert.rejects(core.searchPredictions('Rua Exemplo 125','3550308'),/invalid_response/);
 data={...data,rows:[{...row,requires_confirmation:false},{...row,lat:-23.6}]};await assert.rejects(core.searchPredictions('Rua Exemplo 125','3550308'),/invalid_response/);
 data={...data,rows:[{...row,requires_confirmation:true,eligible_for_direct_selection:false},{...row,lat:-23.6,requires_confirmation:true,eligible_for_direct_selection:false}]};const ambiguous=await core.searchPredictions('Rua Exemplo 125','3550308');assert.equal((await core.selectPrediction(ambiguous[0],'3550308')).requiresConfirmation,true);
});

test('spelling fallback preserves old server contract and requires map confirmation',async()=>{
 let calls=[],mode='suggest';const session=async()=>({account:'fixture',token:'fixture.auth.token'});
 const core=createNationalAddressPlaces({session,send:async(_url,o)=>{
  const q=JSON.parse(o.body);calls.push(q);
  if(!q.allow_approximate)return Response.json({source:'IBGE_CNEFE_2022',status:'not_found',rows:[]});
  if(mode==='legacy')return Response.json({error:'invalid_address'},{status:422});
  return Response.json({source:'IBGE_CNEFE_2022',status:'found',rows:[{...row,requires_confirmation:mode!=='forged',eligible_for_direct_selection:mode==='forged'}]});
 }});
 const results=await core.searchPredictions('Rua Exemlpo 125','3550308');assert.equal(results.length,1);assert.match(results[0].secondaryText,/Sugestão de grafia/);
 assert.equal(calls[0].allow_approximate,undefined);assert.equal(calls[1].allow_approximate,true);
 assert.equal((await core.selectPrediction(results[0],'3550308')).requiresConfirmation,true);
 mode='legacy';assert.deepEqual(await core.searchPredictions('Rua Exemlpo 125','3550308'),[]);
 mode='forged';await assert.rejects(core.searchPredictions('Rua Exemlpo 125','3550308'),/invalid_response/);
});

test('explicit CEP disambiguates house lookup without treating postal code as number',async()=>{
 for(const q of ['Rua Exemplo 125, CEP 12345-678','Rua Exemplo 125, 12345-678','Rua Exemplo 125 CEP 12345678'])assert.deepEqual(parseNumberedAddress(q),{street:'Rua Exemplo',number:'125',postcode:'12345678'});
 for(const q of ['Rua Exemplo 12345-678','Rua Exemplo 12345678','Rua Exemplo 125 CEP 00000000','CEP 12345-678'])assert.equal(parseNumberedAddress(q),null,q);
 let result=row;const core=createNationalAddressPlaces({session:async()=>({account:'a',token:'fixture.auth.token'}),send:async(_,o)=>{assert.deepEqual(JSON.parse(o.body),{street:'Rua Exemplo',number:'125',postcode:'12345678',municipality:'3550308'});return Response.json({source:'IBGE_CNEFE_2022',status:'found',rows:[result]})}});
 assert.equal((await core.searchPredictions('Rua Exemplo 125, CEP 12345-678','3550308')).length,1);
 result={...row,postcode:'87654321'};await assert.rejects(core.searchPredictions('Rua Exemplo 125, CEP 12345-678','3550308'),/invalid_response/);
});
