import type {NationalMunicipality} from "./national-municipalities.mjs";
export type ProfileMunicipalityFields={city?:string|null;state?:string|null;city_ibge_code?:string|null};
export function profileMunicipality(row:ProfileMunicipalityFields|null|undefined):NationalMunicipality|null;
export function municipalityWrite(uf:string,code:string,structured:boolean):{city?:string;state?:string;city_ibge_code?:string};
export function municipalityConfirmed(expected:ProfileMunicipalityFields,returned:unknown):boolean;
