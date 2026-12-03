export interface NationalMunicipality { readonly code:string; readonly name:string; readonly uf:string }
export const nationalStates:readonly {readonly uf:string;readonly name:string}[];
export function isRegionalCartographyUf(uf:string):boolean;
export function normalizeMunicipality(value:unknown):string;
export function municipalitiesByUf(uf:string):readonly NationalMunicipality[];
export function municipalityByCode(code:string):NationalMunicipality|null;
export function municipalityMatches(name:string,uf?:string):NationalMunicipality[];
export function resolveMunicipalityQuery(query:unknown):{city:NationalMunicipality|null;streetQuery:string;blockLocal:boolean};
