// Candidate transport, not registered in an app. An operator-provided
// reviewed HTTPS origin is mandatory; redirects and ambient cookies forbidden.
export function createCnefeSearchClient({origin,session,send=fetch,transport='regional',publishableKey,geographic=false}={}){
 const base=new URL(origin);
 if(base.protocol!=='https:'||base.username||base.password||base.port||base.pathname!=='/'||base.search||base.hash||typeof session!=='function'||typeof send!=='function')throw Error('search_configuration');
 if(!['regional','supabase-edge'].includes(transport)||transport==='supabase-edge'&&(typeof publishableKey!=='string'||!/^sb_publishable_[A-Za-z0-9_-]{10,200}$/.test(publishableKey))||transport==='regional'&&publishableKey!==undefined)throw Error('search_configuration');
 if(geographic&&transport!=='supabase-edge')throw Error('geographic_requires_edge');
 const route=transport==='supabase-edge'?(geographic?'/functions/v1/apois-cnefe-geo-hml':'/functions/v1/apois-cnefe-hml'):'/maps/v2/street-search';
 return async(account,q,municipality,limit,signal,bias)=>{
  const initial=await session();
  if(!initial||initial.account!==account||typeof initial.token!=='string'||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(initial.token)||signal?.aborted)throw Error('places_cancelled');
  const u=new URL(route,base);
  u.search=new URLSearchParams({q,municipality,limit:String(limit)});
  // Only a coarse reference is sent, never precise GPS coordinates.
  if(geographic&&bias&&Number.isFinite(bias.lat)&&Number.isFinite(bias.lng)&&bias.lat>=-18.6&&bias.lat<=-1&&bias.lng>=-46.8&&bias.lng<=-34.5){
   u.searchParams.set('bias_lat',bias.lat.toFixed(2));u.searchParams.set('bias_lng',bias.lng.toFixed(2));
  }
  const deadline=AbortSignal.timeout(5000),combined=signal?AbortSignal.any([signal,deadline]):deadline;
  const res=await send(u.href,{method:'GET',headers:{authorization:'Bearer '+initial.token,accept:'application/json',...(transport==='supabase-edge'?{apikey:publishableKey}:{})},redirect:'error',credentials:'omit',cache:'no-store',signal:combined});
  if(!combined.aborted&&!res.redirected&&(!res.url||res.url===u.href)&&res.status===429){await res.body?.cancel().catch(()=>{});throw Error('places_rate_limited');}
  if(combined.aborted||res.redirected||(res.url&&res.url!==u.href)||res.status!==200||!res.headers.get('content-type')?.startsWith('application/json')){await res.body?.cancel().catch(()=>{});throw Error('places_search_unavailable');}
  const reader=res.body?.getReader();if(!reader)throw Error('places_invalid_response');
  const chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;if(combined.aborted||(size+=value.byteLength)>65536)throw Error('places_invalid_response');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  const after=await session();if(combined.aborted||!after||after.account!==initial.account||after.token!==initial.token)throw Error('places_cancelled');
  if(!data||data.source!=='IBGE_CNEFE_2022'||data.candidate!==true||!Array.isArray(data.rows)||data.rows.length>limit)throw Error('places_invalid_response');
  return data.rows;
 };
}
