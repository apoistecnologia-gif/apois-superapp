import test from "node:test";
import assert from "node:assert/strict";
import {profileMunicipality,municipalityWrite,municipalityConfirmed} from "./profile-municipality.mjs";
import {municipalityMatches} from "./national-municipalities.mjs";
test("old city remains untouched when municipality is not explicitly selected",()=>{
 assert.deepEqual(municipalityWrite("","",true),{});
 assert.deepEqual(municipalityWrite("","",false),{});
 assert.equal(profileMunicipality({city:"Petrolina"}),null);
});
test("selected national identity persists exact name, UF and code in one payload",()=>{
 assert.deepEqual(municipalityWrite("PE","2611101",true),{city:"Petrolina",state:"PE",city_ibge_code:"2611101"});
 assert.deepEqual(municipalityWrite("PI","2205003",true),{city:"Itainópolis",state:"PI",city_ibge_code:"2205003"});
 assert.deepEqual(municipalityWrite("PE","2611101",false),{city:"Petrolina"});
});
test("invalid, partial and mismatched selection fail closed",()=>{
 for(const [uf,code] of [["PE","2205003"],["","2611101"],["PE",""],["PI","9999999"]])assert.throws(()=>municipalityWrite(uf,code,true),/invalid/);
});
test("server confirmation and simulated reload require the exact persisted triple",()=>{
 const expected=municipalityWrite("PE","2611101",true);
 const persisted=JSON.parse(JSON.stringify(expected));
 assert.equal(municipalityConfirmed(expected,persisted),true);
 assert.equal(profileMunicipality(persisted)?.code,"2611101");
 for(const row of [{city:"Petrolina"},{...persisted,state:"PI"},{...persisted,city:"Outra cidade"},{...persisted,city_ibge_code:null},null]){
  assert.equal(municipalityConfirmed(expected,row),false);
  assert.equal(profileMunicipality(row),null);
 }
});
test("homonymous cities are distinguished only by verified UF and code",()=>{
 const matches=municipalityMatches("Bom Jesus");
 assert.ok(matches.length>1);
 for(const row of matches){const fields=municipalityWrite(row.uf,row.code,true);assert.equal(profileMunicipality(fields)?.code,row.code);}
});
