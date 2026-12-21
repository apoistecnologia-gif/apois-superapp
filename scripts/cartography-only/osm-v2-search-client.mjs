// Explicitly enabled HML V2 discovery. No automatic fallback to another endpoint.
const ORIGIN='https://cartografia-hml.apoisbrasil.com.br';
const fields=['street','house_number','city','uf','neighborhood','postcode','category','geometry','place_type'];
const text=(v,n=160)=>typeof v==='string'&&v.length<=n&&!/[\p{C}]/u.test(v);
const valid=r=>r&&typeof r==='object'&&['node','way','relation'].includes(r.osm_type)&&typeof r.osm_id==='string'&&/^[1-9][0-9]{0,23}$/.test(r.osm_id)&&['place','street','address','poi'].includes(r.kind)&&text(r.label)&&r.label.trim()&&fields.every(k=>text(r[k]))&&['','AL','BA','CE','MA','PB','PE','PI','RN','SE'].includes(r.uf)&&Number.isFinite(r.lat)&&Number.isFinite(r.lng)&&r.lat>=-18.6&&r.lat<=-1&&r.lng>=-49.0&&r.lng<=-34.5&&r.candidate===true&&r.eligible_for_ride===false&&r.requires_confirmation===true;
const identity=s=>s&&typeof s.account==='string'&&typeof s.token==='string'&&s.token.length<=4096&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s.token);
export function createOsmV2SearchClient({origin,session,send=fetch}={}){
 if(origin!==ORIGIN||typeof session!=='function')throw Error('places_configuration_missing');
 return async(account,q,limit,signal,bias)=>{
  const initial=await session();if(!identity(initial)||initial.account!==account)throw Error('places_auth_required');
  if(!text(q,120)||q.trim().length<3||!Number.isInteger(limit)||limit<1||limit>20)throw Error('places_invalid_query');
  const url=new URL('/maps/v2/search',ORIGIN);url.search=new URLSearchParams({q,limit:String(limit)});
  // Coarse location is sufficient for ranking. Do not transmit precise pickup coordinates.
  if(bias&&Number.isFinite(bias.lat)&&Number.isFinite(bias.lng)&&bias.lat>=-18.6&&bias.lat<=-1&&bias.lng>=-49.0&&bias.lng<=-34.5){url.searchParams.set('lat',bias.lat.toFixed(2));url.searchParams.set('lng',bias.lng.toFixed(2));}
  const controller=new AbortController(),cancel=()=>controller.abort();
  signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
  const timer=setTimeout(cancel,6500),ensure=()=>{if(controller.signal.aborted)throw Error(signal?.aborted?'places_cancelled':'places_timeout');};
  try{
   ensure();const res=await send(url.href,{method:'GET',headers:{authorization:'Bearer '+initial.token,accept:'application/vnd.apois.address-v1+json, application/json'},signal:controller.signal,redirect:'error',credentials:'omit',cache:'no-store'});ensure();
   if(res.redirected||res.url&&res.url!==url.href)throw Error('places_invalid_response');
   if(res.status===401||res.status===403)throw Error('places_auth_required');
   if(res.status===429)throw Error('places_rate_limited');
   if(res.status!==200)throw Error('places_network_error');
   if(!/^application\/json(?:\s*;|$)/i.test(res.headers.get('content-type')??'')||!res.body)throw Error('places_invalid_response');
   const reader=res.body.getReader(),chunks=[];let total=0;
   try{for(;;){const {done,value}=await reader.read();ensure();if(done)break;total+=value.byteLength;if(total>65536)throw Error('places_invalid_response');chunks.push(value);}}
   finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
   const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
   let data;try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('places_invalid_response');}
   const after=await session();ensure();if(!identity(after)||after.account!==initial.account||after.token!==initial.token)throw Error('places_cancelled');
   if(data?.source!=='OSM_PBF_V2'||data.candidate!==true||!Array.isArray(data.rows)||data.rows.length>limit||!data.rows.every(valid))throw Error('places_invalid_response');
   return data.rows;
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
 };
}
