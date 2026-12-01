// Isolated authenticated search boundary candidate, not wired to a live server.
// No access to trip state, payments or credentials. The lookup dependency
// must use a verified read-only IBGE index and honor cancellation.
const cities=Object.freeze({'2611101':['Petrolina','PE'],'2918407':['Juazeiro','BA'],'2208007':['Picos','PI'],'2205003':['Itainópolis','PI']});
const path='/maps/v2/street-search';
const numericStreet=q=>/^(?:rua|r\.?|avenida|av\.?|travessa|trav\.?|tv\.?|alameda|al\.?|estrada|rodovia|rod\.?|praca|ladeira) [0-9]{1,4}(?: de [a-z]+(?: [a-z]+)*)?$/.test(q.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR').trim().replace(/\s+/g,' '));
const headers={'cache-control':'no-store','x-content-type-options':'nosniff'};
const reply=(status,body)=>Response.json(body,{status,headers});
const clean=s=>typeof s==='string'&&s.length<=160&&!/[\p{C}]/u.test(s);
const valid=(r,city)=>r&&typeof r.id==='string'&&/^cnefe2022:street:[a-f0-9]{32}$/.test(r.id)&&r.source==='IBGE_CNEFE_2022'&&r.kind==='street_cluster'&&r.municipality===city[0]&&r.uf===city[1]&&clean(r.label)&&r.label.trim()&&clean(r.locality)&&typeof r.postcode==='string'&&/^\d{8}$|^$/.test(r.postcode)&&Number.isFinite(r.lat)&&r.lat>=-18.6&&r.lat<=-1&&Number.isFinite(r.lng)&&r.lng>=-46.8&&r.lng<=-34.5&&r.precision==='approximate_street_cluster_2022'&&['indexed_search','recovered_street_name'].includes(r.match_type)&&r.candidate===true&&r.eligible_for_ride===false&&r.requires_confirmation===true;
export class StreetSearchRateLimited extends Error {}
export function createStreetSearchHandler({authorize,lookup,requireActor=false,geographic=false}={}){
 if(typeof authorize!=='function'||typeof lookup!=='function')throw Error('dependencies_required');
 let pending=0;
 return async req=>{
  const u=new URL(req.url),origin=req.headers.get('origin');
  if(u.pathname!==path)return reply(404,{error:'not_found'});
  if(origin&&origin!=='https://localhost')return reply(403,{error:'origin_denied'});
  const finish=r=>{const h=new Headers(r.headers);h.set('vary','Origin');if(origin==='https://localhost'){h.set('access-control-allow-origin',origin);h.set('access-control-allow-methods','GET, OPTIONS');h.set('access-control-allow-headers','authorization');}return new Response(r.body,{status:r.status,headers:h});};
  const fail=(s,e)=>finish(reply(s,{error:e}));
  if(req.method==='OPTIONS'){
   if(origin!=='https://localhost'||req.headers.get('access-control-request-method')!=='GET'||(req.headers.get('access-control-request-headers')||'').toLowerCase().trim()!=='authorization')return fail(403,'preflight_denied');
   return finish(new Response(null,{status:204,headers}));
  }
  if(req.method!=='GET')return fail(405,'method_not_allowed');
  if(req.body||req.signal.aborted||u.href.length>1500||u.hash||req.headers.has('content-encoding'))return fail(400,'invalid_request');
  const params=u.searchParams,q=params.get('q'),municipality=params.get('municipality'),limit=params.get('limit')??'20';
  if([...params.keys()].some(k=>!(geographic?['q','municipality','limit','bias_lat','bias_lng']:['q','municipality','limit']).includes(k))||params.getAll('q').length!==1||params.getAll('municipality').length!==1||params.getAll('limit').length>1||!q||q.trim().length<3||q.length>120||/[\p{C}]/u.test(q)||!Object.hasOwn(cities,municipality)||!/^(?:[1-9]|1[0-9]|20)$/.test(limit))return fail(400,'invalid_query');
  const bl=params.get('bias_lat'),bg=params.get('bias_lng');
  const decimal=/^-?[0-9]{1,2}\.[0-9]{2}$/;
  if(geographic&&(params.getAll('bias_lat').length>1||params.getAll('bias_lng').length>1||(bl===null)!==(bg===null)||(bl!==null&&(!decimal.test(bl)||!decimal.test(bg)||Number(bl)<-18.6||Number(bl)>-1||Number(bg)<-46.8||Number(bg)>-34.5))))return fail(400,'invalid_bias');
  const bias=bl===null?null:{lat:Number(bl),lng:Number(bg)};
  const auth=req.headers.get('authorization')??'';
  if(auth.length>4103||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return fail(401,'unauthorized');
  if(pending>=4)return fail(503,'search_busy');
  pending++;const ctrl=new AbortController(),signal=AbortSignal.any([req.signal,ctrl.signal]),timer=setTimeout(()=>ctrl.abort(),4000);
  try{
   const identity=await authorize(auth.slice(7),{signal});
   if(signal.aborted||(requireActor?typeof identity!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(identity):identity!==true))return fail(401,'unauthorized');
   const rows=/\d/.test(q)&&!/^\d{5}-?\d{3}$/.test(q.trim())&&!numericStreet(q)?[]:await lookup(q,municipality,Number(limit),{signal,...(requireActor?{actor:identity}:{}),...(geographic?{bias}:{})});
   if(signal.aborted||!Array.isArray(rows)||rows.length>Number(limit)||!rows.every(r=>valid(r,cities[municipality])))return fail(502,'invalid_candidate_response');
   if(await authorize(auth.slice(7),{signal})!==identity||signal.aborted)return fail(401,'unauthorized');
   // Explicit projection; never emit other fields from an upstream result.
   const data=rows.map(r=>Object.fromEntries(['id','source','kind','label','municipality','uf','locality','postcode','lat','lng','precision','match_type','candidate','eligible_for_ride','requires_confirmation'].map(k=>[k,r[k]])));
   return finish(reply(200,{source:'IBGE_CNEFE_2022',candidate:true,rows:data}));
  }catch(error){return error instanceof StreetSearchRateLimited?fail(429,'rate_limited'):fail(503,'search_unavailable')}finally{clearTimeout(timer);pending--}
 };
}
