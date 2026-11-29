// Adapter for the original PlacesService interface. Does not grant ride eligibility.
// Injected authenticated transport is the verified /maps/v1/search client.
const regional = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng) &&
  p.lat >= -18.6 && p.lat <= -1 && p.lng >= -46.8 && p.lng <= -34.5;
const clean = s => typeof s === 'string' ? s.trim().replace(/\s+/g, ' ') : '';
const comparable = s => clean(s).normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
const placeId = row => 'osm:node:' + row.osm_node_id;
const cancelled = () => Error('places_cancelled');
const valid = row => regional(row) && typeof row.osm_node_id === 'string' &&
  /^[1-9][0-9]{0,23}$/.test(row.osm_node_id) && ['place','address'].includes(row.kind) &&
  clean(row.label).length > 0 && clean(row.label).length <= 300 && row.eligible_for_ride === false;
function distance(a,b) {
  if(!regional(a)||!regional(b)) return Infinity;
  const rad = Math.PI/180, dlat=(a.lat-b.lat)*rad, dlng=(a.lng-b.lng)*rad;
  const x=Math.sin(dlat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dlng/2)**2;
  return Math.round(12742000*Math.asin(Math.sqrt(Math.min(1,Math.max(0,x)))));
}
function context(row) {
  const s = [clean(row.neighborhood),clean(row.city)].filter(Boolean).join(' · ');
  return s || (row.kind==='place'?'Localidade OSM · ':'Município não identificado · ')+row.lat.toFixed(4)+', '+row.lng.toFixed(4);
}
export function regionalSuggestions(rows,query,bias) {
  if(!Array.isArray(rows)||rows.length>20||!rows.every(valid)) throw Error('places_invalid_response');
  const exact=comparable(query);
  const seen=new Set(), ids=new Set();
  return rows.map((row,index)=>({row,index,distance:distance(row,bias)}))
    .sort((a,b)=> Number(comparable(b.row.label)===exact)-Number(comparable(a.row.label)===exact) ||
      (a.distance===b.distance ? 0 : a.distance<b.distance?-1:1) || a.index-b.index)
    .filter(({row})=>{
      const key=JSON.stringify([row.kind,comparable(row.label),comparable(row.city),comparable(row.neighborhood),row.lat.toFixed(6),row.lng.toFixed(6)]);
      const id=placeId(row);
      if(ids.has(id)||seen.has(key))return false;
      ids.add(id);seen.add(key);return true;
    })
    .map(({row,distance})=>({row:{...row},suggestion:{
      placeId:placeId(row),primaryText:clean(row.label),secondaryText:context(row),
      fullText:clean(row.label)+' · '+context(row),
      types:row.kind==='address'?['address']:['geocode'],
      ...(Number.isFinite(distance)?{distanceMeters:distance}:{})
    }}));
}
export function regionalDetails(row, now=new Date()) {
  if(!valid(row))throw Error('places_invalid_location');
  const label=clean(row.label),subLabel=context(row),formattedAddress=label+' · '+subLabel;
  return {placeId:placeId(row),latitude:row.lat,longitude:row.lng,label,subLabel,
    formattedAddress,name:label,components:{...(clean(row.city)?{cidade:clean(row.city)}:{}),
      ...(clean(row.neighborhood)?{bairro:clean(row.neighborhood)}:{})},
    types:row.kind==='address'?['address']:['geocode'],selectedAt:now.toISOString(),
    source:'osm_regional',eligibleForRide:false};
}
// Single account-scoped, short-lived selection set. Never trust caller-supplied coordinates.
export function createRegionalPlacesCore({session,search,clock=Date.now}) {
  let epoch=0,controller=null,owner=null,selected=new Map(),expires=0;
  function cancel(){epoch++;controller?.abort();controller=null;owner=null;selected.clear();expires=0;}
  const identity=s=>s&&typeof s.account==='string'&&s.account.length>0&&typeof s.token==='string'&&s.token.length>0;
  const matches=(a,b)=>identity(a)&&identity(b)&&a.account===b.account&&a.token===b.token;
  return {
    cancel,
    async searchPredictions(query,bias){
      cancel();
      const q=clean(query);
      if(q.length<3)return [];
      if(q.length>120)throw Error('places_invalid_query');
      const current=epoch,abort=new AbortController();controller=abort;
      const ensure=()=>{if(current!==epoch||abort.signal.aborted)throw cancelled();};
      try{
        const initial=await session();ensure();
        if(!identity(initial))throw Error('places_configuration_missing');
        const rows=await search(initial.account,q,20,abort.signal);ensure();
        const after=await session();ensure();
        if(!matches(initial,after))throw cancelled();
        const result=regionalSuggestions(rows,q,bias);
        owner=initial;expires=clock()+120000;
        selected=new Map(result.map(({row,suggestion})=>[suggestion.placeId,row]));
        return result.map(({suggestion})=>suggestion);
      }finally{if(current===epoch)controller=null;}
    },
    async selectPrediction(prediction){
      const current=epoch,initial=owner,place=selected.get(prediction?.placeId);
      if(!place||clock()>expires||!identity(initial))throw Error('places_details_unavailable');
      const before=await session();
      if(current!==epoch||!matches(initial,before))throw cancelled();
      const result=regionalDetails(place,new Date(clock()));
      const after=await session();
      if(current!==epoch||clock()>expires||!matches(initial,after))throw cancelled();
      return result;
    }
  };
}

// Explicit pin confirmation can use an authenticated search candidate as a label,
// never as a grant of ride eligibility or a fabricated numbered address.
export function confirmedSearchFallback(details,point,error,now=Date.now()) {
 if(!(error instanceof Error)||error.message!=='geocode_empty_result'||!details||details.source!=='osm_regional'||details.eligibleForRide!==false||!/^osm:node:[1-9][0-9]{0,23}$/.test(details.placeId||''))return null;
 const selected={lat:details.latitude,lng:details.longitude},age=now-Date.parse(details.selectedAt);
 if(!regional(selected)||!regional(point)||!Number.isFinite(age)||age<0||age>120000||distance(selected,point)>10||!clean(details.label))return null;
 const label=clean(details.label)+' (aproximado)';
 const context=[clean(details.components?.bairro),clean(details.components?.cidade)].filter(Boolean).join(' · ');
 return {label,address:context?label+' · '+context:label,subLabel:context,components:{...(clean(details.components?.cidade)?{cidade:clean(details.components.cidade)}:{}),...(clean(details.components?.bairro)?{bairro:clean(details.components.bairro)}:{})}};
}
