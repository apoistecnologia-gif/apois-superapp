// HML profile identity: never infer an IBGE code from a legacy name.
import {municipalityByCode} from "./national-municipalities.mjs";
export function profileMunicipality(row){
 const city=municipalityByCode(typeof row?.city_ibge_code==="string"?row.city_ibge_code:"");
 return city&&row?.city===city.name&&row?.state===city.uf?city:null;
}
export function municipalityWrite(uf,code,structured){
 if(!uf&&!code)return {};
 const city=municipalityByCode(code);
 if(!city||city.uf!==uf)throw Error("profile_municipality_invalid");
 return structured?{city:city.name,state:city.uf,city_ibge_code:city.code}:{city:city.name};
}
export function municipalityConfirmed(expected,returned){
 if(!expected.city_ibge_code)return true;
 const actual=profileMunicipality(returned);
 return !!actual&&actual.code===expected.city_ibge_code&&actual.name===expected.city&&actual.uf===expected.state;
}
