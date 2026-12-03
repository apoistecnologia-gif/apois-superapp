// Adapter for the original PlacesService interface. Does not grant ride eligibility.
// Injected authenticated transport is the verified /maps/v1/search client.
const regional = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng) &&
  p.lat >= -18.6 && p.lat <= -1 && p.lng >= -49.0 && p.lng <= -34.5;
const clean = s => typeof s === 'string' ? s.trim().replace(/\s+/g, ' ') : '';
const comparable = s => clean(s).normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
// Expand only unambiguous leading Brazilian street abbreviations. Preserve
// the rest of the query, including municipality, numbers and accents.
export function normalizeRegionalQuery(value) {
  const q=clean(value);
  const m=q.match(/^(r|av|rod|trav|tv|al|praca|pça)\.?\s+(.+)$/iu);
  if(!m)return q;
  const prefix={r:'Rua',av:'Avenida',rod:'Rodovia',trav:'Travessa',tv:'Travessa',al:'Alameda',praca:'Praça','pça':'Praça'}[m[1].toLocaleLowerCase('pt-BR')];
  return prefix+' '+m[2];
}
const v2 = row => Object.hasOwn(row,'osm_type') || Object.hasOwn(row,'osm_id');
const placeId = row => v2(row)?'osm:v2:'+row.osm_type+':'+row.osm_id+':'+row.kind:'osm:node:'+row.osm_node_id;
const cancelled = () => Error('places_cancelled');
const valid = row => regional(row) && clean(row.label).length > 0 && clean(row.label).length <= 300 && row.eligible_for_ride === false &&
 (v2(row)?['node','way','relation'].includes(row.osm_type)&&typeof row.osm_id==='string'&&/^[1-9][0-9]{0,23}$/.test(row.osm_id)&&['place','address','street','poi'].includes(row.kind)&&row.candidate===true&&row.requires_confirmation===true:
 typeof row.osm_node_id==='string'&&/^[1-9][0-9]{0,23}$/.test(row.osm_node_id)&&['place','address'].includes(row.kind));
function distance(a,b) {
  if(!regional(a)||!regional(b)) return Infinity;
  const rad = Math.PI/180, dlat=(a.lat-b.lat)*rad, dlng=(a.lng-b.lng)*rad;
  const x=Math.sin(dlat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dlng/2)**2;
  return Math.round(12742000*Math.asin(Math.sqrt(Math.min(1,Math.max(0,x)))));
}
// Translate known OSM category tags without modifying names or inferring an unknown business type.
const categoryLabels=new Map(Object.entries({
  hospital:'Hospital',clinic:'Clínica','clínica':'Clínica',doctors:'Consultório','consultório':'Consultório',pharmacy:'Farmácia','farmácia':'Farmácia',
  school:'Escola',escola:'Escola',kindergarten:'Creche',creche:'Creche',university:'Universidade',universidade:'Universidade',
  fuel:'Posto de combustível','posto de combustível':'Posto de combustível',restaurant:'Restaurante',restaurante:'Restaurante','fast food':'Lanchonete',lanchonete:'Lanchonete',
  cafe:'Café','café':'Café',supermarket:'Supermercado',supermercado:'Supermercado',convenience:'Mercado',mercado:'Mercado',bakery:'Padaria',padaria:'Padaria',
  hotel:'Hotel',bank:'Banco',banco:'Banco',police:'Delegacia',delegacia:'Delegacia','bus station':'Rodoviária','rodoviária':'Rodoviária',
  'bus stop':'Parada de ônibus','car repair':'Oficina mecânica','car wash':'Lava-jato',hairdresser:'Cabeleireiro',beauty:'Salão de beleza',clothes:'Loja de roupas',
  'place of worship':'Local de culto',dentist:'Dentista',veterinary:'Veterinária',parking:'Estacionamento','post office':'Correios',
  'fire station':'Corpo de bombeiros',library:'Biblioteca',bar:'Bar',pub:'Bar',butcher:'Açougue',florist:'Floricultura',
  'ice cream':'Sorveteria',optician:'Ótica',electronics:'Loja de eletrônicos',mall:'Shopping center',museum:'Museu',cinema:'Cinema',
  'sports centre':'Centro esportivo',park:'Parque',guesthouse:'Pousada','guest house':'Pousada',hostel:'Hostel',motel:'Motel',
  'town hall':'Prefeitura',courthouse:'Fórum',marketplace:'Feira ou mercado',laundry:'Lavanderia',hardware:'Loja de ferragens',
  furniture:'Loja de móveis',books:'Livraria',shoes:'Loja de calçados',mobile_phone:'Loja de celulares','mobile phone':'Loja de celulares'
}));
function categoryLabel(row){
  if(row.kind!=='poi')return '';
  const key=clean(row.category).toLocaleLowerCase('pt-BR').replace(/_/g,' ');
  // A name explicitly marked UBS conflicts with a generic hospital source tag.
  // Show that conflict; never assert an officially verified health classification.
  if(/^(?:ubs\b|unidade\s+b[aá]sica\s+de\s+sa[uú]de\b)/iu.test(clean(row.label))&&key==='hospital')return 'UBS · classificação a verificar';
  return categoryLabels.get(key)||'Estabelecimento';
}
function context(row,meters=Infinity) {
  const city=clean(row.city), neighborhood=clean(row.neighborhood);
  const parts=[neighborhood,city,...(v2(row)?[clean(row.uf),categoryLabel(row)]:[])].filter((v,i,a)=>v&&a.findIndex(x=>comparable(x)===comparable(v))===i);
  const kind=({place:'Localidade',address:'Endereço',street:'Rua aproximada',poi:'Estabelecimento'})[row.kind];
  const distanceLabel=Number.isFinite(meters)?(meters<1000?meters+' m':(meters/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' km')+' de você (linha reta)':null;
  // A neighbourhood is not a municipality; keep the lack of city explicit.
  // Distance must also appear for known-context candidates, so an exact
  // distant homonym cannot look like a nearby address.
  return [...(parts.length?parts:[kind]),...(!city?['Confira a localização no mapa']:[]),distanceLabel].filter(Boolean).join(' · ');
}
export function regionalSuggestions(rows,query,bias) {
  if(!Array.isArray(rows)||rows.length>20||!rows.every(valid)) throw Error('places_invalid_response');
  const exact=comparable(normalizeRegionalQuery(query));
  const seen=new Set(), ids=new Set(), places=[];
  const relevance=row=>{const label=comparable(row.label);return label===exact?0:label.startsWith(exact+' ')||(/\p{L}{3,}$/u.test(exact)&&label.startsWith(exact))?1:2;};
  return rows.map((row,index)=>({row,index,distance:distance(row,bias)}))
    .sort((a,b)=> relevance(a.row)-relevance(b.row) ||
      (a.distance===b.distance ? 0 : a.distance<b.distance?-1:1) || a.index-b.index)
    .filter(({row})=>{
      const key=JSON.stringify([row.kind,comparable(row.label),comparable(row.city),comparable(row.neighborhood),row.lat.toFixed(6),row.lng.toFixed(6),v2(row)?placeId(row):'']);
      const id=placeId(row);
      if(ids.has(id)||seen.has(key))return false;
      // Only collapse nearby locality nodes with the same known context; never
      // merge numbered addresses, or homonyms in different municipalities.
      if(row.kind==='place'&&clean(row.city)&&places.some(p=>comparable(p.label)===comparable(row.label)&&comparable(p.city)===comparable(row.city)&&comparable(p.neighborhood)===comparable(row.neighborhood)&&distance(p,row)<=100))return false;
      if(row.kind==='place')places.push(row);
      // Proximity is not identity: retain distinct POI ids, group in the UI instead.
      ids.add(id);seen.add(key);return true;
    })
    .map(({row,distance})=>({row:{...row},suggestion:{
      placeId:placeId(row),primaryText:clean(row.label),secondaryText:context(row,distance),
      fullText:clean(row.label)+' · '+context(row,distance),
      types:row.kind==='address'?['address']:['geocode'],
      ...(v2(row)?{regionalMunicipality:clean(row.city),regionalUf:clean(row.uf),regionalReference:{lat:row.lat,lng:row.lng,kind:row.kind,category:clean(row.category),geometry:clean(row.geometry)}}:{}),
      ...(Number.isFinite(distance)?{distanceMeters:distance}:{})
    }}));
}
export function regionalDetails(row, now=new Date()) {
  if(!valid(row))throw Error('places_invalid_location');
  const label=clean(row.label),subLabel=context(row),formattedAddress=label+' · '+subLabel;
  return {placeId:placeId(row),latitude:row.lat,longitude:row.lng,label,subLabel,
    formattedAddress,name:label,components:{...(clean(row.city)?{cidade:clean(row.city)}:{}),
      ...(clean(row.neighborhood)?{bairro:clean(row.neighborhood)}:{}),...(v2(row)&&clean(row.uf)?{estado:clean(row.uf)}:{})},
    types:row.kind==='address'?['address']:['geocode'],selectedAt:now.toISOString(),
    source:'osm_regional',eligibleForRide:false,...(v2(row)?{requiresConfirmation:true}:{})};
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
      const raw=clean(query),q=normalizeRegionalQuery(raw);
      if(q.length<3)return [];
      if(q.length>120)throw Error('places_invalid_query');
      const current=epoch,abort=new AbortController();controller=abort;
      const ensure=()=>{if(current!==epoch||abort.signal.aborted)throw cancelled();};
      try{
        const initial=await session();ensure();
        if(!identity(initial))throw Error('places_configuration_missing');
        let rows=await search(initial.account,q,20,abort.signal,bias);ensure();
        // A source may store the abbreviated form literally. Only retry empty
        // results; never retry authorization or transport failures.
        if(Array.isArray(rows)&&rows.length===0&&q!==raw){rows=await search(initial.account,raw,20,abort.signal,bias);ensure();}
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
 if(!(error instanceof Error)||error.message!=='geocode_empty_result'||!details||details.eligibleForRide!==false)return null;
 const osm=details.source==='osm_regional'&&(/^osm:node:[1-9][0-9]{0,23}$/.test(details.placeId||'')||details.requiresConfirmation===true&&/^osm:v2:(?:node|way|relation):[1-9][0-9]{0,23}:(?:place|address|street|poi)$/.test(details.placeId||''));
 const cnefe=details.source==='ibge_cnefe_street'&&details.requiresConfirmation===true&&/^cnefe2022:street:[a-f0-9]{32}$/.test(details.placeId||'')&&
  ['Petrolina|PE','Juazeiro|BA','Picos|PI','Itainópolis|PI'].includes(clean(details.components?.cidade)+'|'+clean(details.components?.estado));
 if(!osm&&!cnefe)return null;
 const selected={lat:details.latitude,lng:details.longitude},age=now-Date.parse(details.selectedAt);
 if(!regional(selected)||!regional(point)||!Number.isFinite(age)||age<0||age>120000||distance(selected,point)>10||!clean(details.label))return null;
 const label=clean(details.label)+' (aproximado)';
 const context=[clean(details.components?.bairro),clean(details.components?.cidade)].filter(Boolean).join(' · ');
 return {label,address:context?label+' · '+context:label,subLabel:context,components:{...(clean(details.components?.cidade)?{cidade:clean(details.components.cidade)}:{}),...(clean(details.components?.bairro)?{bairro:clean(details.components.bairro)}:{})}};
}

// Presentation grouping only. The original selectable identities and coordinates
// remain intact; do not imply that close references are the same establishment.
// Complete-link distance avoids chaining far-apart places into one group.
export function groupRegionalSuggestions(suggestions){
 const groups=[];
 const ref=s=>s.regionalReference;
 const eligible=s=>{const r=ref(s);return r&&regional(r)&&['poi','place'].includes(r.kind)&&clean(s.regionalMunicipality)&&clean(s.regionalUf);};
 const together=(a,b)=>{
  if(!eligible(a)||!eligible(b)||comparable(a.regionalMunicipality)!==comparable(b.regionalMunicipality)||a.regionalUf!==b.regionalUf||distance(ref(a),ref(b))>100)return false;
  const x=ref(a),y=ref(b),cx=comparable(x.category),cy=comparable(y.category);
  if(cx==='rodoviaria'&&cy==='rodoviaria'&&x.kind==='poi'&&y.kind==='poi')return true;
  if(comparable(a.primaryText)!==comparable(b.primaryText))return false;
  if(x.kind==='poi'&&y.kind==='poi')return !!cx&&cx===cy;
  // A mapped shopping area and POI can be alternate references; keep both.
  return ((x.kind==='place'&&cy==='mall')||(y.kind==='place'&&cx==='mall'))&&
   ['Polygon','MultiPolygon'].includes(x.geometry)&&['Polygon','MultiPolygon'].includes(y.geometry);
 };
 for(const suggestion of suggestions){
  const group=groups.find(g=>g.items.every(item=>together(item,suggestion)));
  if(group)group.items.push(suggestion);else groups.push({key:suggestion.placeId,label:null,items:[suggestion]});
 }
 return groups.map(g=>{
  if(g.items.length===1)return g;
  const first=g.items[0],same=g.items.every(x=>comparable(x.primaryText)===comparable(first.primaryText));
  return {...g,label:same?first.primaryText+' — referências próximas':'Rodoviárias próximas — '+first.regionalMunicipality,
   items:g.items.map((x,i)=>({...x,secondaryText:[x.secondaryText,'Referência '+(i+1),ref(x).geometry==='Point'?'Ponto cadastrado':['Polygon','MultiPolygon'].includes(ref(x).geometry)?'Área cadastrada':'Geometria cadastrada'].filter(Boolean).join(' · ')}))};
 });
}
