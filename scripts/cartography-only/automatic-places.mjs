import {resolveMunicipalityQuery,isRegionalCartographyUf} from './national-municipalities.mjs';
// HML combined search: retain each provider's own selection and session guards.
const cities=Object.freeze([
 {code:'2611101',uf:'PE',name:'Petrolina',lat:-9.3891,lng:-40.5031},
 {code:'2918407',uf:'BA',name:'Juazeiro',lat:-9.4167,lng:-40.5033},
 {code:'2208007',uf:'PI',name:'Picos',lat:-7.0769,lng:-41.4667},
 {code:'2205003',uf:'PI',name:'Itainópolis',lat:-7.446,lng:-41.478}
]);
const norm=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const dist=(a,b)=>Math.hypot((a.lat-b.lat)*111.32,(a.lng-b.lng)*111.32*Math.cos(b.lat*Math.PI/180));
// An explicitly named municipality is a scope, not a street-name token.
// Only consume a trailing municipality; preserve internal names and CEP punctuation.
function searchContext(query,bias){
 // A postal code after the city must not conceal that explicit municipality.
 const postal=String(query??'').trim().match(/(?:[,;\s]+)(?:CEP\s*:?\s*([0-9]{5}-?[0-9]{3})|([0-9]{5}-[0-9]{3}))$/iu);
 const withoutPostal=postal?String(query).trim().slice(0,postal.index).trim():null;
 const explicit=withoutPostal?resolveMunicipalityQuery(withoutPostal):null;
 const context=explicit?.city?{...explicit,streetQuery:explicit.streetQuery+' CEP '+(postal[1]??postal[2])}:resolveMunicipalityQuery(query);
 if(context.city){
  const covered=cities.find(c=>c.code===context.city.code);
  return {city:context.city,scope:covered?.code??null,streetQuery:context.streetQuery};
 }
 if(context.blockLocal||!bias||!Number.isFinite(bias.lat)||!Number.isFinite(bias.lng)||Math.abs(bias.lat)>90||Math.abs(bias.lng)>180)return {city:null,scope:null,streetQuery:context.streetQuery};
 const [best,next]=cities.map(c=>({c,km:dist(c,bias)})).sort((a,b)=>a.km-b.km);
 return {city:null,scope:best&&best.km<=40&&next.km-best.km>=2?best.c.code:null,streetQuery:context.streetQuery};
}
export function inferSearchScope(query,bias){return searchContext(query,bias).scope;}
// Explicit POI terms are not street names. Preserve street-prefixed queries
// ("Rua Hospital", "Avenida Rodoviária") and ambiguous names.
function isExplicitPoiQuery(query){
 const q=norm(query);
 if(/^(?:rua|r|avenida|av|travessa|trav|tv|alameda|al|estrada|rodovia|rod|praca|ladeira|bairro|vila|povoado|sitio)\b/u.test(q))return false;
 // Named malls and rural services are POIs, not CNEFE street lookups.
 // Protect explicit street/locality prefixes rather than guessing a house number.
 return /^(?:rodoviaria|terminal rodoviari[oa]|hospital|farmacia|drogaria|supermercado|mercadinho|restaurante|escola|clinica|posto|hotel|ubs|unidade basica de saude|shopping)(?:\s|$)/u.test(q)||
  /(?:^|\s)shopping(?:\s|$)/u.test(q);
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
 return String(value??'').split('·').map(s=>s.trim()).filter(Boolean).map(s=>{
  if(s==='IBGE 2022')return '';
  if(/^Rua aproximada$/i.test(s)||/^Localização aproximada\s*[—–-]\s*confirme no mapa$/i.test(s))return 'Trecho da via';
  if(/^município não identificado$/i.test(s))return 'Município não identificado';
  return s.replace(/Localidade OSM|Endereço OSM/g,m=>m.replace(' OSM','')).replace(/^Localidade:\s*(.+)$/u,(_,x)=>friendlyPlaceLabel(x.trim()));
 }).filter(Boolean).join(' · ');
}
export function visualVehiclePosition(key){
 return ({carro:'0%',carros:'0%',moto:'25%',motos:'25%',fretes:'50%',guincho:'75%',envios:'100%'})[String(key).toLowerCase()]??null;
}
const isIdentity=s=>s&&typeof s.account==='string'&&typeof s.token==='string'&&s.account&&s.token;
const same=(a,b)=>isIdentity(a)&&isIdentity(b)&&a.account===b.account&&a.token===b.token;
const validId=(r,provider)=>typeof r?.placeId==='string'&&(provider==='osm'?/^(?:osm:node:[1-9][0-9]{0,23}|osm:v2:(?:node|way|relation):[1-9][0-9]{0,23}:(?:place|address|street|poi))$/:provider==='locality'?/^(?:ibge:[0-9]{7,20}|geonames:[1-9][0-9]{0,15})$/:/^cnefe2022:street:[a-f0-9]{32}$/).test(r.placeId);
const errorCode=e=>e?.message??'';
const roadPrefix=/^(rua|r|avenida|av|travessa|trav|tv|alameda|al|estrada|rodovia|rod|praca|ladeira)(?: |$)/u;
const roadKind=t=>({r:'rua',av:'avenida',trav:'travessa',tv:'travessa',al:'alameda',rod:'rodovia'})[t]??t;
function nameParts(value){
 const normalized=norm(value),prefix=normalized.match(roadPrefix);
 return {kind:prefix?roadKind(prefix[1]):null,name:prefix?normalized.slice(prefix[0].length).trim():normalized};
}
function streetMatch(query,label){
 const q=nameParts(query),l=nameParts(label);
 if(!q.name||!l.name||q.kind&&l.kind&&q.kind!==l.kind)return 3;
 const qc=q.name.replaceAll(' ',''),lc=l.name.replaceAll(' ','');
 // Adjacent tokens may share a boundary letter: Raul Lins -> Raulins.
 const joined=name=>name.split(' ').reduce((a,w)=>a&&a.at(-1)===w[0]?a+w.slice(1):a+w,'');
 if(qc===lc||qc===joined(l.name)||lc===joined(q.name))return 0;
 if(qc.length>=5&&lc.startsWith(qc))return 1;
 const qw=q.name.split(' '),lw=l.name.split(' ');
 if(qw.length>=2&&qc.length>=5&&qw.every((w,i)=>lw[i]===w||i===qw.length-1&&lw[i]?.startsWith(w)))return 1;
 return 3;
}
const recoveredStreet=r=>String(r.secondaryText??'').split('·').some(part=>norm(part)==='nome sugerido');
export function createAutomaticPlacesCoordinator({regional,cnefe,cnefeForScope,locality,exact,globalCnefe=false,enabled=false,session}){
 if(typeof session!=='function')throw Error('places_configuration_missing');
 let epoch=0,owner=null,allowed=new Map(),fallbackCores=new Map();
 function cancel(){epoch++;owner=null;allowed.clear();regional.cancel();cnefe?.cancel();locality?.cancel();exact?.cancel();for(const core of fallbackCores.values())core.cancel();fallbackCores.clear();}
 async function searchPredictions(q,bias){
  cancel();const current=epoch;
  if(typeof q!=='string'||q.trim().length<3)return [];
  const initial=await session();
  if(current!==epoch)throw Error('places_cancelled');
  if(!isIdentity(initial))throw Error('places_configuration_missing');
  const context=searchContext(q,bias),scope=enabled&&cnefe?(globalCnefe?context.city?.code??null:context.scope):null;
  // The authenticated national provider can return an address even outside
  // regional routing coverage. Never call regional providers in that case.
  const outsideRegional=!!context.city&&!isRegionalCartographyUf(context.city.uf);
  // Exact, unique numbered matches precede approximate street clusters.
  // National address coverage is independent of installed routing coverage.
  const exactScope=context.city?.code??context.scope;
  if(exact&&exactScope){
   try{
    const matches=await exact.searchPredictions(context.streetQuery,exactScope,bias);
    if(current!==epoch||!same(initial,await session()))throw Error('places_cancelled');
    if(!Array.isArray(matches)||matches.length>5||!matches.every(r=>typeof r.placeId==='string'&&/^cnefe2022:address:[0-9]{7}:[0-9]+:[0-4]$/.test(r.placeId)&&r.placeId.split(':')[2]===exactScope))throw Error('places_invalid_response');
    if(matches.length){for(const r of matches)allowed.set(r.placeId,{provider:'exact',scope:exactScope,core:exact});owner=initial;return matches;}
   }catch(e){if(/cancelled|auth_required|invalid_response/.test(errorCode(e)))throw e;}
  }
  if(outsideRegional)return [];
  const jobs=[{provider:'osm',promise:regional.searchPredictions(q,bias)}];
  const globalQuery=globalCnefe&&enabled&&cnefe&&(context.city||!resolveMunicipalityQuery(q).blockLocal);
  if((scope||globalQuery)&&!isExplicitPoiQuery(context.streetQuery)&&context.streetQuery.trim().length>=3)jobs.push({provider:'ibge',promise:cnefe.searchPredictions(context.streetQuery,scope,bias)});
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
   rows.push(...res.value.map(r=>({r,provider,scope:provider==='ibge'?scope:null,core:provider==='ibge'?cnefe:regional})));
  }
  // Bounded transitional fan-out over the four installed indexes only.
  // Never broaden explicit municipalities, POIs or numbered addresses.
  // A nonempty list is insufficient: it needs a matching name.
  const explicit=resolveMunicipalityQuery(q);
  const street=norm(context.streetQuery);
  const namedStreet=nameParts(street).name.replaceAll(' ','').length>=5&&!/\p{N}/u.test(street)&&!isExplicitPoiQuery(street);
  const relevance=x=>streetMatch(street,x.r.primaryText);
  // Independent locality provider: do not consume search quota for POIs or named roads.
  const localityQuery=context.streetQuery.trim()||context.city?.name||'';
  const localityNamed=/^(?:riacho|rio|lago|lagoa|nascente|reservatorio|acude|povoado|lugarejo|comunidade|quilombo|sitio|fazenda|aldeia|vila)\b/u.test(norm(localityQuery));
  if(locality&&(context.city||!explicit.blockLocal)&&localityQuery.length>=3&&!/\p{N}/u.test(localityQuery)&&!roadPrefix.test(norm(localityQuery))&&!isExplicitPoiQuery(localityQuery)&&(localityNamed||!rows.some(x=>streetMatch(localityQuery,x.r.primaryText)<3))){
   try{
    const refs=await locality.searchPredictions(localityQuery,context.city?{code:context.city.code,uf:context.city.uf}:null,bias);
    if(current!==epoch||!same(initial,await session()))throw Error('places_cancelled');
    if(!Array.isArray(refs)||refs.length>20||!refs.every(r=>validId(r,'locality')))throw Error('places_invalid_response');
    for(const r of refs)rows.push({r,provider:'locality',scope:null,core:locality});
   }catch(e){if(/cancelled|auth_required|session_changed|configuration_missing|invalid_response/.test(errorCode(e)))throw e;errors.push(e)}
  }
  if(!rows.length&&errors.length)throw errors[0];
  const broaden=Boolean(!globalCnefe&&!errors.length&&enabled&&cnefeForScope&&!explicit.city&&!explicit.blockLocal&&namedStreet&&!rows.some(x=>relevance(x)<3));
  if(broaden){
   const candidates=cities.filter(c=>c.code!==scope);
   const requests=candidates.map(city=>{
    const core=cnefeForScope(city.code);fallbackCores.set(city.code,core);
    return {city,core,promise:Promise.resolve().then(()=>core.searchPredictions(context.streetQuery,city.code,bias))};
   });
   const found=await Promise.allSettled(requests.map(x=>x.promise));
   if(current!==epoch||!same(initial,await session()))throw Error('places_cancelled');
   for(const [i,res] of found.entries()){
    const {city,core}=requests[i];
    if(res.status==='rejected'){
     if(/cancelled|auth_required|session_changed|configuration_missing|invalid_response/.test(errorCode(res.reason)))throw res.reason;
     errors.push(res.reason);continue;
    }
    if(!Array.isArray(res.value)||res.value.length>20||!res.value.every(r=>validId(r,'ibge')))throw Error('places_invalid_response');
    for(const r of res.value){
     if(streetMatch(street,r.primaryText)<3||recoveredStreet(r))rows.push({r,provider:'ibge',scope:city.code,core});
    }
   }
   if(!rows.length&&errors.length)throw errors[0];
  }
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
   const structured=typeof x.r.regionalMunicipality==='string';
   const actualCity=structured?norm(x.r.regionalMunicipality):x.provider==='ibge'&&x.scope?norm(cities.find(c=>c.code===x.scope)?.name):'';
   const knownCity=city&&(actualCity?actualCity===city:String(x.r.secondaryText??'').split('·').some(part=>norm(part)===city||norm(part).replace(/ (?:al|ba|ce|ma|pb|pe|pi|rn|se)$/,'')===city));
   const otherCity=Boolean(city&&actualCity&&actualCity!==city);
   const namedCity=city&&(' '+label+' ').includes(' '+city+' ');
   const meters=Number.isFinite(x.r.distanceMeters)?x.r.distanceMeters:Infinity;
   if(cityOnly){
    // A bare city query must not rank rural streets ahead of the named city.
    return [label===city&&!otherCity?0:namedCity&&!otherCity?1:knownCity?2:3,knownCity?0:otherCity?2:1,meters];
   }
   const matchesToken=(wordList,t,index)=>wordList.includes(t)||(index===wanted.length-1&&/^\p{L}{3,}$/u.test(t)&&wordList.some(w=>w.startsWith(t)));
   const missing=wanted.filter((t,i)=>!matchesToken(words,t,i)).length;
   const contextWords=tokens(context);
   const contextMatches=wanted.length>0&&wanted.every((t,i)=>matchesToken(contextWords,t,i));
   // The validated CNEFE core emits this standalone marker only for recovered names.
   // Keep exact lexical matches first; never promote numeric or unscoped guesses.
   const recovered=x.provider==='ibge'&&(x.scope!==null||globalCnefe)&&wanted.length>0&&!/\p{N}/u.test(withoutCity)&&String(x.r.secondaryText??'').split('·').some(part=>norm(part)==='nome sugerido');
   const exact=label===withoutCity||label===query?0:missing===0?1:recovered?1.5:missing<wanted.length||contextMatches?2:3;
   const locality=city?(knownCity?0:namedCity&&!otherCity?1:2):meters<=50000?0:1;
   // For explicitly named cities, relevance wins over distance to the user.
   // Never synthesize a POI or discard regional candidates.
   // When broadening, lexical evidence outranks proximity; equal names remain local-first.
   const evidence=relevance(x)<3?relevance(x):recovered?2:3;
   return broaden||globalCnefe&&!city&&namedStreet?[evidence,locality,exact,missing,meters]:[locality,exact,missing,meters];
  };
  rows.sort((a,b)=>{const x=rank(a),y=rank(b);for(let i=0;i<x.length;i++){if(x[i]!==y[i])return x[i]<y[i]?-1:1;}return a.provider==='osm'&&b.provider!=='osm'?-1:a.provider===b.provider?0:1});
  const selected=[];
  for(const {r,provider,scope:rowScope,core} of rows){
   // Explicit municipality is a hard guard for structured V2 candidates.
   // Keep legacy/unknown context visible with its existing confirmation warning.
   if(context.city&&provider==='osm'&&typeof r.regionalMunicipality==='string'&&r.regionalMunicipality.trim()&&norm(r.regionalMunicipality)!==city)continue;
   if(context.city&&provider==='osm'&&r.regionalUf&&r.regionalUf!==context.city.uf)continue;
   if(allowed.has(r.placeId))continue;
   allowed.set(r.placeId,{provider,scope:rowScope,core});
   const primaryText=friendlyPlaceLabel(r.primaryText),secondaryText=friendlyContext(r.secondaryText);
   selected.push({...r,primaryText,secondaryText,fullText:[primaryText,secondaryText].filter(Boolean).join(' · ')});
   if(selected.length>=20)break;
  }
  owner=initial;return selected;
 }
 async function selectPrediction(prediction){
  const item=allowed.get(prediction?.placeId),current=epoch,initial=owner;
  if(!item||!isIdentity(initial))throw Error('places_details_unavailable');
  if(!same(initial,await session())||current!==epoch)throw Error('places_cancelled');
  const d=await (item.provider==='osm'?regional.selectPrediction(prediction):item.provider==='locality'?locality.selectPrediction(prediction):item.core.selectPrediction(prediction,item.scope));
  if(!same(initial,await session())||current!==epoch)throw Error('places_cancelled');
  if(item.provider==='exact'){
   if(d?.placeId!==prediction.placeId||d.source!=='ibge_cnefe_address'||d.eligibleForRide!==false||typeof d.requiresConfirmation!=='boolean')throw Error('places_invalid_location');
   return d;
  }
  if(d?.placeId!==prediction.placeId||d.eligibleForRide!==false||d.source!==(item.provider==='osm'?'osm_regional':item.provider==='locality'?'apois_locality_reference':'ibge_cnefe_street')||((item.provider!=='osm'||prediction.placeId.startsWith('osm:v2:'))&&d.requiresConfirmation!==true))throw Error('places_invalid_location');
  const label=friendlyPlaceLabel(d.label),subLabel=friendlyContext(d.subLabel);
  return {...d,label,subLabel,formattedAddress:[label,subLabel].filter(Boolean).join(' · '),name:label};
 }
 return {cancel,searchPredictions,selectPrediction};
}

// UI-only pickup status; never grants ride eligibility or substitutes a coordinate.
export function searchPickupDisplay(label,position,loading,error){
 const valid=position&&Number.isFinite(position.latitude)&&Number.isFinite(position.longitude)&&Math.abs(position.latitude)<=90&&Math.abs(position.longitude)<=180;
 if(valid&&typeof label==='string'&&label.trim())return label.trim();
 if(valid)return 'Localização disponível — endereço não identificado';
 if(loading&&!error)return 'Buscando sua localização...';
 return 'Localização indisponível';
}
