// Candidate transport, not registered in an app. An operator-provided
// reviewed HTTPS origin is mandatory; redirects and ambient cookies forbidden.
export function createCnefeSearchClient({origin,session,send=fetch}={}){
 const base=new URL(origin);
 if(base.protocol!=='https:'||base.username||base.password||base.port||base.pathname!=='/'||base.search||base.hash||typeof session!=='function'||typeof send!=='function')throw Error('search_configuration');
 return async(account,q,municipality,limit,signal)=>{
  const initial=await session();
  if(!initial||initial.account!==account||typeof initial.token!=='string'||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(initial.token)||signal?.aborted)throw Error('places_cancelled');
  const u=new URL('/maps/v2/street-search',base);
  u.search=new URLSearchParams({q,municipality,limit:String(limit)});
  const deadline=AbortSignal.timeout(5000),combined=signal?AbortSignal.any([signal,deadline]):deadline;
  const res=await send(u.href,{method:'GET',headers:{authorization:'Bearer '+initial.token,accept:'application/json'},redirect:'error',credentials:'omit',cache:'no-store',signal:combined});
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
