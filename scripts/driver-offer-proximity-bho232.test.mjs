import {test} from 'node:test';
import assert from 'node:assert/strict';
import {offerPickupSeparation,usableOfferAddress,offerScope,offerPickupPresentation} from './driver-offer-map.candidate.mjs';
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

test('compound placeholders do not suppress a genuine rural reference',()=>{
 for(const label of ['Ponto de embarque no mapa — endereço não identificado','Ponto de embarque marcado no mapa · endereço não confirmado','Localização disponível — endereço não identificado','Endereço não identificado nesta região','Ponto de embarque no mapa - endereço não confirmado'])assert.equal(usableOfferAddress(label),null);
 assert.equal(usableOfferAddress('Ponto de embarque marcado no mapa · endereço não confirmado','Sítio Gameleira'),'Sítio Gameleira');
 for(const label of ['Sítio Gameleira','Estrada do Embarque','Comunidade Lagoa · PI','Povoado São José - Estrada rural'])assert.equal(usableOfferAddress(label),label);
});
test('GPS proximity is approximate and never hides a legitimate road detour',()=>{
 const show=(m,leg=null,online=true,key='k',error=null)=>offerPickupPresentation(m,leg,online,'auto',key,error);
 for(const m of [0,0.3,2,4,25])assert.equal(show(m).metric,'Embarque próximo');
 assert.equal(show(4,{km:.004,minutes:1}).metric,'Embarque próximo');
 assert.equal(show(4,{km:1.2,minutes:5}).metric,'5 min · 1.2 km');
 assert.equal(show(2,{km:.004,minutes:2}).metric,'2 min · 4 m');
 assert.equal(show(26).metric,'—');
 assert.equal(show(26,{km:.026,minutes:1}).metric,'1 min · 26 m');
 assert.equal(show(null,null,true,null).status,'Aguardando GPS preciso');
 assert.equal(show(4,null,false).status,'Sem conexão');
 assert.match(show(4,null,true,'k','k').status,/rota indisponível/);
 assert.equal(offerPickupPresentation(4,null,true,null,null,null).status,'GPS · confirme o veículo');
});
