// Candidate adapter for the existing PlacesService-shaped UI. No live
// transport, app registration, reverse-geocode fallback or ride authorization.
// A future authenticated transport must bind the explicit municipality server-side.
import {normalizeRegionalQuery} from './regional-places-core.mjs';
const CITIES=Object.freeze({'2611101':['Petrolina','PE'],'2918407':['Juazeiro','BA'],'2208007':['Picos','PI'],'2205003':['Itainópolis','PI']});
const clean=s=>typeof s==='string'?s.trim().replace(/\s+/g,' '):'';
const norm=s=>clean(s).normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
const region=r=>r&&Number.isFinite(r.lat)&&Number.isFinite(r.lng)&&r.lat>=-18.6&&r.lat<=-1&&r.lng>=-46.8&&r.lng<=-34.5;
const identity=s=>s&&typeof s.account==='string'&&s.account.length>0&&typeof s.token==='string'&&s.token.length>0;
const same=(a,b)=>identity(a)&&identity(b)&&a.account===b.account&&a.token===b.token;
const id=/^cnefe2022:street:[a-f0-9]{32}$/;
const numericStreet=q=>/^(?:rua|r\.?|avenida|av\.?|travessa|trav\.?|tv\.?|alameda|al\.?|estrada|rodovia|rod\.?|praca|ladeira) [0-9]{1,4}(?: de [a-z]+(?: [a-z]+)*)?$/.test(q.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR').trim().replace(/\s+/g,' '));
// Street type alone is not an address query. Avoid citywide arbitrary hits.
export function hasCnefeStreetQuery(value){
 const q=norm(normalizeRegionalQuery(value)).replace(/\.$/,'');
 return q.length>=3&&!/^(?:rua|r|avenida|av|travessa|trav|tv|alameda|al|estrada|rodovia|rod|praca|pça|ladeira)$/.test(q);
}
const validText=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\u0000-\u001f\u007f]/u.test(s);
const defaultRegistry=code=>CITIES[code]??null;
function valid(r,code,registry=defaultRegistry,global=false){
 if(!r||global&&(!/^[0-9]{7}$/.test(r.municipality_code??'')||code!==null&&r.municipality_code!==code))return false;
 const city=registry(global?r.municipality_code:code);
 return !!city&&region(r)&&id.test(r.id)&&r.source==='IBGE_CNEFE_2022'&&r.kind==='street_cluster'&&r.precision==='approximate_street_cluster_2022'&&r.candidate===true&&r.eligible_for_ride===false&&r.requires_confirmation===true&&
  ['indexed_search','recovered_street_name'].includes(r.match_type)&&validText(r.label,160)&&clean(r.label).length>0&&validText(r.locality,160)&&validText(r.postcode,8)&&(!r.postcode||/^\d{8}$/.test(r.postcode))&&norm(r.municipality)===norm(city[0])&&r.uf===city[1];
}
function distance(a,b){
 if(!region(a)||!region(b))return undefined;
 const rad=Math.PI/180,x=Math.sin((a.lat-b.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lng-b.lng)*rad/2)**2;
 return Math.round(12742000*Math.asin(Math.sqrt(Math.min(1,Math.max(0,x)))));
}
function context(r,meters){
 const locality=clean(r.locality);
 const parts=[locality?'Localidade: '+locality:'',clean(r.municipality)+' – '+r.uf,'Rua aproximada · IBGE 2022'];
 if(r.match_type==='recovered_street_name')parts.push('Nome sugerido');
 if(Number.isFinite(meters)&&meters>=10000)parts.push('Local distante — confira no mapa');
 if(Number.isFinite(meters))parts.push((meters<1000?meters+' m':(meters/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' km')+' de você (linha reta)');
 return parts.filter(Boolean).join(' · ');
}
export function cnefeSuggestions(rows,query,code,bias,registry=defaultRegistry,global=false){
 if(!(global&&code===null)&&!registry(code)||!Array.isArray(rows)||rows.length>20||!rows.every(r=>valid(r,code,registry,global)))throw Error('places_invalid_response');
 const seen=new Set(),q=norm(normalizeRegionalQuery(query));
 const rank=r=>norm(r.label)===q?0:r.match_type==='indexed_search'?1:2;
 return rows.map((r,i)=>({row:{...r},i,meters:distance(r,bias)}))
 // Stable exact-before-recovered ordering; bias only breaks otherwise equal matches.
 .sort((a,b)=>rank(a.row)-rank(b.row)||((a.meters??Infinity)<(b.meters??Infinity)?-1:(a.meters??Infinity)>(b.meters??Infinity)?1:a.i-b.i))
 .filter(x=>{if(seen.has(x.row.id))return false;seen.add(x.row.id);return true;})
 .map(({row,meters})=>({row,suggestion:{placeId:row.id,primaryText:clean(row.label),secondaryText:context(row,meters),fullText:clean(row.label)+' · '+context(row,meters),types:['geocode'],...(global?{regionalMunicipality:row.municipality,regionalUf:row.uf}:{}),...(meters!==undefined?{distanceMeters:meters}:{})}}));
}
export function cnefeDetails(row,code,now=new Date(),registry=defaultRegistry,global=false){
 if(!valid(row,code,registry,global))throw Error('places_invalid_location');
 const label=clean(row.label),subLabel=context(row);
 return {placeId:row.id,latitude:row.lat,longitude:row.lng,label,subLabel,formattedAddress:label+' · '+subLabel,name:label,components:{cidade:registry(global?row.municipality_code:code)[0],estado:registry(global?row.municipality_code:code)[1],...(clean(row.locality)?{bairro:clean(row.locality)}:{})},types:['geocode'],selectedAt:now.toISOString(),source:'ibge_cnefe_street',eligibleForRide:false,requiresConfirmation:true};
}
export function createCnefePlacesCore({session,search,clock=Date.now,registry=defaultRegistry,global=false}){
 let epoch=0,active=null,owner=null,scope=null,expires=0,rows=new Map();
 function cancel(){epoch++;active?.abort();active=null;owner=null;scope=null;expires=0;rows.clear();}
 return {cancel,
 async searchPredictions(query,municipality,bias){
  cancel();if(!(global&&municipality===null)&&!registry(municipality))throw Error('places_municipality_required');
  const q=normalizeRegionalQuery(query);if(!hasCnefeStreetQuery(q))return [];if(q.length>120)throw Error('places_invalid_query');
  // Official numeric street names and exact CEP only, never house numbers.
  if(/\d/.test(q)&&!/^\d{5}-?\d{3}$/.test(q)&&(!municipality||!numericStreet(q)))return [];
  const current=epoch,controller=new AbortController();active=controller;
  const ensure=()=>{if(current!==epoch||controller.signal.aborted)throw Error('places_cancelled');};
  try{
   const initial=await session();ensure();if(!identity(initial))throw Error('places_configuration_missing');
   const result=await search(initial.account,q,municipality,20,controller.signal,bias);ensure();
   const after=await session();ensure();if(!same(initial,after))throw Error('places_cancelled');
   const items=cnefeSuggestions(result,q,municipality,bias,registry,global);
   owner=initial;scope=municipality;expires=clock()+120000;rows=new Map(items.map(x=>[x.row.id,x.row]));
   return items.map(x=>x.suggestion);
  }finally{if(current===epoch)active=null;}
 },
 async selectPrediction(prediction,municipality){
  const current=epoch,initial=owner,code=scope,row=rows.get(prediction?.placeId);
  if(!row||code!==municipality||!identity(initial)||clock()>=expires)throw Error('places_details_unavailable');
  const before=await session();if(current!==epoch||!same(before,initial)||clock()>=expires)throw Error('places_cancelled');
  const details=cnefeDetails(row,code,new Date(clock()),registry,global);
  const after=await session();if(current!==epoch||!same(after,initial)||clock()>=expires)throw Error('places_cancelled');
  return details;
 }};
}
