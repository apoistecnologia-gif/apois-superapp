// HML combined search: retain each provider's own selection and session guards.
const cities=Object.freeze([
 {code:'2611101',name:'Petrolina',lat:-9.3891,lng:-40.5031},
 {code:'2918407',name:'Juazeiro',lat:-9.4167,lng:-40.5033},
 {code:'2208007',name:'Picos',lat:-7.0769,lng:-41.4667},
 {code:'2205003',name:'Itainópolis',lat:-7.446,lng:-41.478}
]);
const norm=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const dist=(a,b)=>Math.hypot((a.lat-b.lat)*111.32,(a.lng-b.lng)*111.32*Math.cos(b.lat*Math.PI/180));
// An explicitly named municipality is a scope, not a street-name token.
// Only consume a trailing municipality; preserve internal names and CEP punctuation.
function searchContext(query,bias){
 const raw=String(query??'').normalize('NFC').trim(),q=norm(raw);
 const named=cities.filter(c=>(' '+q+' ').includes(' '+norm(c.name)+' '));
 for(const c of cities){
  const name=c.name==='Itainópolis'?'Itain[oó]polis':c.name;
  const match=raw.match(new RegExp('(?:^|[\\s,;–—-])'+name+'(?:\\s*[,;–—-]?\\s*(PE|BA|PI))?\\s*[,.;]?\\s*export function friendlyPlaceLabel(label){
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
const validId=(r,provider)=>typeof r?.placeId==='string'&&(provider==='osm'?/^osm:node:[1-9][0-9]{0,23}$/:/^cnefe2022:street:[a-f0-9]{32}$/).test(r.placeId);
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
  if(scope&&context.streetQuery.trim().length>=3)jobs.push({provider:'ibge',promise:cnefe.searchPredictions(context.streetQuery,scope,bias)});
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
  const tokens=value=>norm(value).split(' ').filter(t=>t&&!['de','da','do','das','dos','em','no','na','pi','pe','ba'].includes(t))
    .map(t=>/^rodoviari[ao]s?$/.test(t)?'rodoviaria':t);
  const wanted=tokens(withoutCity),cityOnly=Boolean(city&&!wanted.length);
  const rank=x=>{
   const label=norm(x.r.primaryText),context=norm(x.r.secondaryText),words=tokens(label);
   const knownCity=city&&(' '+context+' ').includes(' '+city+' ');
   const namedCity=city&&(' '+label+' ').includes(' '+city+' ');
   const meters=Number.isFinite(x.r.distanceMeters)?x.r.distanceMeters:Infinity;
   if(cityOnly){
    // A bare city query must not rank rural streets ahead of the named city.
    return [label===city?0:namedCity?1:knownCity?2:3,knownCity?0:1,meters];
   }
   const missing=wanted.filter(t=>!words.includes(t)).length;
   const contextWords=tokens(context);
   const contextMatches=wanted.length>0&&wanted.every(t=>contextWords.includes(t));
   const exact=label===withoutCity||label===query?0:missing===0?1:missing<wanted.length||contextMatches?2:3;
   const locality=city?(knownCity?0:namedCity?1:2):meters<=50000?0:1;
   // For explicitly named cities, relevance wins over distance to the user.
   // Never synthesize a POI or discard regional candidates.
   return [locality,exact,missing,meters];
  };
  rows.sort((a,b)=>{const x=rank(a),y=rank(b);for(let i=0;i<x.length;i++){if(x[i]!==y[i])return x[i]<y[i]?-1:1;}return a.provider==='osm'&&b.provider!=='osm'?-1:a.provider===b.provider?0:1});
  const selected=[];
  for(const {r,provider} of rows){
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
  if(d?.placeId!==prediction.placeId||d.eligibleForRide!==false||d.source!==(item.provider==='osm'?'osm_regional':'ibge_cnefe_street')||(item.provider==='ibge'&&d.requiresConfirmation!==true))throw Error('places_invalid_location');
  const label=friendlyPlaceLabel(d.label),subLabel=friendlyContext(d.subLabel);
  return {...d,label,subLabel,formattedAddress:[label,subLabel].filter(Boolean).join(' · '),name:label};
 }
 return {cancel,searchPredictions,selectPrediction};
}
,'iu'));
  if(!match)continue;
  const street=raw.slice(0,match.index).replace(/[\s,;–—-]+$/u,'').trim();
  const uf=({'2611101':'PE','2918407':'BA','2208007':'PI','2205003':'PI'})[c.code];
  if(match[1]&&match[1].toUpperCase()!==uf)return {city:null,scope:null,streetQuery:raw};
  // "Rua Picos" may be the actual street name, not a city qualifier.
  if(/^(?:rua|r|avenida|av|travessa|trav|tv|alameda|al|estrada|rodovia|rod|praca|ladeira)$/u.test(norm(street))&&!/[;,–—-]/u.test(match[0][0]))break;
  if(named.length>1&&!/[,;–—-]\s*$/u.test(raw.slice(0,match.index+1)))return {city:null,scope:null,streetQuery:raw};
  return {city:c,scope:c.code,streetQuery:street};
 }
 // GPS proximity is a heuristic, not proof of municipal boundaries.
 // A close tie (notably Petrolina/Juazeiro) is insufficient to choose a city.
 if(named.length>1||!bias||!Number.isFinite(bias.lat)||!Number.isFinite(bias.lng)||Math.abs(bias.lat)>90||Math.abs(bias.lng)>180)return {city:null,scope:null,streetQuery:raw};
 const [best,next]=cities.map(c=>({c,km:dist(c,bias)})).sort((a,b)=>a.km-b.km);
 return {city:null,scope:best&&best.km<=40&&next.km-best.km>=2?best.c.code:null,streetQuery:raw};
}
export function inferSearchScope(query,bias){return searchContext(query,bias).scope;}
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
const validId=(r,provider)=>typeof r?.placeId==='string'&&(provider==='osm'?/^osm:node:[1-9][0-9]{0,23}$/:/^cnefe2022:street:[a-f0-9]{32}$/).test(r.placeId);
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
  const scope=enabled&&cnefe?inferSearchScope(q,bias):null;
  const jobs=[{provider:'osm',promise:regional.searchPredictions(q,bias)}];
  if(scope)jobs.push({provider:'ibge',promise:cnefe.searchPredictions(q,scope,bias)});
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
  const explicit=cities.find(c=>(' '+query+' ').includes(' '+norm(c.name)+' '));
  const city=explicit?norm(explicit.name):'';
  const withoutCity=city?(' '+query+' ').replace(' '+city+' ',' ').trim():query;
  const tokens=value=>norm(value).split(' ').filter(t=>t&&!['de','da','do','das','dos','em','no','na','pi','pe','ba'].includes(t))
    .map(t=>/^rodoviari[ao]s?$/.test(t)?'rodoviaria':t);
  const wanted=tokens(withoutCity),cityOnly=Boolean(city&&!wanted.length);
  const rank=x=>{
   const label=norm(x.r.primaryText),context=norm(x.r.secondaryText),words=tokens(label);
   const knownCity=city&&(' '+context+' ').includes(' '+city+' ');
   const namedCity=city&&(' '+label+' ').includes(' '+city+' ');
   const meters=Number.isFinite(x.r.distanceMeters)?x.r.distanceMeters:Infinity;
   if(cityOnly){
    // A bare city query must not rank rural streets ahead of the named city.
    return [label===city?0:namedCity?1:knownCity?2:3,knownCity?0:1,meters];
   }
   const missing=wanted.filter(t=>!words.includes(t)).length;
   const contextWords=tokens(context);
   const contextMatches=wanted.length>0&&wanted.every(t=>contextWords.includes(t));
   const exact=label===withoutCity||label===query?0:missing===0?1:missing<wanted.length||contextMatches?2:3;
   const locality=city?(knownCity?0:namedCity?1:2):meters<=50000?0:1;
   // For explicitly named cities, relevance wins over distance to the user.
   // Never synthesize a POI or discard regional candidates.
   return [locality,exact,missing,meters];
  };
  rows.sort((a,b)=>{const x=rank(a),y=rank(b);for(let i=0;i<x.length;i++){if(x[i]!==y[i])return x[i]<y[i]?-1:1;}return a.provider==='osm'&&b.provider!=='osm'?-1:a.provider===b.provider?0:1});
  const selected=[];
  for(const {r,provider} of rows){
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
  if(d?.placeId!==prediction.placeId||d.eligibleForRide!==false||d.source!==(item.provider==='osm'?'osm_regional':'ibge_cnefe_street')||(item.provider==='ibge'&&d.requiresConfirmation!==true))throw Error('places_invalid_location');
  const label=friendlyPlaceLabel(d.label),subLabel=friendlyContext(d.subLabel);
  return {...d,label,subLabel,formattedAddress:[label,subLabel].filter(Boolean).join(' · '),name:label};
 }
 return {cancel,searchPredictions,selectPrediction};
}
