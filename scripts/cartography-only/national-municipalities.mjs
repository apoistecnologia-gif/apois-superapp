// National identities are not evidence of map coverage or commercial eligibility.
import {NATIONAL_REGISTRY} from './national-municipality-data.mjs';
const names={AC:'Acre',AL:'Alagoas',AP:'Amapá',AM:'Amazonas',BA:'Bahia',CE:'Ceará',DF:'Distrito Federal',ES:'Espírito Santo',GO:'Goiás',MA:'Maranhão',MT:'Mato Grosso',MS:'Mato Grosso do Sul',MG:'Minas Gerais',PA:'Pará',PB:'Paraíba',PR:'Paraná',PE:'Pernambuco',PI:'Piauí',RJ:'Rio de Janeiro',RN:'Rio Grande do Norte',RS:'Rio Grande do Sul',RO:'Rondônia',RR:'Roraima',SC:'Santa Catarina',SP:'São Paulo',SE:'Sergipe',TO:'Tocantins'};
const northeast=new Set(['AL','BA','CE','MA','PB','PE','PI','RN','SE']);
const compare=(a,b)=>a.localeCompare(b,'pt-BR',{sensitivity:'base'});
export const normalizeMunicipality=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const nationalStates=Object.freeze(Object.entries(names).map(([uf,name])=>Object.freeze({uf,name})).sort((a,b)=>compare(a.name,b.name)));
export const isRegionalCartographyUf=uf=>northeast.has(uf);
const byUf=new Map(),byName=new Map(),byId=new Map();
let maxWords=0;
for(const part of NATIONAL_REGISTRY){
 if(!Object.hasOwn(names,part.uf)||byUf.has(part.uf))throw Error('municipality_registry_uf');
 const rows=part.rows.map(([code,name])=>{
  if(byId.has(code))throw Error('municipality_registry_duplicate');
  const row=Object.freeze({code,name,uf:part.uf});
  byId.set(code,row);
  const key=normalizeMunicipality(name);
  maxWords=Math.max(maxWords,key.split(' ').length);
  const matches=byName.get(key)??[];matches.push(row);byName.set(key,matches);
  return row;
 }).sort((a,b)=>compare(a.name,b.name));
 byUf.set(part.uf,Object.freeze(rows));
}
if(byUf.size!==27||byId.size<5500)throw Error('municipality_registry_incomplete');
const empty=Object.freeze([]);
export function municipalitiesByUf(uf){return byUf.get(uf)??empty;}
export function municipalityByCode(code){return byId.get(String(code))??null;}
export function municipalityMatches(name,uf){const matches=byName.get(normalizeMunicipality(name))??empty;return uf?matches.filter(c=>c.uf===uf):[...matches];}
const streetPrefix=/^(?:rua|r|avenida|av|travessa|trav|tv|alameda|al|estrada|rodovia|rod|praca|ladeira|vila|bairro|povoado|sitio|fazenda|distrito|loteamento|comunidade|conjunto|parque)$/u;
export function resolveMunicipalityQuery(query){
 const raw=String(query??'').normalize('NFC').trim();
 if(!raw||raw.length>160)return {city:null,streetQuery:raw,blockLocal:false};
 const tokens=[...raw.matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map(m=>({v:normalizeMunicipality(m[0]),start:m.index}));
 const last=tokens.at(-1)?.v?.toUpperCase();
 const uf=tokens.length>1&&Object.hasOwn(names,last)?last:null;
 const end=tokens.length-(uf?1:0);
 for(let n=Math.min(maxWords,end);n>0;n--){
  const start=end-n;
  const key=tokens.slice(start,end).map(t=>t.v).join(' ');
  const matches=byName.get(key);
  if(!matches)continue;
  const prefix=raw.slice(0,tokens[start].start);
  const street=prefix.replace(/[\s,;–—-]+$/u,'').trim();
  const separated=/[,;–—-]\s*$/u.test(prefix);
  // "Rua Picos" is a street name, not an explicit destination city.
  if(streetPrefix.test(normalizeMunicipality(street))&&!separated&&!uf)return {city:null,streetQuery:raw,blockLocal:false};
  // An unqualified hydrographic name is not a city suffix: Riacho da Gameleira.
  if(!separated&&!uf&&/^(?:riacho|rio|lago|lagoa|nascente|reservatorio|acude)(?:\\s+(?:de|da|do|das|dos))?$/u.test(normalizeMunicipality(street)))return {city:null,streetQuery:raw,blockLocal:false};
  const scoped=uf?matches.filter(c=>c.uf===uf):matches;
  // An unqualified bare name can also be an unfinished regional name: "Itai"
  // is the exact SP municipality Itaí and the prefix of Itainópolis/PI.
  // Do not consume that prefix as a non-regional city, nor guess local CNEFE.
  // A qualified UF or explicit city suffix retains the original hard boundary.
  if(!uf&&!street&&start===0&&key.length>=3&&scoped.length===1&&!isRegionalCartographyUf(scoped[0].uf)&&
    [...byName.entries()].some(([name,rows])=>name!==key&&name.startsWith(key)&&rows.some(row=>isRegionalCartographyUf(row.uf)))){
   return {city:null,streetQuery:raw,blockLocal:true};
  }
  if(scoped.length!==1)return {city:null,streetQuery:raw,blockLocal:true};
  // An unqualified remote suffix can be part of a street/person name (Raul Lins).
  // A comma or UF disambiguates cities outside installed regional cartography.
  if(street&&!separated&&!uf&&!isRegionalCartographyUf(scoped[0].uf))return {city:null,streetQuery:raw,blockLocal:false};
  // Do not choose a city from two unqualified bare municipality names.
  if(street&&!separated&&!uf&&byName.has(normalizeMunicipality(street)))return {city:null,streetQuery:raw,blockLocal:true};
  return {city:scoped[0],streetQuery:street,blockLocal:true};
 }
 // An explicit but unresolved UF is not permission to search the user's local CNEFE index.
 return {city:null,streetQuery:raw,blockLocal:Boolean(uf)};
}
