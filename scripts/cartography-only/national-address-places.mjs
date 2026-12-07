// Exact address lookup: national identities, no guessed number or road access.
import {municipalityByCode,normalizeMunicipality} from './national-municipalities.mjs';
const ORIGIN='https://cartografia-hml.apoisbrasil.com.br';
const norm=s=>normalizeMunicipality(s);
const prefix=/^(?:rua|r|avenida|av|travessa|trav|tv|alameda|al|estrada|rodovia|rod|praca|ladeira)$/u;
const key=s=>{const words=norm(s).split(' ');words[0]=({r:'rua',av:'avenida',trav:'travessa',tv:'travessa',al:'alameda',rod:'rodovia'})[words[0]]??words[0];return words.join(' ');};
export function parseNumberedAddress(value){
 if(typeof value!=='string'||value.length>160)return null;
 let q=value.trim(),postcode;
 // A hyphenated or explicitly labelled CEP is not a house number.
 // Bare eight-digit suffix without a CEP marker is ambiguous; decline it.
 const postal=q.match(/(?:[,;\s]+)(?:CEP\s*:?\s*([0-9]{5}-?[0-9]{3})|([0-9]{5}-[0-9]{3}))$/iu);
 if(postal){postcode=(postal[1]??postal[2]).replace('-','');if(postcode==='00000000')return null;q=q.slice(0,postal.index).trim();}
 else if(/(?:^|[,;\s])(?:[0-9]{8}|CEP\s*:?\s*\S*)$/iu.test(q))return null;
 const m=q.match(/^(.+?)(?:\s*,\s*|\s+(?:n[º°o.]?\s*)?)([0-9]{1,8}[A-Za-z]?)$/iu);
 if(!m)return null;
 const street=m[1].trim().replace(/[,;\s]+$/u,''),words=norm(street).split(' ');
 if(street.length<3||prefix.test(norm(street))||words.length===1&&!q.includes(',')||/^(?:br|[a-z]{2})$/i.test(street)||!/\p{L}/u.test(street))return null;
 const n=m[2].match(/^([0-9]+)([A-Za-z]?)$/);if(!n||Number(n[1])===0)return null;
 return {street,number:String(Number(n[1]))+n[2].toUpperCase(),...(postcode?{postcode}:{})};
}
const same=(a,b)=>a&&b&&a.account===b.account&&a.token===b.token;
const validSession=s=>s&&typeof s.account==='string'&&s.account&&typeof s.token==='string'&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s.token);
function approximateStreet(a,b){
 const aw=a.split(' '),bw=b.split(' '),types=new Set(['rua','avenida','travessa','alameda','rodovia','estrada','praca','ladeira']);
 if(aw.length<2||bw.length<2||aw[0]!==bw[0]||!types.has(aw[0])||JSON.stringify(a.match(/[0-9]+/g))!==JSON.stringify(b.match(/[0-9]+/g)))return false;
 a=Array.from(aw.slice(1).join(' '));b=Array.from(bw.slice(1).join(' '));
 if(Math.min(a.length,b.length)<5||Math.max(a.length,b.length)>120||a.join('')===b.join(''))return false;
 const limit=Math.min(a.length,b.length)<12?1:2;if(Math.abs(a.length-b.length)>limit)return false;
 let pp=null,p=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){const c=[i];for(let k=1;k<=b.length;k++){let n=Math.min(p[k]+1,c[k-1]+1,p[k-1]+Number(a[i-1]!==b[k-1]));if(i>1&&k>1&&a[i-1]===b[k-2]&&a[i-2]===b[k-1])n=Math.min(n,pp[k-2]+1);c.push(n)}pp=p;p=c;}
 return p[b.length]<=limit;
}
function validRow(row,q,city,one,approximate){
 return row&&row.source==='IBGE_CNEFE_2022'&&row.kind==='address_point'&&row.precision==='original_census_coordinate_2022'&&typeof row.street==='string'&&(key(row.street)===key(q.street)||approximate&&approximateStreet(key(q.street),key(row.street)))&&row.number===q.number&&row.municipality_code===city.code&&row.uf===city.uf&&norm(row.municipality)===norm(city.name)&&typeof row.locality==='string'&&row.locality.length<=160&&typeof row.postcode==='string'&&/^(?:[0-9]{8})?$/.test(row.postcode)&&(q.postcode===undefined||row.postcode===q.postcode)&&Number.isFinite(row.lat)&&row.lat>=-34&&row.lat<=6&&Number.isFinite(row.lng)&&row.lng>=-74&&row.lng<=-28&&row.requires_confirmation===!(one&&key(row.street)===key(q.street))&&row.eligible_for_direct_selection===(one&&key(row.street)===key(q.street));
}
export function createNationalAddressPlaces({session,send=fetch,clock=Date.now}){
 let epoch=0,controller=null,owner=null,scope=null,expires=0,selected=new Map();
 function cancel(){epoch++;controller?.abort();controller=null;owner=null;scope=null;expires=0;selected.clear();}
 async function searchPredictions(query,municipality){
  cancel();const parsed=parseNumberedAddress(query),city=municipalityByCode(municipality);
  if(!parsed||!city)return [];
  const current=epoch,ctrl=new AbortController();controller=ctrl;
  const timer=setTimeout(()=>ctrl.abort(),4500),ensure=()=>{if(current!==epoch||ctrl.signal.aborted)throw Error('places_cancelled');};
  try{
   const initial=await session();ensure();if(!validSession(initial))throw Error('places_auth_required');
   async function fetchAddress(approximate){
   const res=await send(ORIGIN+'/maps/v3/address-point',{method:'POST',headers:{authorization:'Bearer '+initial.token,'content-type':'application/json',accept:'application/json'},body:JSON.stringify({...parsed,municipality:city.code,...(approximate?{allow_approximate:true}:{})}),signal:ctrl.signal,redirect:'error',credentials:'omit',cache:'no-store'});
   ensure();
   if(res.status===401||res.status===403)throw Error('places_auth_required');
   if(res.status!==200||res.redirected||res.url&&res.url!==ORIGIN+'/maps/v3/address-point')return null;
   if(!/^application\/json(?:\s*;|$)/i.test(res.headers.get('content-type')??''))throw Error('places_invalid_response');
   const reader=res.body?.getReader();if(!reader)throw Error('places_invalid_response');
   const chunks=[];let size=0;
   try{for(;;){const {done,value}=await reader.read();ensure();if(done)break;if((size+=value.byteLength)>32768)throw Error('places_invalid_response');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
   const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
   let data;try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('places_invalid_response');}
   if(!same(initial,await session()))throw Error('places_cancelled');ensure();
   if(data?.source!=='IBGE_CNEFE_2022'||!['found','not_found','not_indexed'].includes(data.status)||!Array.isArray(data.rows)||data.rows.length>5||(data.status==='found')!==(data.rows.length>0)||!data.rows.every(r=>validRow(r,parsed,city,data.rows.length===1,approximate))||new Set(data.rows.map(r=>key(r.street))).size>1)throw Error('places_invalid_response');
   return data;
   }
   let data=await fetchAddress(false);
   if(data?.status==='not_found')data=await fetchAddress(true);
   if(!data)return [];
   owner=initial;scope=city.code;expires=clock()+120000;
   return data.rows.map((r,i)=>{
    const id='cnefe2022:address:'+city.code+':'+current+':'+i;
    const primaryText=r.street+', '+r.number,secondaryText=[r.locality,city.name+' – '+city.uf,r.postcode,key(r.street)!==key(parsed.street)?'Sugestão de grafia · confira o ponto no mapa':r.requires_confirmation?'Confira o ponto no mapa':'Endereço cadastrado no IBGE'].filter(Boolean).join(' · ');
    const result={placeId:id,primaryText,secondaryText,fullText:primaryText+' · '+secondaryText,types:['address'],regionalMunicipality:city.name,regionalUf:city.uf};
    selected.set(id,{r,result});return result;
   });
  }finally{clearTimeout(timer);if(current===epoch)controller=null;}
 }
 async function selectPrediction(p,municipality){
  const item=selected.get(p?.placeId),current=epoch,initial=owner;
  if(!item||!initial||municipality!==scope||clock()>=expires)throw Error('places_details_unavailable');
  if(!same(initial,await session())||current!==epoch||clock()>=expires)throw Error('places_cancelled');
  const {r,result}=item;
  return {placeId:result.placeId,latitude:r.lat,longitude:r.lng,label:result.primaryText,subLabel:result.secondaryText,formattedAddress:result.fullText,name:result.primaryText,components:{rua:r.street,numero:r.number,bairro:r.locality,cidade:r.municipality,estado:r.uf,estadoSigla:r.uf,cep:r.postcode,pais:'Brasil'},types:['address'],selectedAt:new Date(clock()).toISOString(),source:'ibge_cnefe_address',eligibleForRide:false,requiresConfirmation:r.requires_confirmation};
 }
 return {cancel,searchPredictions,selectPrediction};
}
