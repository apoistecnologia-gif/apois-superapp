import test from 'node:test';
import assert from 'node:assert/strict';
import {hasCnefeStreetQuery,cnefeSuggestions,createCnefePlacesCore} from './cnefe-places-core.mjs';
const row={"id":"cnefe2022:street:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","source":"IBGE_CNEFE_2022","kind":"street_cluster","label":"Rua Exemplo","municipality":"Petrolina","uf":"PE","locality":"Distrito","postcode":"","lat":-9.1,"lng":-40.5,"precision":"approximate_street_cluster_2022","match_type":"indexed_search","candidate":true,"eligible_for_ride":false,"requires_confirmation":true};
test('street type alone never starts a municipal search',async()=>{
 let calls=0;
 const core=createCnefePlacesCore({session:async()=>({account:'test',token:'test'}),search:async()=>{calls++;return[row]}});
 for(const q of ['Rua','Avenida','AV.','Travessa','Praça','Rodovia','Alameda','Ladeira']){
  assert.equal(hasCnefeStreetQuery(q),false);assert.deepEqual(await core.searchPredictions(q,'2611101'),[]);
 }
 assert.equal(calls,0);
 for(const q of ['Rua Raul Lins','Av. 3','56309-412','Avenida Senhora de Fátima'])assert.equal(hasCnefeStreetQuery(q),true);
});
test('distant rural homonym stays available but explicitly warns; near result has no warning',()=>{
 const far=cnefeSuggestions([row],'Rua Exemplo','2611101',{lat:-9.39,lng:-40.5})[0];
 assert.match(far.suggestion.secondaryText,/Local distante/);assert.match(far.suggestion.secondaryText,/Localidade: Distrito/);
 assert.equal(far.row.eligible_for_ride,false);
 assert.doesNotMatch(cnefeSuggestions([row],'Rua Exemplo','2611101',row)[0].suggestion.secondaryText,/Local distante/);
});
