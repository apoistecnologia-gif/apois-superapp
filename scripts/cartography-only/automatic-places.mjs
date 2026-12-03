// HML combined search: retain each provider's own selection and session guards.
const cities=Object.freeze([
 {code:'2611101',uf:'PE',name:'Petrolina',lat:-9.3891,lng:-40.5031},
 {code:'2918407',uf:'BA',name:'Juazeiro',lat:-9.4167,lng:-40.5033},
 {code:'2208007',uf:'PI',name:'Picos',lat:-7.0769,lng:-41.4667},
 {code:'2205003',uf:'PI',name:'Itainópolis',lat:-7.446,lng:-41.478}
]);
const regionalCities=Object.freeze([...cities,
 ...[['Teresina','PI'],['São Luís','MA'],['Imperatriz','MA'],['Açailândia','MA'],['Natal','RN'],['Mossoró','RN'],['Recife','PE'],['Caruaru','PE'],['Salvador','BA'],['Feira de Santana','BA'],['Fortaleza','CE'],['Juazeiro do Norte','CE'],['João Pessoa','PB'],['Campina Grande','PB'],['Maceió','AL'],['Aracaju','SE']].map(([name,uf])=>({name,uf}))
].sort((a,b)=>b.name.length-a.name.length));
const norm=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const dist=(a,b)=>Math.hypot((a.lat-b.lat)*111.32,(a.lng-b.lng)*111.32*Math.cos(b.lat*Math.PI/180));
// An explicitly named municipality is a scope, not a street-name token.
// Only consume a trailing municipality; preserve internal names and CEP punctuation.
function searchContext(query,bias){
 const raw=String(query??'').normalize('NFC').trim(),q=norm(raw);
 // A known remote city is a search scope, not an IBGE-enabled municipality.
 const folded=raw.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 const matched=regionalCities.filter(c=>(' '+q+' ').includes(' '+norm(c.name)+' '));
 const named=matched.filter(c=>!matched.some(other=>other!==c&&(' '+norm(other.name)+' ').includes(' '+norm(c.name)+' ')));
 for(const c of regionalCities){
  const match=folded.match(new RegExp('(?:^|[\\s,;–—-])'+norm(c.name)+'(?:\\s*[,;–—-]?\\s*(al|ba|ce|ma|pb|pe|pi|rn|se))?\\s*[,.;]?\\s*$','u'));
  if(!match)continue;
  const street=raw.slice(0,match.index).replace(/[\s,;–—-]+$/u,'').trim();
  if(match[1]&&match[1].toUpperCase()!==c.uf)return {city:null,scope:null,streetQuery:raw};
  if(/^(?:rua|r|avenida|av|travessa|trav|tv|alameda|al|estrada|rodovia|rod|praca|ladeira)$/u.test(norm(street))&&!/[;,–—-]/u.test(match[0][0]))break;
  if(named.length>1&&!/[,;–—-]\s*$/u.test(raw.slice(0,match.index+1)))return {city:null,scope:null,streetQuery:raw};
  return {city:c,scope:c.code??null,streetQuery:street};
 }
 // Never use the user's local CNEFE index for a known remote municipality,
 // even if its name is not trailing or its explicit state is incompatible.
 if(named.some(c=>!c.code))return {city:null,scope:null,streetQuery:raw};
 // GPS proximity is a heuristic, not proof of municipal boundaries.
 // A close tie (notably Petrolina/Juazeiro) is insufficient to choose a city.
 if(named.length>1||!bias||!Number.isFinite(bias.lat)||!Number.isFinite(bias.lng)||Math.abs(bias.lat)>90||Math.abs(bias.lng)>180)return {city:null,scope:null,streetQuery:raw};
 const [best,next]=cities.map(c=>({c,km:dist(c,bias)})).sort((a,b)=>a.km-b.km);
 return {city:null,scope:best&&best.km<=40&&next.km-best.km>=2?best.c.code:null,streetQuery:raw};
}
export function inferSearchScope(query,bias){return searchContext(query,bias).scope;}
// Explicit POI terms are not street names. Preserve street-prefixed queries
// ("Rua Hospital", "Avenida Rodoviária") and ambiguous names.
function isExplicitPoiQuery(query){
 const q=norm(query);
 if(/^(?:rua|r|avenida|av|travessa|trav|tv|alameda|al|estrada|rodovia|rod|praca|ladeira)\b/u.test(q))return false;
 return /^(?:rodoviaria|terminal rodoviari[oa]|hospital|farmacia|drogaria|supermercado|restaurante|escola|clinica|posto de combustivel|hotel)(?:\s|$)/u.test(q);
}

export function friendlyPlaceLabel(label){
 const s=String(label??'').trim();
 if(/^rua sem (?:denomina[cç][aã]o|nome)(?:\s+\d+)?$/i.test(s)){
  const n=s.match(/\d+$/)?.[0];return 'Rua sem nome oficial'+(n?' ('+n+')':'');
 }
 if(s&&s===s.toLocaleUpperCase('pt-BR'))return s.toLocaleLowerCase('pt-BR').replace(/(^|\s)\p{L}/gu,m=>m.toLocaleUpperCase('pt-BR'));
 return s;
}
export function friendlyContext(value){
 return String(value??'').replace(/Localidade OSM|Endereço OSM/g,m=>m.replace(' OSM','')).replace(/município não identificado/gi,'Confira no mapa').replace(/Rua aproximada · IBGE 2022/g,'Localização aproximada — confirme no mapa').replace(/Localidade: ([^·]+)/g,(_,x)=>friendlyPlaceLabel(x.trim())+' ');
}
export function visualVehiclePosition(key){
 return ({carro:'0%',carros:'0%',moto:'25%',motos:'25%',fretes:'50%',guincho:'75%',envios:'100%'})[String(key).toLowerCase()]??null;
}
const isIdentity=s=>s&&typeof s.account==='string'&&typeof s.token==='string'&&s.account&&s.token;
const same=(a,b)=>isIdentity(a)&&isIdentity(b)&&a.account===b.account&&a.token===b.token;
const validId=(r,provider)=>typeof r?.placeId==='string'&&(provider==='osm'?/^(?:osm:node:[1-9][0-9]{0,23}|osm:v2:(?:node|way|relation):[1-9][0-9]{0,23}:(?:place|address|street|poi))$/:/^cnefe2022:street:[a-f0-9]{32}$/).test(r.placeId);
const errorCode=e=>e?.message??'';
export function createAutomaticPlacesCoordinator({regional,cnefe,enabled=false,session}){
 if(typeof session!=='function')throw Error('places_configuration_missing');
 let epoch=0,owner=null,allowed=new Map();
 function cancel(){epoch++;owner=null;allowed.clear();regional.cancel();cnefe?.cancel();}
 async function searchPredictions(q,bias){
  cancel();const current=epoch;
  if(typeof q!=='string'||q.trim().length<3)return [];
  const initial=await session();
  if(current!==epoch)throw Error('places_cancelled');
  if(!isIdentity(initial))throw Error('places_configuration_missing');
  const context=searchContext(q,bias),scope=enabled&&cnefe?context.scope:null;
  const jobs=[{provider:'osm',promise:regional.searchPredictions(q,bias)}];
  if(scope&&!isExplicitPoiQuery(q)&&context.streetQuery.trim().length>=3)jobs.push({provider:'ibge',promise:cnefe.searchPredictions(context.streetQuery,scope,bias)});
  const result=await Promise.allSettled(jobs.map(j=>j.promise));
  const after=await session();
  if(current!==epoch||!same(initial,after))throw Error('places_cancelled');
  const rows=[],errors=[];
  for(const [i,res] of result.entries()){
   const provider=jobs[i].provider;
   if(res.status==='rejected'){
    const code=errorCode(res.reason);
    if(/cancelled|auth_required|session_changed|configuration_missing|invalid_response/.test(code))throw res.reason;
    errors.push(res.reason);continue;
   }
   if(!Array.isArray(res.value)||res.value.length>20||!res.value.every(r=>validId(r,provider)))throw Error('places_invalid_response');
   rows.push(...res.value.map(r=>({r,provider})));
  }
  if(!rows.length&&errors.length)throw errors[0];
  const query=norm(q);
  const city=context.city?norm(context.city.name):'';
  const withoutCity=city?norm(context.streetQuery):query;
  const tokens=value=>norm(value).split(' ').filter(t=>t&&!['de','da','do','das','dos','em','no','na','al','ba','ce','ma','pb','pe','pi','rn','se'].includes(t))
    .map(t=>/^rodoviari[ao]s?$/.test(t)?'rodoviaria':t);
  const wanted=tokens(withoutCity),cityOnly=Boolean(city&&!wanted.length);
  const rank=x=>{
   const label=norm(x.r.primaryText),context=norm(x.r.secondaryText),words=tokens(label);
   // V2 returns structured municipal names, so Juazeiro must not match
   // Juazeiro do Norte. CNEFE already validates its explicit municipal scope.
   const structured=x.provider==='osm'&&typeof x.r.regionalMunicipality==='string';
   const actualCity=structured?norm(x.r.regionalMunicipality):x.provider==='ibge'&&scope?norm(cities.find(c=>c.code===scope)?.name):'';
   const knownCity=city&&(actualCity?actualCity===city:String(x.r.secondaryText??'').split('·').some(part=>norm(part)===city||norm(part).replace(/ (?:al|ba|ce|ma|pb|pe|pi|rn|se)$/,'')===city));
   const otherCity=Boolean(city&&actualCity&&actualCity!==city);
   const namedCity=city&&(' '+label+' ').includes(' '+city+' ');
   const meters=Number.isFinite(x.r.distanceMeters)?x.r.distanceMeters:Infinity;
   if(cityOnly){
    // A bare city query must not rank rural streets ahead of the named city.
    return [label===city&&!otherCity?0:namedCity&&!otherCity?1:knownCity?2:3,knownCity?0:otherCity?2:1,meters];
   }
   const missing=wanted.filter(t=>!words.includes(t)).length;
   const contextWords=tokens(context);
   const contextMatches=wanted.length>0&&wanted.every(t=>contextWords.includes(t));
   const exact=label===withoutCity||label===query?0:missing===0?1:missing<wanted.length||contextMatches?2:3;
   const locality=city?(knownCity?0:namedCity&&!otherCity?1:2):meters<=50000?0:1;
   // For explicitly named cities, relevance wins over distance to the user.
   // Never synthesize a POI or discard regional candidates.
   return [locality,exact,missing,meters];
  };
  rows.sort((a,b)=>{const x=rank(a),y=rank(b);for(let i=0;i<x.length;i++){if(x[i]!==y[i])return x[i]<y[i]?-1:1;}return a.provider==='osm'&&b.provider!=='osm'?-1:a.provider===b.provider?0:1});
  const selected=[];
  for(const {r,provider} of rows){
   // Explicit municipality is a hard guard for structured V2 candidates.
   // Keep legacy/unknown context visible with its existing confirmation warning.
   if(context.city&&provider==='osm'&&typeof r.regionalMunicipality==='string'&&r.regionalMunicipality.trim()&&norm(r.regionalMunicipality)!==city)continue;
   if(context.city&&provider==='osm'&&r.regionalUf&&r.regionalUf!==context.city.uf)continue;
   if(allowed.has(r.placeId))continue;
   allowed.set(r.placeId,{provider,scope});
   selected.push({...r,primaryText:friendlyPlaceLabel(r.primaryText),secondaryText:friendlyContext(r.secondaryText),fullText:friendlyPlaceLabel(r.primaryText)+' · '+friendlyContext(r.secondaryText)});
   if(selected.length>=20)break;
  }
  owner=initial;return selected;
 }
 async function selectPrediction(prediction){
  const item=allowed.get(prediction?.placeId),current=epoch,initial=owner;
  if(!item||!isIdentity(initial))throw Error('places_details_unavailable');
  if(!same(initial,await session())||current!==epoch)throw Error('places_cancelled');
  const d=await (item.provider==='osm'?regional.selectPrediction(prediction):cnefe.selectPrediction(prediction,item.scope));
  if(!same(initial,await session())||current!==epoch)throw Error('places_cancelled');
  if(d?.placeId!==prediction.placeId||d.eligibleForRide!==false||d.source!==(item.provider==='osm'?'osm_regional':'ibge_cnefe_street')||((item.provider==='ibge'||prediction.placeId.startsWith('osm:v2:'))&&d.requiresConfirmation!==true))throw Error('places_invalid_location');
  const label=friendlyPlaceLabel(d.label),subLabel=friendlyContext(d.subLabel);
  return {...d,label,subLabel,formattedAddress:[label,subLabel].filter(Boolean).join(' · '),name:label};
 }
 return {cancel,searchPredictions,selectPrediction};
}
