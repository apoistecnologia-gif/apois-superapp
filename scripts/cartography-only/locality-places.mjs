// Public approximate locality references. Never synthesize an exact street or a ride.
import {municipalityByCode,normalizeMunicipality,isRegionalCartographyUf} from './national-municipalities.mjs';
const ORIGIN='https://cartografia-hml.apoisbrasil.com.br';
const text=(s,n=300)=>typeof s==='string'&&s.length<=n&&!/[\p{C}]/u.test(s);
const identity=s=>s&&typeof s.account==='string'&&s.account.length>0&&typeof s.token==='string'&&s.token.length<=4096&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s.token);
const same=(a,b)=>identity(a)&&identity(b)&&a.account===b.account&&a.token===b.token;
const regional=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&p.lat>=-18.6&&p.lat<=-1&&p.lng>=-49&&p.lng<=-34.5;
const valid=r=>{
 if(!r||Object.keys(r).length!==12||!text(r.label)||!r.label.trim()||!text(r.city)||!text(r.category,120)||!r.category.trim()||!isRegionalCartographyUf(r.uf)||!regional(r)||r.precision!=='representative_point_only'||r.requires_confirmation!==true||r.eligible_for_ride!==false)return false;
 if(r.source==='IBGE_LOCALIDADES_2022'?!/^ibge:[0-9]{7,20}$/.test(r.id)||!r.municipality:r.source==='GeoNames'?!/^geonames:[1-9][0-9]{0,15}$/.test(r.id):true)return false;
 if(r.municipality==='')return r.city===''&&r.source==='GeoNames';
 const city=typeof r.municipality==='string'?municipalityByCode(r.municipality):null;
 return !!city&&city.uf===r.uf&&normalizeMunicipality(city.name)===normalizeMunicipality(r.city);
};
export function createLocalitySearchClient({origin,session,send=fetch}={}){
 if(origin!==ORIGIN||typeof session!=='function')throw Error('places_configuration_missing');
 return async(account,q,scope,limit,signal)=>{
  const initial=await session();if(!identity(initial)||initial.account!==account)throw Error('places_auth_required');
  if(!text(q,120)||q.trim().length<3||/\p{N}/u.test(q)||!Number.isInteger(limit)||limit<1||limit>20)throw Error('places_invalid_query');
  const url=new URL('/maps/v3/locality-search',ORIGIN);url.search=new URLSearchParams({q,limit:String(limit),...(scope?.uf?{uf:scope.uf}:{}),...(scope?.code?{municipality:scope.code}:{})});
  const controller=new AbortController(),cancel=()=>controller.abort();
  signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
  const timer=setTimeout(cancel,6500),ensure=()=>{if(controller.signal.aborted)throw Error(signal?.aborted?'places_cancelled':'places_timeout')};
  try{
   ensure();const res=await send(url.href,{method:'GET',headers:{authorization:'Bearer '+initial.token},signal:controller.signal,redirect:'error',credentials:'omit',cache:'no-store'});ensure();
   if(res.redirected||res.url&&res.url!==url.href)throw Error('places_invalid_response');
   if(res.status===401||res.status===403)throw Error('places_auth_required');
   if(res.status===429)throw Error('places_rate_limited');
   if(res.status!==200)throw Error('places_network_error');
   if(!/^application\/json(?:\s*;|$)/i.test(res.headers.get('content-type')??'')||!res.body)throw Error('places_invalid_response');
   const reader=res.body.getReader(),chunks=[];let total=0;
   try{for(;;){const {done,value}=await reader.read();ensure();if(done)break;total+=value.byteLength;if(total>65536)throw Error('places_invalid_response');chunks.push(value)}}finally{void reader.cancel().catch(()=>{});reader.releaseLock()}
   const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength}
   let data;try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{throw Error('places_invalid_response')}
   const after=await session();ensure();if(!same(initial,after))throw Error('places_cancelled');
   if(data?.source!=='APOIS_LOCALITY_REFERENCES_V1'||data.candidate!==true||!Array.isArray(data.rows)||data.rows.length>limit||!data.rows.every(r=>valid(r)&&(!scope?.uf||r.uf===scope.uf)&&(!scope?.code||r.municipality===scope.code)))throw Error('places_invalid_response');
   return data.rows;
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
 };
}
function meters(a,b){if(!regional(a)||!regional(b))return undefined;const rad=Math.PI/180,dlat=(a.lat-b.lat)*rad,dlng=(a.lng-b.lng)*rad,x=Math.sin(dlat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dlng/2)**2;return Math.round(12742000*Math.asin(Math.sqrt(Math.min(1,Math.max(0,x)))))}
const context=r=>[r.category,r.city||'Município não identificado',r.uf,r.source==='GeoNames'?'GeoNames':'IBGE', 'Ponto de referência aproximado'].join(' · ');
export function createLocalityPlacesCore({session,search,clock=Date.now}={}){
 let epoch=0,abort=null,owner=null,expires=0,selected=new Map();
 function cancel(){epoch++;abort?.abort();abort=null;owner=null;selected.clear();expires=0}
 return {cancel,
  async searchPredictions(q,scope,bias){
   cancel();const current=epoch,controller=new AbortController();abort=controller;
   const ensure=()=>{if(current!==epoch||controller.signal.aborted)throw Error('places_cancelled')};
   try{
    const before=await session();ensure();if(!identity(before))throw Error('places_auth_required');
    const rows=await search(before.account,q,scope,20,controller.signal);ensure();
    if(!Array.isArray(rows)||rows.length>20||!rows.every(r=>valid(r)&&(!scope?.uf||r.uf===scope.uf)&&(!scope?.code||r.municipality===scope.code)))throw Error('places_invalid_response');
    const after=await session();ensure();if(!same(before,after))throw Error('places_cancelled');
    owner=before;expires=clock()+120000;
    const result=[];
    for(const r of rows){if(selected.has(r.id))continue;selected.set(r.id,{...r});const d=meters(r,bias),secondaryText=context(r)+(d!==undefined?' · '+(d<1000?d+' m':(d/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' km')+' de você (linha reta)':'');result.push({placeId:r.id,primaryText:r.label,secondaryText,fullText:r.label+' · '+secondaryText,types:['geocode'],regionalMunicipality:r.city,regionalUf:r.uf,...(d!==undefined?{distanceMeters:d}:{})})}
    return result;
   }finally{if(current===epoch)abort=null}
  },
  async selectPrediction(p){
   const current=epoch,initial=owner,r=selected.get(p?.placeId);
   if(!r||!identity(initial)||clock()>=expires)throw Error('places_details_unavailable');
   const after=await session();if(current!==epoch||!same(initial,after)||clock()>=expires)throw Error('places_cancelled');
   const subLabel=context(r);
   return {placeId:r.id,label:r.label,subLabel,formattedAddress:r.label+' · '+subLabel,name:r.label,latitude:r.lat,longitude:r.lng,components:{...(r.city?{cidade:r.city}:{}),estado:r.uf},types:['geocode'],selectedAt:new Date(clock()).toISOString(),source:'apois_locality_reference',eligibleForRide:false,requiresConfirmation:true};
  }
 };
}
