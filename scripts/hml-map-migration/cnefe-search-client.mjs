// Original Corridas CNEFE transport: never send account tokens to another
// Supabase project. No redirects, ambient cookies or unbounded response body.
const ORIGINAL_SUPABASE='https://tbbzkrfupmqdywnzgnms.supabase.co';
const REGIONAL_ORIGIN='https://cartografia-hml.apoisbrasil.com.br';
export function createCnefeSearchClient({origin,session,send=fetch,transport='regional',publishableKey,geographic=false}={}){
 const base=new URL(origin);
 if(base.protocol!=='https:'||base.username||base.password||base.port||base.pathname!=='/'||base.search||base.hash||typeof session!=='function'||typeof send!=='function')throw Error('search_configuration');
 if(!['regional','supabase-edge'].includes(transport)||transport==='supabase-edge'&&(base.origin!==ORIGINAL_SUPABASE||typeof publishableKey!=='string'||!/^sb_publishable_[A-Za-z0-9_-]{10,200}$/.test(publishableKey))||transport==='regional'&&(base.origin!==REGIONAL_ORIGIN||publishableKey!==undefined))throw Error('search_configuration');
 if(geographic&&transport!=='supabase-edge')throw Error('geographic_requires_edge');
 const route=transport==='supabase-edge'?(geographic?'/functions/v1/apois-cnefe-geo-hml':'/functions/v1/apois-cnefe-hml'):'/maps/v2/street-search';
 return async(account,q,municipality,limit,signal,bias)=>{
  const initial=await session();
  if(!initial||initial.account!==account||typeof initial.token!=='string'||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(initial.token)||signal?.aborted)throw Error('places_cancelled');
  const u=new URL(route,base);
  if(municipality===null&&transport!=='regional')throw Error('places_municipality_required');
  u.search=new URLSearchParams({q,...(municipality===null?{}:{municipality}),limit:String(limit)});
  if(geographic&&bias&&Number.isFinite(bias.lat)&&Number.isFinite(bias.lng)&&bias.lat>=-18.6&&bias.lat<=-1&&bias.lng>=-46.8&&bias.lng<=-34.5){
   u.searchParams.set('bias_lat',bias.lat.toFixed(2));u.searchParams.set('bias_lng',bias.lng.toFixed(2));
  }
  // AbortSignal.any/timeout are not required on older Android WebViews.
  const controller=new AbortController(),combined=controller.signal;
  const stop=()=>controller.abort();
  signal?.addEventListener('abort',stop,{once:true});
  if(signal?.aborted)stop();
  const timer=setTimeout(stop,5000);
  const ensure=()=>{if(combined.aborted)throw Error(signal?.aborted?'places_cancelled':'places_timeout');};
  try{
   ensure();
   const res=await send(u.href,{method:'GET',headers:{authorization:'Bearer '+initial.token,accept:'application/json',...(transport==='supabase-edge'?{apikey:publishableKey}:{})},redirect:'error',credentials:'omit',cache:'no-store',signal:combined});
   ensure();
   const validOrigin=!res.redirected&&(!res.url||res.url===u.href);
   if(!validOrigin||res.status!==200||!/^application\/json(?:\s*;|$)/i.test(res.headers.get('content-type')||'')){
    await res.body?.cancel().catch(()=>{});
    ensure();
    if(!validOrigin)throw Error('places_invalid_response');
    if(res.status===401||res.status===403)throw Error('places_auth_required');
    if(res.status===429)throw Error('places_rate_limited');
    if(res.status===200)throw Error('places_invalid_response');
    throw Error('places_network_error');
   }
   const reader=res.body?.getReader();if(!reader)throw Error('places_invalid_response');
   const chunks=[];let size=0;
   try{for(;;){const {done,value}=await reader.read();ensure();if(done)break;if((size+=value.byteLength)>65536)throw Error('places_invalid_response');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
   const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
   let data;try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('places_invalid_response');}
   const after=await session();ensure();if(!after||after.account!==initial.account||after.token!==initial.token)throw Error('places_cancelled');
   if(!data||data.source!=='IBGE_CNEFE_2022'||data.candidate!==true||!Array.isArray(data.rows)||data.rows.length>limit)throw Error('places_invalid_response');
   return data.rows;
  }catch(e){ensure();throw e;}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',stop);}
 };
}
