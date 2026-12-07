// HML only; after the immutable official CNEFE overlay. Change presentation and
// provider coordination, never ride eligibility, auth, pricing or persisted pins.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
assert.ok(root.replaceAll('\\','/').endsWith('/.work/corridas'));
const read=p=>readFileSync(resolve(root,p),'utf8');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'search UX anchor drift '+a.slice(0,100));return s.replace(a,()=>b)};
const sp='src/services/places/places-service.ts',up='src/routes/_authenticated.buscar-destino.tsx',cp='src/components/pricing/CategorySelector.tsx',rp='src/services/places/regional-places-core.mjs',hp='src/routes/_authenticated.inicio.tsx';
let service=read(sp),ui=read(up),cat=read(cp),regional=read(rp),home=read(hp);
const typesPath='src/types/places.ts';
let placeTypes=once(read(typesPath),'| "ibge_cnefe_street";','| "ibge_cnefe_street" | "apois_locality_reference" | "ibge_cnefe_address";');
placeTypes=once(placeTypes,'requiresConfirmation?: true;','requiresConfirmation?: boolean;');
const cnefeClientPath='src/services/places/cnefe-search-client.mjs';
const cnefeClient=readFileSync(resolve(here,'../hml-map-migration/cnefe-search-client.mjs'),'utf8');
const cnefeCoreFiles=['cnefe-places-core.mjs','cnefe-places-core.d.mts'];
for(const name of cnefeCoreFiles){const p=resolve(root,'src/services/places',name);assert.ok(existsSync(p),'pinned CNEFE overlay missing '+name);writeFileSync(p,readFileSync(resolve(here,'../hml-map-migration',name)));}
// Reuse the authenticated original session and the existing trusted maps origin.
assert.ok(service.includes('import { MAPS_ORIGIN, isOriginalSession }'));
service='import {createNationalAddressPlaces} from "./national-address-places.mjs";\nimport {createOsmV2SearchClient} from "./osm-v2-search-client.mjs";\nimport {municipalityByCode,isRegionalCartographyUf} from "./national-municipalities.mjs";\nimport {createLocalitySearchClient,createLocalityPlacesCore} from "./locality-places.mjs";\n'+service;
service=once(service,'search:(account,query,limit,signal)=>createHmlRegionalAssets({origin:MAPS_ORIGIN,account,session}).search(query,limit,signal),',`search:(account,query,limit,signal,bias)=>import.meta.env["VITE_APOIS_OSM_SEARCH_V2"]==="true"
    ?createOsmV2SearchClient({origin:MAPS_ORIGIN,session:async()=>{const s=await session();return s?{account:s.user.id,token:s.access_token}:null;}})(account,query,limit,signal,bias)
    :createHmlRegionalAssets({origin:MAPS_ORIGIN,account,session}).search(query,limit,signal),`);
service=once(service,'origin:import.meta.env["VITE_SUPABASE_URL"],transport:"supabase-edge",publishableKey:import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"],session:cnefeSession,geographic:import.meta.env["VITE_APOIS_CNEFE_GEOGRAPHIC_HML"] === "true"','origin:MAPS_ORIGIN,transport:"regional",session:cnefeSession');
service=once(service,'import { createScopedPlacesCoordinator } from "./scoped-places-coordinator.mjs";','import { createAutomaticPlacesCoordinator } from "./automatic-places.mjs";');
service=once(service,'const core=createScopedPlacesCoordinator({regional,...(cnefe?{cnefe}:{}),enabled:cnefeEnabled});','const globalCnefe=cnefeEnabled?createCnefePlacesCore({session:cnefeSession,search:createCnefeSearchClient({origin:MAPS_ORIGIN,transport:"regional",session:cnefeSession}),global:true,registry:code=>{const city=code?municipalityByCode(code):null;return city&&isRegionalCartographyUf(city.uf)?[city.name,city.uf]:null;}}):undefined;\nconst locality=cnefeEnabled?createLocalityPlacesCore({session:cnefeSession,search:createLocalitySearchClient({origin:MAPS_ORIGIN,session:cnefeSession})}):undefined;\nconst exactAddress=import.meta.env["VITE_APOIS_NATIONAL_ADDRESS_HML"]==="true"?createNationalAddressPlaces({session:cnefeSession}):undefined;\nconst core=createAutomaticPlacesCoordinator({regional,...(exactAddress?{exact:exactAddress}:{}),...(globalCnefe?{cnefe:globalCnefe}:{}),...(locality?{locality}:{}),globalCnefe:true,enabled:cnefeEnabled,session:cnefeSession});');
service=once(service,'  public setSearchMunicipality(code:string|null):void{core.setMunicipality(code);}','');
const legacyCnefe=/const cnefe=cnefeEnabled\?createCnefePlacesCore\(\{[\s\S]*?\}\):undefined;\n(?=const globalCnefe=)/g;
assert.equal([...service.matchAll(legacyCnefe)].length,1,'legacy CNEFE coordinator drift');service=service.replace(legacyCnefe,'');
ui=once(ui,'import {cnefeEnabled} from "@/services/places/places-service";\nimport {CNEFE_MUNICIPALITIES} from "@/services/places/scoped-places-coordinator.mjs";\n','');
ui=once(ui,'  const [searchMunicipality,setSearchMunicipality]=useState("");\n  useEffect(()=>{placesService.setSearchMunicipality(null);return ()=>placesService.setSearchMunicipality(null);},[]);','');
const a=ui.indexOf('{cnefeEnabled&&<label'),b=ui.indexOf('</label>}',a);
assert.ok(a>=0&&b>a&&ui.indexOf('{cnefeEnabled&&<label',a+1)===-1);
ui=ui.slice(0,a)+ui.slice(b+'</label>}'.length);
ui='import {nationalStates,municipalitiesByUf,municipalityByCode,isRegionalCartographyUf} from "@/services/places/national-municipalities.mjs";\n'+ui;
 // Selected city remains an explicit search context without rewriting the input.
 ui=once(ui,'  const { query, suggestions, status, isLoading, error, setQuery, clearQuery, reset', '  const selectedSearchCity=useRef<{name:string;uf:string}|null>(null);\n  const { query, suggestions, status, isLoading, error, setQuery, clearQuery, reset');
 ui=once(ui,'useDestinationSearch();','useDestinationSearch(selectedSearchCity);');

ui=once(ui,'if(details.source==="osm_regional"||details.source==="ibge_cnefe_street"){','if(details.source==="osm_regional"||details.source==="ibge_cnefe_street"||details.source==="apois_locality_reference"){');
ui=once(ui,'if(details.source==="ibge_cnefe_street"&&details.requiresConfirmation!==true)','if((details.source==="ibge_cnefe_street"||details.source==="apois_locality_reference")&&details.requiresConfirmation!==true)');
assert.ok(ui.includes('details.source==="ibge_cnefe_street"')&&ui.includes('setRegionalCandidateCenter')&&ui.includes('confirmedSearchFallback'));
assert.doesNotMatch(ui,/searchMunicipality|Busca regional \(OSM\)|setSearchMunicipality/);
// Keep the destination sheet inside the visible Android viewport, with only
// the results pane scrolling. Scoped to this screen, not the shared sheet.
const sheetAnchor='data-apois-stable-destination-sheet className="flex h-[78dvh] max-h-[760px] min-h-0 flex-col"';
ui=once(ui,sheetAnchor,'data-apois-stable-destination-sheet className="flex min-h-0 flex-col" style={{height:searchVisibleHeight?Math.max(120,Math.min(760,searchVisibleHeight-92))+"px":"min(760px,calc(94dvh - 92px))"}}');
ui=once(ui,'  const inputRef = useRef<HTMLInputElement>(null);',`  const inputRef = useRef<HTMLInputElement>(null);
  const [searchVisibleHeight,setSearchVisibleHeight]=useState(0);
  const [directoryUf,setDirectoryUf]=useState("");
  const [directoryCode,setDirectoryCode]=useState("");
  useEffect(()=>{
    const viewport=window.visualViewport;
    const update=()=>setSearchVisibleHeight(Math.floor(viewport?.height??window.innerHeight));
    update();viewport?.addEventListener("resize",update);window.addEventListener("resize",update);
    return ()=>{viewport?.removeEventListener("resize",update);window.removeEventListener("resize",update);};
  },[]);`);
ui=once(ui,'className="apois-kit-search-results min-h-0 flex-1 mt-2 overflow-y-auto overscroll-contain"','className="apois-kit-search-results min-h-0 flex-1 mt-1 overflow-y-auto overscroll-contain"');
ui=once(ui,'<motion.div key="results" className="space-y-2 pb-6">','<motion.div key="results" className="space-y-1 pb-2">');
ui=once(ui,'className="sticky top-0 z-30 bg-white/95 pt-2 pb-3 backdrop-blur-xl"','className="sticky top-0 z-30 shrink-0 bg-white/95 pt-1 pb-2 backdrop-blur-xl"');
ui=once(ui,'Buscando sugestões de endereço...','Buscando ruas e estabelecimentos...');
ui=once(ui,'className="flex items-center gap-3 mb-6"','className="flex items-center gap-3 mb-2"');
// Optional nationwide lookup. It is not a provider selector, and never
// creates a ride or turns a municipality identity into coordinates.
const inputRow=/<div className="relative flex items-center">(?=\s*<div className="absolute left-4 z-10">)/g;
assert.equal([...ui.matchAll(inputRow)].length,1,'national directory input anchor drift');
assert.ok(ui.includes('setQuery')&&ui.includes('isSelecting'),'national directory search callback drift');
ui=ui.replace(inputRow,()=>`<details className="mb-1 rounded-lg border border-white/15 px-3 py-2 text-sm text-white">
  <summary className="cursor-pointer font-semibold">Cidade da busca · alterar{directoryCode&&municipalityByCode(directoryCode)?<span className="mt-1 block text-xs font-medium text-[#586272]">{municipalityByCode(directoryCode)?.name} · {directoryUf}</span>:null}</summary>
  <div className="mt-2 grid grid-cols-2 gap-2">
    <label className="min-w-0 text-xs">Estado
      <select aria-label="Estado" className="mt-1 w-full rounded-md bg-[#2a2a2a] p-2 text-white" value={directoryUf} disabled={isSelecting} onChange={e=>{selectedSearchCity.current=null;clearQuery();setDirectoryUf(e.target.value);setDirectoryCode("");}}>
        <option value="">Selecione</option>
        {nationalStates.map(s=><option key={s.uf} value={s.uf}>{s.name} ({s.uf})</option>)}
      </select>
    </label>
    <label className="min-w-0 text-xs">Município
      <select aria-label="Município" className="mt-1 w-full rounded-md bg-[#2a2a2a] p-2 text-white" value={directoryCode} disabled={!directoryUf||isSelecting} onChange={e=>{
        const code=e.target.value;setDirectoryCode(code);
        const city=municipalityByCode(code);
        selectedSearchCity.current=city&&city.uf===directoryUf?{name:city.name,uf:city.uf}:null;clearQuery();if(selectedSearchCity.current){setQuery(city!.name+" "+city!.uf);}
      }}>
        <option value="">Selecione</option>
        {municipalitiesByUf(directoryUf).map(c=><option key={c.code} value={c.code}>{c.name}</option>)}
      </select>
    </label>
  </div>
  {directoryCode&&!isRegionalCartographyUf(directoryUf)?<p role="status" className="mt-2 text-xs text-amber-200">Município disponível no cadastro nacional. A cartografia detalhada desta região ainda não está disponível.</p>:<p className="mt-2 text-xs text-white/70">Escolha outra cidade ou digite a rua junto com o município. Sem seleção, a busca prioriza sua região.</p>}
</details>
<div className="relative flex items-center">`);
// Android fires onInput and onChange for the same edit. Avoid invalidating
// the same in-flight local query twice while preserving explicit retry.
// Brand only the fixed map-selection pin; leave search-result icons and
// the camera center, gesture handlers, stem and confirmation behavior intact.
const officialLogoPath='src/assets/apoisBrandData.ts';
assert.ok(existsSync(resolve(root,officialLogoPath)),'official passenger logo missing');
assert.match(read(officialLogoPath),/const apoisBrandData = "data:image\/png;base64,[A-Za-z0-9+/=]+";\s*export default apoisBrandData;/);
const selectionPinAnchor='{/* PIN central fixo quando escolhendo no mapa */}';
const selectionPinStart=ui.indexOf(selectionPinAnchor);
const selectionConfirm=ui.indexOf('onClick={() => void handleConfirmMapSelection()}',selectionPinStart);
assert.ok(selectionPinStart>=0&&selectionConfirm>selectionPinStart,'selection pin anchor drift');
const selectionPinMarkup=ui.slice(selectionPinStart,selectionConfirm);
const selectionIcons=[...selectionPinMarkup.matchAll(/<MapPin\b[^<>]*\/>/g)];
assert.equal(selectionIcons.length,1,'selection pin icon drift');
const officialSelectionIcon='<img data-apois-official-selection-pin="true" src={apoisOfficialSelectionLogo} alt="" aria-hidden="true" draggable={false} className="pointer-events-none h-[34px] w-[34px] shrink-0 rounded-full bg-white object-contain" />';
const brandedSelectionMarkup=once(selectionPinMarkup,selectionIcons[0][0],officialSelectionIcon);
ui=ui.slice(0,selectionPinStart)+brandedSelectionMarkup+ui.slice(selectionConfirm);
ui='import apoisOfficialSelectionLogo from "@/assets/apoisBrandData";\n'+ui;
assert.equal(ui.split('data-apois-official-selection-pin="true"').length,2);
// Surface map-confirmation errors above the Android navigation bar.
// Do not relax the existing authenticated candidate, 10 m or expiry guards.
ui=once(ui,'  const [isPickingOnMap, setIsPickingOnMap] = useState(false);',`  const [isPickingOnMap, setIsPickingOnMap] = useState(false);
  const [mapSelectionFeedback,setMapSelectionFeedback]=useState<string|null>(null);
  useEffect(()=>{if(!isPickingOnMap)setMapSelectionFeedback(null);},[isPickingOnMap]);`);
ui=once(ui,'  const handleConfirmMapSelection = async () => {','  const handleConfirmMapSelection = async () => {\n    setMapSelectionFeedback(null);');
const confirmHandlerStart=ui.indexOf('  const handleConfirmMapSelection = async () => {');
const confirmHandlerEnd=ui.indexOf('\n\n  const getFavoriteIcon',confirmHandlerStart);
assert.ok(confirmHandlerStart>=0&&confirmHandlerEnd>confirmHandlerStart,'map confirmation handler drift');
let confirmHandler=ui.slice(confirmHandlerStart,confirmHandlerEnd);
confirmHandler=once(confirmHandler,'toast.error(error instanceof Error ? error.message : "Não foi possível confirmar o ponto escolhido.");',`const code=error instanceof Error?error.message:"";
      const message=code==="geocode_empty_result"
        ?"Não encontramos um endereço identificado neste ponto. Volte à busca, selecione o local novamente ou mova o mapa para uma via identificada."
        :code==="geocode_authentication_required"
        ?"Sua sessão não foi autorizada. Entre novamente e tente outra vez."
        :["geocode_timeout","geocode_network_error","geocode_service_unavailable","geocode_rate_limited"].includes(code)
        ?"Não foi possível consultar o endereço agora. Confira a conexão e tente novamente."
        :"Não foi possível confirmar o ponto escolhido. Confira a posição e tente novamente.";
      setMapSelectionFeedback(message);`);
ui=ui.slice(0,confirmHandlerStart)+confirmHandler+ui.slice(confirmHandlerEnd);
ui=once(ui,selectionPinAnchor,`{isPickingOnMap&&mapSelectionFeedback&&<div role="alert" data-apois-map-selection-feedback="true" className="pointer-events-none absolute inset-x-4 top-[max(52px,calc(env(safe-area-inset-top)+12px))] z-[60] rounded-xl border border-red-200 bg-white p-3 text-sm font-medium text-[#8B1C1C] shadow-lg">{mapSelectionFeedback}</div>}
      `+selectionPinAnchor);
// Keep uncertainty visible at the decision point, not repeated on every search row.
ui=once(ui,'toast.info("Local aproximado. Confira o pin no mapa antes de confirmar.");','toast.info("Ajuste o marcador para o local desejado.");');
ui=once(ui,selectionPinAnchor,`{isPickingOnMap&&regionalCandidateCenter&&!mapSelectionFeedback&&<div role="status" data-apois-selection-guidance="true" className="pointer-events-none absolute inset-x-4 top-[max(52px,calc(env(safe-area-inset-top)+12px))] z-[60] rounded-xl bg-white/95 p-3 text-sm text-[#374151] shadow-md"><span className="block font-semibold text-[#111111]">Ajuste o marcador para o local desejado</span><span className="block text-xs">O resultado é uma referência de localização. Confira o ponto exato antes de confirmar.</span></div>}
      `+selectionPinAnchor);
// HML-PAX-006/016/019: compact close public references without selecting or deleting an ID.
ui='import {groupRegionalSuggestions} from "@/services/places/regional-places-core.mjs";\n'+ui;
const rowsStart='{suggestions.map((suggestion) => (';
const rowEnd=/\s*<\/button>\s*\)\)\}/g;
assert.equal(ui.split(rowsStart).length,2,'search results group anchor drift');
const rowsAt=ui.indexOf(rowsStart);
const afterRows=ui.slice(rowsAt+rowsStart.length);
const endMatch=[...afterRows.matchAll(rowEnd)][0];
assert.ok(endMatch&&endMatch.index<5000,'search result end drift');
const finish=rowsAt+rowsStart.length+endMatch.index+endMatch[0].length;
const button=afterRows.slice(0,endMatch.index)+endMatch[0].slice(0,endMatch[0].indexOf('</button>')+9);
assert.ok(button.includes('handleSelectSuggestion(suggestion)')&&button.includes('suggestion.placeId')&&button.includes('suggestion.secondaryText'));
const grouped=[
 '{groupRegionalSuggestions(suggestions).map(group=>{',
 '  const choices=group.items.map((suggestion)=>('+button+'));',
 '  return group.label?<details key={group.key} data-apois-search-reference-group="true" className="rounded-xl border border-[#E2E4E8] bg-white">',
 '    <summary className="cursor-pointer px-3 py-3 text-sm font-bold text-[#111111]">{group.label}<span className="block text-xs font-medium text-[#586272]">{group.items.length} referências cadastradas · escolha o ponto no mapa</span></summary>',
 '    <div className="border-t border-[#ECEEF1]">{choices}</div>',
 '  </details>:<div key={group.key}>{choices}</div>;',
 '})}'
].join('\n');
ui=ui.slice(0,rowsAt)+grouped+ui.slice(finish);
// HML-PAX-018: never confuse missing reverse address with a pending GPS fix.
// Read existing provider state; do not modify location, route, or dispatch.
ui='import {useLocation as useSearchPickupLocation} from "@/hooks/use-location";\nimport {searchPickupDisplay} from "@/services/places/automatic-places.mjs";\n'+ui;
ui=once(ui,'  const inputRef = useRef<HTMLInputElement>(null);','  const inputRef = useRef<HTMLInputElement>(null);\n  const searchPickupLocation=useSearchPickupLocation();');
ui=once(ui,'{pickupLabel || "Buscando sua localização..."}','{searchPickupDisplay(pickupLabel,searchPickupLocation.location,searchPickupLocation.isLoading,searchPickupLocation.error)}');
const hookPath='src/hooks/use-destination-search.tsx';let hook=read(hookPath);
 hook='import {resolveMunicipalityQuery} from "@/services/places/national-municipalities.mjs";\n'+hook;
 hook=once(hook,'export function useDestinationSearch() {','export function useDestinationSearch(searchCity?:{current:{name:string;uf:string}|null}) {');
 hook=once(hook,'      const results = await placesService.searchPredictions(\n        normalizedText,','      const city=searchCity?.current;\n      const explicit=resolveMunicipalityQuery(normalizedText);\n      const scopedText=city&&!explicit.city&&!explicit.blockLocal ? normalizedText+", "+city.name+" - "+city.uf : normalizedText;\n      const results = await placesService.searchPredictions(\n        scopedText,');
 hook=once(hook,'  }, [currentPosition]);','  }, [currentPosition,searchCity]);');

hook=once(hook,'  const requestSequence = useRef(0);','  const requestSequence = useRef(0);\n  const latestTypedQuery=useRef("");');
hook=once(hook,'    setQueryState("");','    latestTypedQuery.current="";\n    setQueryState("");');
hook=once(hook,'    setQueryState(cleanText);','    if(latestTypedQuery.current===cleanText)return;\n    latestTypedQuery.current=cleanText;\n    setQueryState(cleanText);');
assert.ok(hook.includes('if (requestId !== requestSequence.current) return;')&&hook.includes('void search(query)'));
// Presentation only: singular and plural category keys represent the same art.
cat=once(cat,'import { vehicleSprite } from "@/assets/categoryVehicleData";','import { vehicleSprite } from "@/assets/categoryVehicleData";\nimport {visualVehiclePosition} from "@/services/places/automatic-places.mjs";');
const matches=[...cat.matchAll(/const spritePosition\s*=\s*([^;\r\n]+);/g)];
assert.equal(matches.length,1,'category sprite declaration drift');
assert.ok(matches[0][1].includes('servicePosition'),'category sprite source drift');
cat=cat.replace(matches[0][0],()=> 'const spritePosition = visualVehiclePosition(cat.code) ?? visualVehiclePosition(cat.key) ?? ('+matches[0][1]+');');
// HML-PAX-004/005: explain when pricing needs a route; retain category identity and selection.
cat=once(cat,'className="truncate text-[13px] font-extrabold text-[#111111]">{label}','className="min-h-[2.2em] whitespace-normal break-words leading-tight text-[13px] font-extrabold text-[#111111]">{label}');
cat=once(cat,'PRICING_CONFIG.CURRENCY_FORMAT.format(estimate.estimatedPrice) : "..."','PRICING_CONFIG.CURRENCY_FORMAT.format(estimate.estimatedPrice) : pricingStatus === "idle" ? "Defina o trajeto" : pricingStatus === "error" ? "Preço indisponível" : "Sem estimativa"');
regional=once(regional,"const label=clean(details.label)+' (aproximado)';","const label=clean(details.label)+' (aproximado)';"); // retain confirmation source and tolerance
assert.ok(home.includes('data-apois-reference-home-v2')&&home.includes('apois-kit-home-panel'));
home=once(home,'function InicioPage() {','function InicioPage() {\n  const {permissionState:homePickupPermission}=useLocation();\n  const [mapRecenterNonce,setMapRecenterNonce]=useState(0);');
home=once(home,'<PassengerMap','<PassengerMap recenterNonce={mapRecenterNonce}');
const centerButton=[...home.matchAll(/<button\b[^>]*aria-label="Centralizar minha localização"[^>]*>/g)];
// Arrow function syntax contains '>'; anchor the label and inspect the immediate preceding handler instead.
const centerLabel='aria-label="Centralizar minha localização"';
assert.equal(home.split(centerLabel).length,2);
const centerEnd=home.indexOf(centerLabel),centerStart=home.lastIndexOf('<button',centerEnd);
assert.ok(centerStart>=0);
const centerMarkup=home.slice(centerStart,centerEnd);
assert.ok(centerMarkup.includes('refreshLocation()'));
const updated=once(centerMarkup,'refreshLocation();','setMapRecenterNonce(n=>n+1); refreshLocation();');
home=home.slice(0,centerStart)+updated+home.slice(centerEnd);
// HML-PAX-047: only definitive empty references get a bounded in-memory cooldown; manual retry unchanged.
const pickupHookPath='src/hooks/use-pickup-address.tsx';
let pickupHook=read(pickupHookPath);
pickupHook=once(pickupHook,"const lastAttemptRef = useRef<{latitude:number;longitude:number;at:number}|null>(null);","const lastAttemptRef = useRef<{latitude:number;longitude:number;at:number}|null>(null);\n  const unmappedAttemptRef = useRef<{latitude:number;longitude:number;at:number}|null>(null);");
pickupHook=once(pickupHook,"    lastAttemptRef.current={latitude:location.latitude,longitude:location.longitude,at:now};","    const unmapped=unmappedAttemptRef.current;\n    if (!force && unmapped && now>=unmapped.at && now-unmapped.at<300000 && distanceMeters(unmapped,location)<25) return;\n    unmappedAttemptRef.current=null;\n    lastAttemptRef.current={latitude:location.latitude,longitude:location.longitude,at:now};");
pickupHook=once(pickupHook,"if (err instanceof Error && err.message === \"geocode_empty_result\") { addressKnownRef.current = false;","if (err instanceof Error && err.message === \"geocode_empty_result\") { unmappedAttemptRef.current={latitude:location.latitude,longitude:location.longitude,at:Date.now()}; addressKnownRef.current = false;");
pickupHook=once(pickupHook,"setStatus(addressKnownRef.current ? \"success\" : \"error\");","setStatus(addressKnownRef.current ? \"success\" : \"error\");\n        if (err instanceof Error && err.message === \"geocode_empty_result\") setError(\"Nenhum endereço identificado na base cartográfica neste ponto.\");");
// GPS and reverse geocoding are separate: never present a stale reference as the current pickup.
pickupHook='import {useAuth as usePickupAuth} from "@/hooks/use-auth";\n'+pickupHook;
pickupHook=once(pickupHook,'  const { location } = useLocation();',`  const { location,permissionState:pickupPermission } = useLocation();
  const {user:pickupUser}=usePickupAuth();
  const pickupAccount=pickupUser?.id??null;
  const latestPickupFixRef=useRef(location);
  const latestPickupAccountRef=useRef(pickupAccount);
  const referenceAccountRef=useRef<string|null>(null);
  const pickupScopeRef=useRef({account:pickupAccount,permission:pickupPermission,generation:0});
  if(pickupScopeRef.current.account!==pickupAccount||pickupScopeRef.current.permission!==pickupPermission)pickupScopeRef.current={account:pickupAccount,permission:pickupPermission,generation:pickupScopeRef.current.generation+1};
  latestPickupFixRef.current=location;
  latestPickupAccountRef.current=pickupAccount;`);
pickupHook=once(pickupHook,'    const now = Date.now();',`    const requestAccount=latestPickupAccountRef.current;
    const requestGeneration=pickupScopeRef.current.generation;
    const stillCurrent=()=>!!requestAccount&&requestAccount===latestPickupAccountRef.current&&requestGeneration===pickupScopeRef.current.generation&&["granted","unknown","prompt"].includes(pickupScopeRef.current.permission)&&!!latestPickupFixRef.current&&distanceMeters(location,latestPickupFixRef.current)<=25;
    if(!stillCurrent())return;
    const now = Date.now();`);
pickupHook=once(pickupHook,'    if (previous && movedFromSuccess >= 120) {','    if (previous && movedFromSuccess >= 40) {');
pickupHook=once(pickupHook,'    if (!force && movedFromSuccess < 85) return;','    if (!force && movedFromSuccess < 40) return;');
pickupHook=once(pickupHook,'      const { data: reverse, error: reverseError } = result;','      if(!stillCurrent())return;\n      const { data: reverse, error: reverseError } = result;');
pickupHook=once(pickupHook,'    } catch (err: any) {','    } catch (err: any) {\n      if(!stillCurrent())return;');
pickupHook=once(pickupHook,'          const verifiedAddress = typeof nativeResult?.address === "string"','          if(!stillCurrent())return;\n          const verifiedAddress = typeof nativeResult?.address === "string"');
pickupHook=once(pickupHook,'      if (!nativeRecovered) {','      if (!nativeRecovered && stillCurrent()) {');
assert.equal(pickupHook.split('addressKnownRef.current = true;').length,3,'pickup success anchors drift');
pickupHook=pickupHook.replaceAll('addressKnownRef.current = true;','referenceAccountRef.current=requestAccount; addressKnownRef.current = true;');
pickupHook=once(pickupHook,'  return (\n    <PickupAddressContext.Provider',`  // A permission loss or account change invalidates the reference, not the physical GPS.
  useEffect(()=>{
    lastGeocodeRef.current=null;lastAttemptRef.current=null;unmappedAttemptRef.current=null;addressKnownRef.current=false;
    setAddress(null);setPickupLabel(null);setPickupShortLabel(null);setPickupPlaceId(null);
    setStatus("idle");setError(null);
  },[pickupAccount]);
  useEffect(()=>{
    if(pickupPermission==="granted"||pickupPermission==="unknown"||pickupPermission==="prompt")return;
    lastGeocodeRef.current=null;lastAttemptRef.current=null;unmappedAttemptRef.current=null;addressKnownRef.current=false;
    setAddress(null);setPickupLabel(null);setPickupShortLabel(null);setPickupPlaceId(null);
    setStatus("idle");setError(null);
  },[pickupPermission]);
  const reconnectAddressRef=useRef(refreshAddress);
  reconnectAddressRef.current=refreshAddress;
  useEffect(()=>{
    let timer:ReturnType<typeof setTimeout>|undefined;
    const recover=()=>{
      if(document.visibilityState!=="visible"||navigator.onLine===false)return;
      if(timer)clearTimeout(timer);
      // Allow the GPS provider to revalidate permission and obtain a fresh fix.
      timer=setTimeout(()=>{if(latestPickupFixRef.current)void reconnectAddressRef.current(false);},2000);
    };
    window.addEventListener("online",recover);
    document.addEventListener("visibilitychange",recover);
    return ()=>{if(timer)clearTimeout(timer);window.removeEventListener("online",recover);document.removeEventListener("visibilitychange",recover);};
  },[]);
  const referenceCurrent=["granted","unknown","prompt"].includes(pickupPermission)&&!!pickupAccount&&pickupAccount===referenceAccountRef.current&&!!location&&!!lastGeocodeRef.current&&distanceMeters(lastGeocodeRef.current,location)<40;
  return (
    <PickupAddressContext.Provider`);
for(const field of ['address','pickupLabel','pickupShortLabel','pickupPlaceId']){
 pickupHook=once(pickupHook,'        '+field+',','        '+field+': referenceCurrent?'+field+':null,');
}
writeFileSync(resolve(root,pickupHookPath),pickupHook);
home=once(home,'{currentAddressText}',"{addressStatus === \"error\" && pickupAddressError === \"Nenhum endereço identificado na base cartográfica neste ponto.\" ? \"Endereço não identificado nesta região\" : currentAddressText}");
// HML-PAX-048: honest device-offline presentation, keep server checks intact.
home='import { useEffect as useOfflineHomeEffect } from "react";\n'+home;
home=once(home,"const [mapRecenterNonce,setMapRecenterNonce]=useState(0);","const [mapRecenterNonce,setMapRecenterNonce]=useState(0);\n  const [deviceOffline,setDeviceOffline]=useState(()=>typeof navigator!==\"undefined\"&&navigator.onLine===false);\n  useOfflineHomeEffect(()=>{\n    const sync=()=>setDeviceOffline(navigator.onLine===false);\n    window.addEventListener(\"online\",sync);\n    window.addEventListener(\"offline\",sync);\n    document.addEventListener(\"visibilitychange\",sync);\n    sync();\n    return ()=>{window.removeEventListener(\"online\",sync);window.removeEventListener(\"offline\",sync);document.removeEventListener(\"visibilitychange\",sync);};\n  },[]);");
home=once(home,"<div className=\"mx-auto mb-2 h-1 w-10 rounded-full bg-[#C9CDD3]\" />","<div className=\"mx-auto mb-2 h-1 w-10 rounded-full bg-[#C9CDD3]\" />\n        {deviceOffline && <div role=\"status\" aria-live=\"polite\" className=\"mb-2 rounded-xl border border-[#F3C5C7] bg-[#FFF1F2] p-3 text-sm font-semibold text-[#991B1B]\">Você está sem conexão com a internet. Verifique sua conexão para continuar.</div>}");
home=once(home,"<CategorySelector />","{deviceOffline ? <p className=\"rounded-xl bg-[#F3F4F6] p-3 text-xs text-[#586272]\">Categorias disponíveis quando a conexão retornar.</p> : <CategorySelector />}");
home=once(home,"disabled={!checkout.readiness || !!routeError}","disabled={deviceOffline || !checkout.readiness || !!routeError}");
home=once(home,"checkout.readiness && !routeError ? \"bg-[#E51B23] text-white\"","!deviceOffline && checkout.readiness && !routeError ? \"bg-[#E51B23] text-white\"");
home=once(home,"{addressStatus === \"error\" && pickupAddressError === \"Nenhum endereço identificado na base cartográfica neste ponto.\" ? \"Endereço não identificado nesta região\" : currentAddressText}","{deviceOffline ? \"Sem conexão para consultar endereço\" : !location ? (isLocating || homePickupPermission === \"unknown\" ? \"Obtendo sua localização...\" : \"Localização indisponível\") : addressStatus === \"error\" && pickupAddressError === \"Nenhum endereço identificado na base cartográfica neste ponto.\" ? \"Endereço não identificado nesta região\" : currentAddressText}");
// HML-PAX-049: re-fetch existing category catalog on offline-to-online, without remounting the authenticated app.
home='import { useRef as useReconnectRef } from "react";\nimport { useRideCategories as useReconnectCategories } from "@/hooks/use-ride-categories";\n'+home;
home=once(home,'function InicioPage() {',`function InicioPage() {
  const {refreshCategories:refreshReconnectCategories}=useReconnectCategories();
  const reconnectCategoryRef=useReconnectRef(refreshReconnectCategories);
  reconnectCategoryRef.current=refreshReconnectCategories;
  useOfflineHomeEffect(()=>{
    let wasOffline=navigator.onLine===false;
    const sync=()=>{
      if(navigator.onLine===false){wasOffline=true;return;}
      if(!wasOffline)return;
      wasOffline=false;
      void reconnectCategoryRef.current();
    };
    window.addEventListener("online",sync);window.addEventListener("offline",sync);document.addEventListener("visibilitychange",sync);
    return ()=>{window.removeEventListener("online",sync);window.removeEventListener("offline",sync);document.removeEventListener("visibilitychange",sync);};
  },[]);`);

 // Physical home: compact category rail, meaningful shared route hint, visible OSM credit outside obscured map control.
 cat=once(cat,'"w-[124px] shrink-0 overflow-hidden rounded-[18px] border bg-white p-2 text-left shadow-[0_8px_24px_rgba(17,17,17,.06)] transition active:scale-[.98]"','"w-[124px] shrink-0 overflow-hidden rounded-[14px] border bg-white p-2 text-left transition enabled:active:scale-[.98]"');
 cat=once(cat,'className="h-[84px] w-full rounded-[16px] bg-white bg-no-repeat drop-shadow-[0_7px_8px_rgba(17,17,17,.12)]"','className="h-[72px] w-full rounded-[12px] bg-white bg-no-repeat"');
 cat=once(cat,'min-h-[2.2em] whitespace-normal break-words leading-tight text-[13px] font-extrabold','min-h-[2.2em] whitespace-normal break-words leading-tight text-[13px] font-semibold');
 cat=once(cat,'onClick={() => isAvailable && selectCategory(cat)}','onClick={() => isAvailable && selectCategory(cat)} aria-pressed={isSelected}');
 cat=once(cat,'const { estimates, status: pricingStatus } = usePricing();','const { estimates, status: pricingStatus } = usePricing();\n  const needsRoute = pricingStatus === "idle" && estimates.length === 0;');
 cat=once(cat,'<div className="flex gap-2.5 overflow-x-auto pb-1.5 scrollbar-hide scroll-smooth">','{needsRoute && <p className="mb-1 px-1 text-xs text-[#4B5563]">Defina o trajeto para consultar os preços.</p>}\n      <div className="flex gap-2 overflow-x-auto pb-1.5 scrollbar-hide scroll-smooth">');
 cat=once(cat,'<div className={cn("mt-0.5 text-[12px] font-black", isSelected ? "text-[#E51B23]" : "text-[#242424]")}>','<div className={cn("mt-0.5 text-[12px] font-semibold", isSelected ? "text-[#E51B23]" : "text-[#242424]", needsRoute && isAvailable && "hidden")}>');
 assert.ok(cat.includes('!isAvailable ? "Indisponível"')&&cat.includes('estimatedPickupMinutes')&&cat.includes('PRICING_CONFIG.CURRENCY_FORMAT.format(estimate.estimatedPrice)'));
 home=once(home,'<div className="mx-auto mb-2 h-1 w-10 rounded-full bg-[#C9CDD3]" />','<div className="flex items-center justify-between gap-2 pb-1"><span className="text-[11px] font-medium text-[#374151]"><span className="text-[#2563EB] font-bold">A</span> · Embarque</span><a data-apois-home-map-credit="true" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="text-[10px] text-[#4B5563] underline">© OpenStreetMap contributors</a></div>');
 // Preserve provider state and count, reduce visual weight only.
 if(home.includes('data-apois-qa217-nearby-label="true"')){
  const idx=home.indexOf('data-apois-qa217-nearby-label="true"'),end=home.indexOf('</div>',idx);
  assert.ok(end>idx);
  const part=home.slice(idx,end);
  assert.ok(part.includes('shadow-md'));
  home=home.slice(0,idx)+part.replace('font-bold text-[#4B5563]','font-medium text-[#374151]').replace('rounded-full bg-white/95 px-3 py-2 shadow-md','rounded-lg bg-white/95 px-2.5 py-1.5 border border-[#E2E4E8]')+home.slice(end);
 }
// Validate approximate pin locality against the existing offline IBGE directory, not a four-city list.
regional='import {municipalityMatches,isRegionalCartographyUf} from "./national-municipalities.mjs";\n'+regional;
regional=once(regional,"['Petrolina|PE','Juazeiro|BA','Picos|PI','Itainópolis|PI'].includes(clean(details.components?.cidade)+'|'+clean(details.components?.estado))","isRegionalCartographyUf(clean(details.components?.estado))&&municipalityMatches(clean(details.components?.cidade),clean(details.components?.estado)).length===1");
for(const [p,s] of [[typesPath,placeTypes],[sp,service],[rp,regional],[up,ui],[cp,cat],[hp,home],[hookPath,hook],[cnefeClientPath,cnefeClient]])writeFileSync(resolve(root,p),s);
for(const name of ['automatic-places.mjs','automatic-places.d.mts','national-address-places.mjs','national-address-places.d.mts','locality-places.mjs','locality-places.d.mts','osm-v2-search-client.mjs','osm-v2-search-client.d.mts','national-municipalities.mjs','national-municipalities.d.mts','national-municipality-data.mjs']){
 const out=resolve(root,'src/services/places',name);assert.ok(!existsSync(out));writeFileSync(out,readFileSync(resolve(here,name)));
}
// HML-PAX: history labels are display-only; preserve persisted values and ACL.
const historyPath='src/routes/_authenticated.corridas.tsx';
let history=read(historyPath);
history=`function historyPaymentLabel(value:string|null|undefined):string {
 const code=(value??"").trim().toLowerCase();
 const labels:Record<string,string>={cash:"Dinheiro",dinheiro:"Dinheiro",money:"Dinheiro",pix:"Pix",pix_direct:"Pix direto ao motorista",credit:"Cartão",credit_card:"Cartão",cartao_credito:"Cartão",debit:"Cartão de débito",debit_card:"Cartão de débito",wallet:"Carteira"};
 const fallback=code?"Forma de pagamento não identificada":"Não informado";
 return Object.prototype.hasOwnProperty.call(labels,code)?(labels[code]??fallback):fallback;
}
function historyCategoryLabel(value:string|null|undefined):string {
 const code=(value??"").trim().toLowerCase();
 const labels:Record<string,string>={carros:"Carro",carro:"Carro",motos:"Moto",moto:"Moto",frete:"Frete",fretes:"Frete"};
 const fallback=value||"Não informado";
 return Object.prototype.hasOwnProperty.call(labels,code)?(labels[code]??fallback):fallback;
}
`+history;
history=once(history,"{ride.payment_method||\"Não informado\"}","{historyPaymentLabel(ride.payment_method)}");
history=once(history,"{ride.category}</p>","{historyCategoryLabel(ride.category)}</p>");
history=once(history,"<CalendarDays size={13}/>{dateTime(ride.created_at)}","<CalendarDays size={13}/>Solicitada em {dateTime(ride.created_at)}");
history=once(history,"ID: {ride.id.slice(0,8)}","Referência da corrida: {ride.id.slice(0,8)}");
// Distinguish recorded ride estimate from cancellation fee; never imply a charge was collected.
history=once(history,"const amount=price(ride.final_price??ride.estimated_price);","const amount=price(isCancelled?(ride.estimated_price??ride.final_price):(ride.final_price??ride.estimated_price));\n              const amountLabel=isCancelled?(ride.estimated_price!=null?\"Valor estimado\":\"Valor registrado\"):(ride.final_price!=null?\"Valor final\":\"Valor estimado\");");
history=once(history,"<p className=\"text-[15px] font-black tabular-nums text-[#111827]\">{amount??\"Valor indisponível\"}</p>","<p className=\"text-[10px] font-semibold text-[#68707C]\">{amountLabel}</p>\n                      <p className=\"text-[15px] font-black tabular-nums text-[#111827]\">{amount??\"Valor indisponível\"}</p>");
history=once(history,"{isCancelled && typeof ride.cancellation_fee===\"number\" && ride.cancellation_fee>0?\n                        <p className=\"font-semibold text-[#B91C1C]\">Taxa registrada: {price(ride.cancellation_fee)}</p>:null}","{isCancelled?<p><strong>Taxa de cancelamento:</strong> {typeof ride.cancellation_fee===\"number\"&&Number.isFinite(ride.cancellation_fee)&&ride.cancellation_fee>=0?(ride.cancellation_fee===0?\"Nenhuma taxa registrada\":price(ride.cancellation_fee)):\"Não informada\"}</p>:null}");
history=once(history,"<strong>Pagamento:</strong>","<strong>Forma de pagamento:</strong>");
// HML-PAX-032/033: real ride snapshots only, no fabricated vehicle or duration.
const historyElapsedSource="function historyElapsedMinutes(start,end){if(!start||!end)return null;const a=Date.parse(start),b=Date.parse(end);return Number.isFinite(a)&&Number.isFinite(b)&&b>=a?(b-a)/60000:null;}";
const elapsedTest=new Function(historyElapsedSource+';return historyElapsedMinutes;')();
for(const [a,b,w] of [[null,"2026-12-03T12:00:00Z",null],["bad","2026-12-03T12:00:00Z",null],["2026-12-03T12:01:00Z","2026-12-03T12:00:00Z",null],["2026-12-03T12:00:00Z","2026-12-03T12:01:00Z",1],["2026-12-03T12:00:00Z","2026-12-03T12:00:30Z",0.5]])assert.equal(elapsedTest(a,b),w);
history="function historyElapsedMinutes(start:string|null,end:string|null):number|null{if(!start||!end)return null;const a=Date.parse(start),b=Date.parse(end);return Number.isFinite(a)&&Number.isFinite(b)&&b>=a?(b-a)/60000:null;}\n"+history;
history=once(history,"\"distance_km\" | \"duration_min\">;","\"distance_km\" | \"duration_min\" | \"started_at\" | \"driver_vehicle_model\" | \"driver_vehicle_color\" | \"driver_vehicle_plate\">;");
history=once(history,"cancellation_reason,distance_km,duration_min\")","cancellation_reason,distance_km,duration_min,started_at,driver_vehicle_model,driver_vehicle_color,driver_vehicle_plate\")");
history=once(history,"              const open=expanded===ride.id;","              const open=expanded===ride.id;\n              const elapsed=isDone?historyElapsedMinutes(ride.started_at,ride.completed_at):null;");
history=once(history,"{ride.duration_min!==null?<p className=\"flex items-start gap-2\"><Clock3 size={17} className=\"mt-0.5 shrink-0\"/><span><strong>Duração registrada:</strong> {ride.duration_min} min</span></p>:null}","{elapsed!==null?<p className=\"flex items-start gap-2\"><Clock3 size={17} className=\"mt-0.5 shrink-0\"/><span><strong>Tempo entre início e conclusão:</strong> {elapsed<1?\"Menos de 1 min\":elapsed.toLocaleString(\"pt-BR\",{maximumFractionDigits:1})+\" min\"}</span></p>:isDone?<p><strong>Tempo efetivo:</strong> Não informado</p>:null}\n                      {ride.duration_min!==null&&Number.isFinite(ride.duration_min)&&ride.duration_min>=0?<p><strong>Duração armazenada (pode ser estimativa):</strong> {ride.duration_min} min</p>:null}\n                      {ride.started_at?<p><strong>Início registrado:</strong> {dateTime(ride.started_at)}</p>:null}");
history=once(history,"{ride.driver_name?<p className=\"flex items-start gap-2\"><MapPin size={17} className=\"mt-0.5 shrink-0\"/><span><strong>Motorista:</strong> {ride.driver_name}</span></p>:null}","{ride.driver_name?<p className=\"flex items-start gap-2\"><MapPin size={17} className=\"mt-0.5 shrink-0\"/><span><strong>Motorista:</strong> {ride.driver_name}</span></p>:null}\n                      {(ride.driver_vehicle_model||ride.driver_vehicle_color||ride.driver_vehicle_plate)?<p className=\"break-words\"><strong>Veículo registrado:</strong> {[ride.driver_vehicle_model,ride.driver_vehicle_color,ride.driver_vehicle_plate].filter(Boolean).join(\" · \")}</p>:null}");
history=once(history,".order(\"created_at\",{ascending:false})",".order(\"created_at\",{ascending:false}).order(\"id\",{ascending:false})");
// HML history: isolate responses and visible rows by owner, recover only failed reads, share non-financial summary.
history=once(history,"  const [rides,setRides]=useState<RideHistoryRow[]>([]);","  const [rides,setRides]=useState<RideHistoryRow[]>([]);\n  const [historyOwner,setHistoryOwner]=useState<string|null>(null);\n  const ownerRef=useRef(passengerId);\n  ownerRef.current=passengerId;\n  const [shareNotice,setShareNotice]=useState<string|null>(null);");
history=once(history,"    if(!reset && inFlightRef.current)return;","    if(ownerRef.current!==passengerId)return;\n    if(!reset && inFlightRef.current)return;");
history=once(history,"      setExpanded(null);\n      setState(\"loading\");","      setExpanded(null);\n      setShareNotice(null);\n      setHistoryOwner(passengerId);\n      setState(\"loading\");");
assert.equal(history.split("      if(seq!==requestRef.current)return;").length,3);
history=history.replaceAll("      if(seq!==requestRef.current)return;","      if(seq!==requestRef.current||ownerRef.current!==passengerId)return;");
history=once(history,"      if(seq===requestRef.current){","      if(seq===requestRef.current&&ownerRef.current===passengerId){");
history=once(history,"  const selectFilter=(next:HistoryFilter)=>{","  useEffect(()=>{\n    if(state!==\"failed\"||!passengerId)return;\n    const retry=()=>{if(document.visibilityState===\"visible\"&&navigator.onLine!==false&&ownerRef.current===passengerId&&!inFlightRef.current)void fetchHistory(true,filter);};\n    window.addEventListener(\"online\",retry);\n    document.addEventListener(\"visibilitychange\",retry);\n    const interval=window.setInterval(retry,30000);\n    return()=>{window.removeEventListener(\"online\",retry);document.removeEventListener(\"visibilitychange\",retry);window.clearInterval(interval);};\n  },[state,passengerId,filter,fetchHistory]);\n  const shareHistory=async (ride:RideHistoryRow,amount:string|null,amountLabel:string)=>{\n    if(!passengerId||historyOwner!==passengerId||ownerRef.current!==passengerId)return;\n    if(ride.status!==\"finalizada\"&&ride.status!==\"cancelada_passageiro\"&&ride.status!==\"cancelada_motorista\")return;\n    const text=[\"APOIS — Resumo da corrida\",\"Referência: \"+ride.id.slice(0,8),\"Situação: \"+(titles[ride.status]??\"Indisponível\"),\"Solicitada em: \"+dateTime(ride.created_at),\"Categoria: \"+historyCategoryLabel(ride.category),amountLabel+\": \"+(amount??\"Não informado\"),\"Forma de pagamento: \"+historyPaymentLabel(ride.payment_method),\"Este resumo não comprova pagamento ou quitação.\"].join(\"\\n\");\n    try{\n      if(typeof navigator.share===\"function\"){await navigator.share({title:\"Resumo da corrida APOIS\",text});return;}\n      if(!navigator.clipboard?.writeText)throw Error(\"share_unavailable\");\n      await navigator.clipboard.writeText(text);\n      if(ownerRef.current===passengerId)setShareNotice(\"Resumo copiado. Você pode colá-lo no aplicativo desejado.\");\n    }catch(err){if(err instanceof Error&&err.name===\"AbortError\")return;if(ownerRef.current===passengerId)setShareNotice(\"Compartilhamento indisponível neste aparelho. Tente novamente.\");}\n  };\n  const selectFilter=(next:HistoryFilter)=>{");
history=once(history,"{isWaitingForProfile || state===\"loading\" ? (","{isWaitingForProfile || state===\"loading\" || (Boolean(passengerId)&&historyOwner!==passengerId) ? (");
history=once(history,"<p className=\"pt-1 text-[11px] text-[#7F8792]\">Referência da corrida: {ride.id.slice(0,8)}</p>","<p className=\"pt-1 text-[11px] text-[#7F8792]\">Referência da corrida: {ride.id.slice(0,8)}</p>\n                      {(isDone||isCancelled)?<button type=\"button\" onClick={()=>void shareHistory(ride,amount,amountLabel)} className=\"min-h-11 w-full rounded-xl border border-[#F2D1D3] bg-white px-3 font-bold text-[#C9141B]\">Compartilhar resumo</button>:null}");
history=once(history,"            {pageError?<p role=\"alert\"","            {shareNotice?<p role=\"status\" className=\"rounded-xl bg-white p-3 text-sm\">{shareNotice}</p>:null}\n            {pageError?<p role=\"alert\"");
// HML-PAX-033: read canonical passenger-to-driver rating only; no cached driver average without count.
history=once(history,"  const [historyOwner,setHistoryOwner]=useState<string|null>(null);","  const [historyOwner,setHistoryOwner]=useState<string|null>(null);\n  const [ownRatings,setOwnRatings]=useState<Record<string,number|null>>({});\n  const [ratingUnavailable,setRatingUnavailable]=useState<Record<string,boolean>>({});");
history=once(history,"      setHistoryOwner(passengerId);\n      setState(\"loading\");","      setHistoryOwner(passengerId);\n      setOwnRatings({});setRatingUnavailable({});\n      setState(\"loading\");");
history=once(history,"      const items=(data??[]) as RideHistoryRow[];\n      loadedCountRef.current","      const items=(data??[]) as RideHistoryRow[];\n      const completed=items.filter(item=>item.status===\"finalizada\").map(item=>item.id);\n      if(completed.length){\n        try{\n          const ratings=await (supabase as any).from(\"ride_ratings\").select(\"ride_id,rating\").eq(\"rater_user_id\",passengerId).eq(\"direction\",\"passenger_to_driver\").in(\"ride_id\",completed);\n          if(seq!==requestRef.current||ownerRef.current!==passengerId)return;\n          if(ratings.error)throw Error(\"ratings_unavailable\");\n          const next:Record<string,number|null>={};for(const id of completed)next[id]=null;\n          for(const row of ratings.data??[]){if(Object.prototype.hasOwnProperty.call(next,row.ride_id)&&typeof row.rating===\"number\"&&Number.isInteger(row.rating)&&row.rating>=1&&row.rating<=5)next[row.ride_id]=row.rating;}\n          setOwnRatings(old=>({...old,...next}));\n        }catch{if(seq!==requestRef.current||ownerRef.current!==passengerId)return;setRatingUnavailable(old=>({...old,...Object.fromEntries(completed.map(id=>[id,true]))}));}\n      }\n      loadedCountRef.current");
history=once(history,"<strong>Veículo registrado:</strong> {[ride.driver_vehicle_model,ride.driver_vehicle_color,ride.driver_vehicle_plate].filter(Boolean).join(\" · \")}</p>:null}","<strong>Veículo registrado:</strong> {[ride.driver_vehicle_model,ride.driver_vehicle_color,ride.driver_vehicle_plate].filter(Boolean).join(\" · \")}</p>:null}\n                      {isDone?<p><strong>Sua avaliação do motorista:</strong> {ratingUnavailable[ride.id]?\"Consulta indisponível\":ownRatings[ride.id]!=null?ownRatings[ride.id]+\" de 5\":\"Sem avaliação registrada\"}</p>:null}");
console.log('PASSENGER_HISTORY_CANONICAL_OWN_RATING_PATCHED');
console.log('PASSENGER_HISTORY_OWNER_RETRY_SHARE_PATCHED');
console.log('PASSENGER_HISTORY_ELAPSED_AND_VEHICLE_VERIFIED');
// HML: Financial read-model, separate from ride completion and user ratings.
// The canonical tables are owner-readable under official RLS. No writes or provider calls.
const financialEvidenceSource = `function historyFinancialEvidence(ride, settlements, pix, fees) {
 const amount=(n)=>typeof n==="number"&&Number.isFinite(n)&&n>0?n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}):null;
 const date=(v)=>typeof v==="string"&&Number.isFinite(Date.parse(v));
 const provider=(v)=>typeof v==="string"&&v.trim().length>0;
 const method=(ride.payment_method??"").trim().toLowerCase();
 const cancelled=ride.status==="cancelada_passageiro"||ride.status==="cancelada_motorista";
 if(cancelled){
  if(fees.length!==1)return fees.length?"Registros de taxa divergentes; consulte o atendimento.":"Sem registro financeiro de taxa disponível.";
  const f=fees[0], a=amount(f.amount);
  if(f.status==="paid"&&date(f.paid_at)&&provider(f.provider)&&provider(f.provider_payment_id)&&a)return "Taxa de cancelamento registrada como paga: "+a+".";
  if(f.status==="paid")return "Registro de taxa incompleto; pagamento não comprovado.";
  if(f.status==="cancelled")return "Taxa cancelada no registro financeiro.";
  return "Taxa sem confirmação de pagamento"+(a?": "+a:"")+".";
 }
 if(ride.status!=="finalizada")return "Pagamento não comprovado.";
 if(settlements.length>1)return "Registros financeiros divergentes; consulte o atendimento.";
 const s=settlements[0];
 if(s&&(s.payment_status==="refunded"||s.status==="refunded"||Number(s.refunded_amount??0)>0))return "Registro de reembolso; não representa quitação atual.";
 const settled=s&&s.status==="settled"&&s.currency==="BRL"&&date(s.settled_at)&&amount(s.passenger_charge);
 if(method==="pix_direct"){
  if(settled&&s.payment_method==="pix_direct"&&s.payment_status==="confirmed"&&!s.payment_provider&&!s.provider_payment_id&&s.cash_amount===0&&s.wallet_amount===0&&pix.length===0)return "Recebimento declarado pelo motorista: "+amount(s.passenger_charge)+". Sem verificação bancária pela APOIS.";
  return "Pix direto sem declaração de recebimento comprovada.";
 }
 if(method==="cash"||method==="dinheiro"||method==="money"){
  if(settled&&s.payment_method==="cash"&&s.payment_status==="cash_confirmed"&&pix.length===0)return "Recebimento em dinheiro registrado: "+amount(s.passenger_charge)+".";
  return "Dinheiro sem confirmação de recebimento no registro consultado.";
 }
 if(method==="pix"){
  const paid=pix.filter(p=>["confirmed","received"].includes(p.status));
  if(paid.length===1&&pix.every(p=>p.status!=="refunded")){
   const p=paid[0], a=Number.isSafeInteger(p.amount_cents)?amount(p.amount_cents/100):null;
   if(a&&date(p.paid_at)&&provider(p.provider)&&provider(p.provider_payment_id)&&(!s||(settled&&s.payment_method==="pix"&&s.payment_status==="confirmed"&&s.payment_provider===p.provider&&s.provider_payment_id===p.provider_payment_id&&Math.round(s.passenger_charge*100)===p.amount_cents)))return "Pix eletrônico registrado como confirmado: "+a+".";
  }
  return "Pix eletrônico sem confirmação financeira inequívoca.";
 }
 if(["credit","credit_card","cartao_credito","debit","debit_card"].includes(method)&&settled&&s.payment_method===method&&s.payment_status==="confirmed"&&provider(s.payment_provider)&&provider(s.provider_payment_id)&&pix.length===0)return "Pagamento eletrônico registrado como confirmado: "+amount(s.passenger_charge)+".";
 return "Pagamento sem comprovação financeira disponível.";
}`;
const financialEvidenceTest=new Function(financialEvidenceSource+";return historyFinancialEvidence;")();
const financialFixture={status:"finalizada",payment_method:"pix"};
const paidFixture={status:"confirmed",amount_cents:3250,paid_at:"2026-12-03T12:00:00Z",provider:"safe2pay",provider_payment_id:"fixture"};
const directFixture={status:"settled",currency:"BRL",settled_at:"2026-12-03T12:00:00Z",passenger_charge:32.5,payment_method:"pix_direct",payment_status:"confirmed",payment_provider:null,provider_payment_id:null,cash_amount:0,wallet_amount:0,refunded_amount:0};
for(const [ride,settlements,pix,fees,expected] of [
 [financialFixture,[],[],[],"sem confirmação"],
 [financialFixture,[],[paidFixture],[],"registrado como confirmado"],
 [financialFixture,[],[paidFixture,paidFixture],[],"sem confirmação"],
 [financialFixture,[],[{...paidFixture,paid_at:null}],[],"sem confirmação"],
 [financialFixture,[],[paidFixture,{...paidFixture,status:"refunded"}],[],"sem confirmação"],
 [financialFixture,[{status:"refunded"}],[paidFixture],[],"reembolso"],
 [{...financialFixture,payment_method:"pix_direct"},[directFixture],[],[],"Sem verificação bancária"],
 [{...financialFixture,payment_method:"pix_direct"},[directFixture],[paidFixture],[],"sem declaração"],
 [{...financialFixture,status:"cancelada_passageiro"},[],[paidFixture],[],"Sem registro financeiro"],
 [{...financialFixture,status:"cancelada_passageiro"},[],[],[{status:"paid",amount:12,paid_at:null}],"incompleto"],
 [{...financialFixture,status:"cancelada_passageiro"},[],[],[{status:"paid",amount:12,paid_at:paidFixture.paid_at,provider:"safe2pay",provider_payment_id:"fee-fixture"}],"registrada como paga"],
])assert.ok(financialEvidenceTest(ride,settlements,pix,fees).includes(expected),"financial evidence fixture: "+expected);
history=financialEvidenceSource
 .replace("function historyFinancialEvidence(ride, settlements, pix, fees)","function historyFinancialEvidence(ride:RideHistoryRow, settlements:any[], pix:any[], fees:any[]):string")
 .replace("const amount=(n)=>","const amount=(n:unknown)=>")
 .replace("const date=(v)=>","const date=(v:unknown)=>")
 .replace("const provider=(v)=>","const provider=(v:unknown)=>")
 .replace('typeof v==="string"&&Number.isFinite(Date.parse(v))','typeof v==="string"&&Number.isFinite(Date.parse(v))')+"\n"+history;
history=once(history,'  const [ratingUnavailable,setRatingUnavailable]=useState<Record<string,boolean>>({});','  const [ratingUnavailable,setRatingUnavailable]=useState<Record<string,boolean>>({});\n  const [financialEvidence,setFinancialEvidence]=useState<Record<string,string>>({});');
history=once(history,'      setOwnRatings({});setRatingUnavailable({});','      setOwnRatings({});setRatingUnavailable({});setFinancialEvidence({});');
history=once(history,'setRatingUnavailable(old=>({...old,...Object.fromEntries(completed.map(id=>[id,true]))}));}\n      }\n      loadedCountRef.current','setRatingUnavailable(old=>({...old,...Object.fromEntries(completed.map(id=>[id,true]))}));}\n      }\n      const terminal=items.filter(item=>["finalizada","cancelada_passageiro","cancelada_motorista"].includes(item.status));\n      if(terminal.length){\n        const ids=terminal.map(item=>item.id);\n        try{\n          const db=supabase as any;\n          const [settlements,pix,fees]=await Promise.all([\n            db.from("ride_settlements").select("ride_id,currency,passenger_charge,payment_method,payment_status,status,settled_at,payment_provider,provider_payment_id,cash_amount,wallet_amount,refunded_amount",{count:"exact"}).eq("passenger_id",passengerId).in("ride_id",ids),\n            db.from("ride_pix_payments").select("ride_id,status,amount_cents,paid_at,provider,provider_payment_id",{count:"exact"}).eq("passenger_id",passengerId).in("ride_id",ids),\n            db.from("cancellation_fees").select("ride_id,status,amount,paid_at,provider,provider_payment_id",{count:"exact"}).eq("passenger_id",passengerId).in("ride_id",ids),\n          ]);\n          if(seq!==requestRef.current||ownerRef.current!==passengerId)return;\n          if([settlements,pix,fees].some(r=>r.error||typeof r.count!=="number"||r.count!==(r.data??[]).length))throw Error("financial_read_unavailable");\n          const evidence:Record<string,string>={};\n          for(const item of terminal)evidence[item.id]=historyFinancialEvidence(item,(settlements.data??[]).filter((r:any)=>r.ride_id===item.id),(pix.data??[]).filter((r:any)=>r.ride_id===item.id),(fees.data??[]).filter((r:any)=>r.ride_id===item.id));\n          setFinancialEvidence(old=>({...old,...evidence}));\n        }catch{if(seq!==requestRef.current||ownerRef.current!==passengerId)return;setFinancialEvidence(old=>({...old,...Object.fromEntries(ids.map(id=>[id,"Consulta financeira indisponível; pagamento não comprovado."]))}));}\n      }\n      loadedCountRef.current');
history=once(history,'{(isDone||isCancelled)?<button type="button" onClick={()=>void shareHistory(ride,amount,amountLabel)}','{(isDone||isCancelled)?<p className="break-words rounded-lg bg-[#F7F7F8] p-2"><strong>Registro financeiro:</strong> {financialEvidence[ride.id]??"Consulta financeira indisponível; pagamento não comprovado."}</p>:null}\n                      {(isDone||isCancelled)?<button type="button" onClick={()=>void shareHistory(ride,amount,amountLabel)}');
console.log('PASSENGER_HISTORY_FINANCIAL_EVIDENCE_FIXTURES_VERIFIED');

 // Physical history: remove only adjacent identical middle-dot segments in display; raw record stays unchanged.
 const addressDisplaySource='function historyDisplayAddress(value){if(typeof value!=="string")return "Local não informado";const parts=value.split(" · ");const key=p=>p.trim().toLocaleLowerCase("pt-BR");return parts.filter((p,i)=>i===0||key(p)!==key(parts[i-1]??"")).join(" · ")||"Local não informado";}';
 const addressDisplay=new Function(addressDisplaySource+';return historyDisplayAddress;')();
 assert.equal(addressDisplay("Povoado Boa Vista (aproximado) · PICOS · Picos"),"Povoado Boa Vista (aproximado) · PICOS");
 assert.equal(addressDisplay("Rua A · Centro · Picos"),"Rua A · Centro · Picos");
 assert.equal(addressDisplay(null),"Local não informado");
 history=addressDisplaySource.replace('value){','value:unknown):string{').replace('const key=p=>','const key=(p:string)=>')+"\n"+history;
 history=once(history,'{ride.destination_name||"Local não informado"}','{historyDisplayAddress(ride.destination_name)}');
 history=once(history,'{ride.origin_name||"Local não informado"}','{historyDisplayAddress(ride.origin_name)}');
 // A conspicuous divergence notice is not a reconstruction of the actual trip.
 const divergenceSource='function historyDurationDiverges(elapsed,stored){return typeof elapsed==="number"&&Number.isFinite(elapsed)&&elapsed>=0&&typeof stored==="number"&&Number.isFinite(stored)&&stored>=0&&Math.abs(stored-elapsed)>=10&&Math.max(stored,elapsed)>=2*Math.min(stored,elapsed);}';
 const divergence=new Function(divergenceSource+';return historyDurationDiverges;')();
 assert.equal(divergence(0.5,64),true);assert.equal(divergence(60,64),false);assert.equal(divergence(null,64),false);
 history=divergenceSource.replace('elapsed,stored){','elapsed:unknown,stored:unknown):boolean{')+"\n"+history;
 history=once(history,'{elapsed!==null?<p className="flex items-start gap-2">','{historyDurationDiverges(elapsed,ride.duration_min)?<p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">A previsão do trajeto difere muito do intervalo registrado. A duração efetiva da viagem não está confirmada.</p>:null}\n                      {elapsed!==null?<p className="flex items-start gap-2">');
 history=once(history,'<strong>Duração armazenada (pode ser estimativa):</strong>','<strong>Duração de referência do trajeto (não é tempo medido):</strong>');
 history=once(history,'className="mt-3 space-y-2 rounded-xl bg-[#F7F7F8] p-4 text-sm text-[#4B5563]"','className="mt-3 space-y-2 rounded-xl border border-[#E2E4E8] bg-white p-3 text-sm leading-relaxed text-[#374151]"');
 history=once(history,'className="overflow-hidden rounded-[23px] border border-[#E2E4E8] bg-white p-4 shadow-[0_4px_14px_rgba(0,0,0,.035)]"','className="overflow-hidden rounded-[16px] border border-[#E2E4E8] bg-white p-4"');
 history=once(history,'<p className="text-[10px] font-semibold text-[#68707C]">{amountLabel}</p>','<p className="text-[10px] font-medium text-[#68707C]">{amountLabel}</p>');
// Reject incomplete, duplicated or malformed rating responses, and clear a previous error on successful retry.
const ownRatingSource=`function historyOwnRatingRows(ids,rows,count){
 if(!Array.isArray(rows)||typeof count!=="number"||count!==rows.length)throw Error("ratings_incomplete");
 const next=Object.fromEntries(ids.map(id=>[id,null])),seen=new Set();
 for(const row of rows){
  if(!row||!Object.prototype.hasOwnProperty.call(next,row.ride_id)||seen.has(row.ride_id)||!Number.isInteger(row.rating)||row.rating<1||row.rating>5)throw Error("ratings_invalid");
  seen.add(row.ride_id);next[row.ride_id]=row.rating;
 }
 return next;
}`;
const ownRatingTest=new Function(ownRatingSource+";return historyOwnRatingRows;")();
assert.deepEqual(ownRatingTest(["a","b"],[{ride_id:"a",rating:4}],1),{a:4,b:null});
for(const [rows,count] of [[[],1],[[{ride_id:"c",rating:5}],1],[[{ride_id:"a",rating:5},{ride_id:"a",rating:4}],2],[[{ride_id:"a",rating:6}],1]])assert.throws(()=>ownRatingTest(["a"],rows,count));
history=ownRatingSource.replace("ids,rows,count){","ids:string[],rows:any[],count:unknown):Record<string,number|null>{").replace("const next=Object.fromEntries","const next:Record<string,number|null>=Object.fromEntries")+"\n"+history;
history=once(history,'.select("ride_id,rating").eq("rater_user_id",passengerId)','.select("ride_id,rating",{count:"exact"}).eq("rater_user_id",passengerId)');
history=once(history,'const next:Record<string,number|null>={};for(const id of completed)next[id]=null;\n          for(const row of ratings.data??[]){if(Object.prototype.hasOwnProperty.call(next,row.ride_id)&&typeof row.rating==="number"&&Number.isInteger(row.rating)&&row.rating>=1&&row.rating<=5)next[row.ride_id]=row.rating;}','const next=historyOwnRatingRows(completed,ratings.data??[],ratings.count);');
history=once(history,'setOwnRatings(old=>({...old,...next}));','setOwnRatings(old=>({...old,...next}));\n          setRatingUnavailable(old=>({...old,...Object.fromEntries(completed.map(id=>[id,false]))}));');
history=once(history,'ownRatings[ride.id]!=null?ownRatings[ride.id]+" de 5":"Sem avaliação registrada"','ownRatings[ride.id]!=null?ownRatings[ride.id]+" de 5":Object.prototype.hasOwnProperty.call(ownRatings,ride.id)?"Sem avaliação registrada":"Consulta indisponível"');
history=once(history,'<strong>Distância registrada:</strong>','<strong>Distância de referência do trajeto:</strong>');
history=once(history,'<strong>Tempo entre início e conclusão:</strong>','<strong>Intervalo entre início e conclusão registrados:</strong>');
assert.ok(history.includes('Duração de referência do trajeto (não é tempo medido)')&&history.includes('historyElapsedMinutes(ride.started_at,ride.completed_at)'));
writeFileSync(resolve(root,historyPath),history);
// HML-PAX-035: case center palette and safe area, preserving support calls.
const casePath='src/components/ApoisCaseCenter.tsx';
let caseUI=read(casePath);
for(const [from,to] of [["min-h-full bg-[#090B0E] px-4 pb-24 pt-5 text-white","min-h-full bg-[#F7F7F8] px-4 pb-24 pt-[max(20px,calc(env(safe-area-inset-top)+16px))] text-[#111827]"],["border-white/20","border-[#E2E4E8]"],["border-white/10","border-[#E2E4E8]"],["bg-zinc-900","bg-white"],["border-zinc-600","border-[#D7DBE0]"],["border-zinc-700","border-[#E2E4E8]"],["bg-zinc-800","bg-[#F7F7F8]"],["text-zinc-400","text-[#626B78]"],["text-red-300","text-[#B91C1C]"],["bg-red-950/40","bg-[#FFF1F2]"],["bg-red-950/50","bg-[#FFF1F2] text-[#B91C1C]"],["bg-[#E00029] font-bold","bg-[#E51B23] text-white font-bold"],["bg-[#E00029] text-sm font-bold","bg-[#E51B23] text-white text-sm font-bold"],["border-[#E00029]/30","border-[#E51B23]/30"]]){
 assert.ok(caseUI.includes(from),'case center palette drift '+from);
 caseUI=caseUI.replaceAll(from,to);
}
assert.ok(caseUI.includes('apois_open_ride_case')&&caseUI.includes('apois_case_reply')&&caseUI.includes('apois_case_register_evidence'));
// HML-PAX-036: passenger-owned cases only; explicit visibility and account lifetime.
caseUI="function caseStatusLabel(status:string){return ({open:\"Aberto\",in_progress:\"Em atendimento\",resolved:\"Resolvido\",closed:\"Fechado\"} as Record<string,string>)[status]??\"Situação não identificada\";}\n"+caseUI;
caseUI=once(caseUI,"import {supabase} from \"@/integrations/supabase/client\";","import {supabase} from \"@/integrations/supabase/client\";\nimport {useAuth} from \"@/hooks/use-auth\";");
caseUI=once(caseUI,"export function ApoisCaseCenter({initialRideId,onClose}:{initialRideId?:string;onClose?:()=>void}){","type CaseCenterProps={initialRideId?:string;onClose?:()=>void};\nexport function ApoisCaseCenter(props:CaseCenterProps){\n const {user,profile}=useAuth();\n if(!user?.id||!profile?.id)return <section className=\"p-4 text-sm\" role=\"status\">Aguarde a identificação da sua conta. {props.onClose&&<button type=\"button\" onClick={props.onClose}>Fechar</button>}</section>;\n return <OwnedCaseCenter key={user.id+\":\"+profile.id} {...props} authId={user.id} passengerId={profile.id}/>;\n}\nfunction OwnedCaseCenter({initialRideId,onClose,authId,passengerId}:CaseCenterProps&{authId:string;passengerId:string}){");
caseUI=once(caseUI," const detailSequence=useRef(0);"," const detailSequence=useRef(0);\n const listSequence=useRef(0);\n const mutationInFlight=useRef(false);");
caseUI=once(caseUI,"mountedRef.current=false;detailSequence.current++;selectedRef.current=null;","mountedRef.current=false;detailSequence.current++;listSequence.current++;selectedRef.current=null;");
caseUI=once(caseUI,"  setLoading(true);setError(null);\n  try{","  const sequence=++listSequence.current;\n  const current=()=>mountedRef.current&&listSequence.current===sequence;\n  if(!mountedRef.current)return;\n  setLoading(true);\n  try{");
caseUI=once(caseUI,".select(\"id,protocol,ride_id,subject,category,status,created_at,updated_at\").order(",".select(\"id,protocol,ride_id,subject,category,status,created_at,updated_at\").eq(\"passenger_id\",passengerId).order(");
caseUI=once(caseUI,".select(\"id,created_at\").order(",".select(\"id,created_at\").eq(\"passenger_id\",passengerId).order(");
caseUI=once(caseUI,"   if(ticketsResult.error)throw ticketsResult.error;","   if(!current())return;\n   if(ticketsResult.error)throw ticketsResult.error;");
caseUI=once(caseUI,"  }catch(e){setError(errorText(e));}\n  finally{setLoading(false);}\n },[]);","  }catch{if(current())setError(\"Não foi possível atualizar os protocolos. Tente novamente.\");}\n  finally{if(current())setLoading(false);}\n },[passengerId]);");
caseUI=once(caseUI,".select(\"id,actor_role,kind,message,created_at\").eq(\"ticket_id\",id).order(",".select(\"id,actor_role,kind,message,created_at\").eq(\"ticket_id\",id).eq(\"visible_to_parties\",true).order(");
caseUI=once(caseUI," useEffect(()=>{if(!selected)return;const interval=window.setInterval(()=>{void refreshCase(selected);void refresh();},30000);return()=>window.clearInterval(interval);},[selected,refreshCase,refresh]);"," useEffect(()=>{const retry=()=>{if(document.visibilityState!==\"visible\"||navigator.onLine===false||mutationInFlight.current)return;void refresh();if(selectedRef.current)void refreshCase(selectedRef.current);};const interval=window.setInterval(retry,30000);window.addEventListener(\"online\",retry);document.addEventListener(\"visibilitychange\",retry);return()=>{window.clearInterval(interval);window.removeEventListener(\"online\",retry);document.removeEventListener(\"visibilitychange\",retry);};},[refreshCase,refresh]);\n async function verifyOwner(){const u=await supabase.auth.getUser();if(!mountedRef.current||u.error||u.data.user?.id!==authId)throw Error(\"Sessão da conta não confirmada. Entre novamente.\");}");
caseUI=once(caseUI,"   if(u.error||!u.data.user)throw Error(\"Faça login novamente.\");","   if(!mountedRef.current||u.error||u.data.user?.id!==authId)throw Error(\"Faça login novamente.\");");
caseUI=once(caseUI,"   for(const file of selection){","   for(const file of selection){\n    await verifyOwner();");
caseUI=once(caseUI,"  e.preventDefault();if(busy)return;","  e.preventDefault();if(busy||mutationInFlight.current)return;");
caseUI=once(caseUI,"  setBusy(true);setError(null);\n  let createdId","  mutationInFlight.current=true;setBusy(true);setError(null);\n  let createdId");
caseUI=once(caseUI,"   const r=await api.rpc(\"apois_open_ride_case\"","   await verifyOwner();\n   const r=await api.rpc(\"apois_open_ride_case\"");
caseUI=once(caseUI,"   createdId=r.data.id;selectCase(createdId,true);","   createdId=r.data.id;if(!mountedRef.current)return;selectCase(createdId,true);");
caseUI=once(caseUI,"  finally{setBusy(false);}\n }\n async function sendReply(){","  finally{mutationInFlight.current=false;if(mountedRef.current)setBusy(false);}\n }\n async function sendReply(){");
caseUI=once(caseUI,"  if(!selected||reply.trim().length<3||busy)return;\n  setBusy(true);setError(null);\n  const res=await api.rpc(\"apois_case_reply\",{_ticket_id:selected,_message:reply.trim()});\n  if(res.error)setError(\"Não foi possível registrar sua manifestação.\");\n  else{setReply(\"\");await refreshCase(selected);}\n  setBusy(false);","  if(!selected||reply.trim().length<3||busy||mutationInFlight.current)return;\n  const ticket=selected;mutationInFlight.current=true;setBusy(true);setError(null);\n  try{await verifyOwner();const res=await api.rpc(\"apois_case_reply\",{_ticket_id:ticket,_message:reply.trim()});if(res.error||!res.data)throw Error(\"reply_unconfirmed\");if(mountedRef.current&&selectedRef.current===ticket){setReply(\"\");await refreshCase(ticket);}}\n  catch{if(mountedRef.current)setError(\"Não foi possível confirmar o envio da manifestação. Confira o histórico antes de tentar novamente.\");}\n  finally{mutationInFlight.current=false;if(mountedRef.current)setBusy(false);}");
caseUI=once(caseUI,"  if(!selected||!files.length||busy)return;setBusy(true);setError(null);","  if(!selected||!files.length||busy||mutationInFlight.current)return;mutationInFlight.current=true;setBusy(true);setError(null);");
caseUI=once(caseUI,"  finally{setBusy(false);}\n }\n const current=","  finally{mutationInFlight.current=false;if(mountedRef.current)setBusy(false);}\n }\n const current=");
caseUI=once(caseUI,"if((busy&&!force)||selectedRef.current===id)return;","if(((busy||mutationInFlight.current)&&!force)||selectedRef.current===id)return;");
caseUI=once(caseUI,"Situação: {t.status}","Situação: {caseStatusLabel(t.status)}");
caseUI=once(caseUI,"<strong>{current.status}</strong>","<strong>{caseStatusLabel(current.status)}</strong>");
console.log('PASSENGER_CASE_OWNER_VISIBILITY_MUTATION_GUARDS_PATCHED');
writeFileSync(resolve(root,casePath),caseUI);
const caseRoute='src/routes/_authenticated.ocorrencias.tsx';
writeFileSync(resolve(root,caseRoute),once(read(caseRoute),'bg-[#090B0E]','bg-[#F7F7F8]'));
const rideCaseRoute='src/routes/_authenticated.corrida.$rideId.tsx';
let rideCase=read(rideCaseRoute);
rideCase=once(rideCase,'fixed inset-0 z-[999] overflow-y-auto bg-[#090B0E]','fixed inset-0 z-[999] overflow-y-auto bg-[#F7F7F8]');
writeFileSync(resolve(root,rideCaseRoute),rideCase);

// HML-PAX-030: format complete Brazilian numbers for display only; preserve stored values.
const profilePhoneFormatter="function formatProfilePhone(value:string|null|undefined):string {\n const raw=(value??\"\").trim();\n const digits=raw.replace(/\\D/g,\"\");\n if(!/^[+\\d().\\s-]+$/.test(raw))return raw;\n const international=digits.length>=12&&digits.length<=13&&digits.startsWith(\"55\");\n if(raw.startsWith(\"+\")&&!international)return raw;\n const local=international?digits.slice(2):digits;\n if(local.length!==10&&local.length!==11)return raw;\n return (international?\"+55 \":\"\")+\"(\"+local.slice(0,2)+\") \"+local.slice(2,-4)+\"-\"+local.slice(-4);\n}\n";
const profileRoute='src/routes/_authenticated.perfil.tsx';
const profileEditor='src/components/profile/PassengerProfileEditor.tsx';
let profileRouteUI=once(read(profileRoute),'value={currentProfile.phone ?? ""}','value={formatProfilePhone(currentProfile.phone)}');
let profileEditorUI=once(read(profileEditor),'profile?.phone?.trim() || "Não informado"','formatProfilePhone(profile?.phone) || "Não informado"');
// HML-PAX-040: honest security guidance, no auth mutation or unverified security claims.
profileRouteUI=once(profileRouteUI,"<MenuLink icon={<Shield size={20} />} label=\"Segurança\" value=\"Proteção da conta ativa\" />","<MenuLink icon={<Shield size={20} />} label=\"Segurança\" value=\"Orientações sobre acesso à conta\" onClick={() => setSecurityOpen(true)} />");
profileRouteUI=once(profileRouteUI,"const [editingField, setEditingField] = useState<PassengerProfileField | null>(null);","const [editingField, setEditingField] = useState<PassengerProfileField | null>(null);\n  const [securityOpen, setSecurityOpen] = useState(false);");
profileRouteUI=once(profileRouteUI,'<PassengerProfileEditor',"{securityOpen && (\n          <div className=\"fixed inset-0 z-[110] flex items-end justify-center bg-black/50 sm:items-center\" role=\"presentation\">\n            <section role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"apois-security-title\" className=\"max-h-[94dvh] w-full max-w-[460px] overflow-y-auto rounded-t-[28px] bg-white px-5 pt-5 pb-[max(28px,env(safe-area-inset-bottom))] text-[#111827] shadow-2xl sm:rounded-[28px]\">\n              <h2 id=\"apois-security-title\" className=\"text-2xl font-black\">Segurança da conta</h2>\n              <p className=\"mt-3 text-sm text-[#4B5563]\">Mantenha seus dados de contato atualizados. Nunca compartilhe sua senha ou códigos de confirmação.</p>\n              <div className=\"mt-4 rounded-2xl border border-[#E5E7EB] p-4\">\n                <h3 className=\"font-bold\">Senha e acesso</h3>\n                <p className=\"mt-2 text-sm text-[#4B5563]\">Se precisar redefinir sua senha, utilize a recuperação de senha na tela de login. Se você entra pelo Google, gerencie a senha na sua conta Google.</p>\n              </div>\n              <button type=\"button\" onClick={() => setSecurityOpen(false)} className=\"mt-5 min-h-12 w-full rounded-2xl bg-[#E51B23] px-4 font-bold text-white\">Fechar</button>\n            </section>\n          </div>\n        )}\n        <PassengerProfileEditor");
// HML-PAX-041: show actual native package version, never label HML as official.
profileRouteUI=once(profileRouteUI,'const [securityOpen, setSecurityOpen] = useState(false);',"const [securityOpen, setSecurityOpen] = useState(false);\n  const [installedVersion, setInstalledVersion] = useState<string | null>(null);\n  useProfileVersionEffect(() => {\n    let active = true;\n    if (ProfileCapacitor.isNativePlatform()) {\n      void ProfileNativeApp.getInfo().then(info => {\n        if (active && info.version && info.build) setInstalledVersion(`Versão ${info.version} (build ${info.build})`);\n      }).catch(() => {});\n    }\n    return () => { active = false; };\n  }, []);");
profileRouteUI=once(profileRouteUI,'Versão 1.0.0 (Oficial)','{installedVersion ?? (ProfileCapacitor.isNativePlatform() ? "Versão instalada indisponível" : "Versão web")}');
profileRouteUI="import { useEffect as useProfileVersionEffect } from \"react\";\nimport { App as ProfileNativeApp } from \"@capacitor/app\";\nimport { Capacitor as ProfileCapacitor } from \"@capacitor/core\";\n"+profileRouteUI;
// HML-PAX-042: local review-only copies of historical documents; never collect acceptance.
profileRouteUI=once(profileRouteUI,"const [securityOpen, setSecurityOpen] = useState(false);","const [securityOpen, setSecurityOpen] = useState(false);\n  const [legalOpen,setLegalOpen]=useState<\"terms\"|\"privacy\"|null>(null);");
profileRouteUI=once(profileRouteUI,"{securityOpen && (","{legalOpen && (\n          <div className=\"fixed inset-0 z-[115] flex items-end justify-center bg-black/50 sm:items-center\">\n            <section role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"apois-legal-title\" className=\"max-h-[94dvh] w-full max-w-[460px] overflow-y-auto rounded-t-[28px] bg-white px-5 pt-5 pb-[max(28px,env(safe-area-inset-bottom))] text-[#111827] sm:rounded-[28px]\">\n              <button type=\"button\" onClick={()=>setLegalOpen(null)} className=\"mb-4 min-h-11 rounded-xl border px-4 font-bold\">Voltar ao perfil</button>\n              <h2 id=\"apois-legal-title\" className=\"text-2xl font-black\">{legalOpen===\"terms\"?\"Termos de Uso\":\"Política de Privacidade\"}</h2>\n              <p className=\"mt-3 rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-900\">MINUTA DE HOMOLOGAÇÃO — não vigente, sem aceite. Revisão jurídica e operacional pendente.</p>\n              <p className=\"mt-2 text-xs\">{HML_LEGAL_UPDATED_AT} · {legalOpen===\"terms\"?HML_TERMS_VERSION:HML_PRIVACY_VERSION}</p>\n              {(legalOpen===\"terms\"?hmlTermsSections:hmlPrivacySections).map(section=><section key={section.title} className=\"mt-5 border-t pt-4\">\n                <h3 className=\"font-bold\">{section.title}</h3>\n                {section.paragraphs?.map((p,i)=><p key={i} className=\"mt-2 text-sm leading-6\">{p}</p>)}\n                {section.bullets?.length?<ul className=\"mt-2 list-disc space-y-1 pl-5 text-sm\">{section.bullets.map((p,i)=><li key={i}>{p}</li>)}</ul>:null}\n              </section>)}\n              <button type=\"button\" onClick={()=>setLegalOpen(legalOpen===\"terms\"?\"privacy\":\"terms\")} className=\"mt-5 min-h-12 w-full rounded-xl border font-bold\">Ler {legalOpen===\"terms\"?\"Política de Privacidade\":\"Termos de Uso\"}</button>\n              <button type=\"button\" onClick={()=>setLegalOpen(null)} className=\"mt-3 min-h-12 w-full rounded-xl bg-[#E51B23] font-bold text-white\">Fechar</button>\n            </section>\n          </div>\n        )}\n        {securityOpen && (");
profileRouteUI=once(profileRouteUI,"<MenuLink icon={<Shield size={20} />} label=\"Segurança\" value=\"Orientações sobre acesso à conta\" onClick={() => setSecurityOpen(true)} />","<MenuLink icon={<Shield size={20} />} label=\"Segurança\" value=\"Orientações sobre acesso à conta\" onClick={() => setSecurityOpen(true)} />\n            <MenuLink icon={<Shield size={20} />} label=\"Termos de Uso\" value=\"Minuta HML\" onClick={() => setLegalOpen(\"terms\")} />\n            <MenuLink icon={<Shield size={20} />} label=\"Política de Privacidade\" value=\"Minuta HML\" onClick={() => setLegalOpen(\"privacy\")} />");
profileRouteUI="type HmlLegalSection = {\n  title: string;\n  paragraphs?: string[];\n  bullets?: string[];\n};\n\nconst HML_TERMS_VERSION = \"minuta-HML-2026-12-03\";\nconst HML_PRIVACY_VERSION = \"minuta-HML-2026-12-03\";\nconst HML_LEGAL_UPDATED_AT = \"3 de dezembro de 2026 — minuta para revisão\";\n\nconst HML_LEGAL_COMPANY = {\n  legalName: \"APOIS TECNOLOGIA E MOBILIDADE LTDA\",\n  tradeName: \"APOIS\",\n  cnpj: \"68.290.710/0001-37\",\n  address: \"Rua Quinze, nº 3, COHAB VI, Petrolina/PE, CEP 56.309-412\",\n  email: \"canal oficial a confirmar antes da publicação\",\n} as const;\n\nconst hmlTermsSections: HmlLegalSection[] = [\n  {\n    title: \"1. Quem somos e o que estes Termos regulam\",\n    paragraphs: [\n      `${HML_LEGAL_COMPANY.tradeName} é a plataforma tecnológica operada por ${HML_LEGAL_COMPANY.legalName}, inscrita no CNPJ sob o nº ${HML_LEGAL_COMPANY.cnpj}, com sede em ${HML_LEGAL_COMPANY.address}.`,\n      \"Estes Termos regulam o cadastro e o uso do aplicativo APOIS Passageiro, inclusive a solicitação de corridas e de outros serviços de mobilidade disponibilizados pela plataforma.\",\n      \"Esta minuta não é termo vigente, não substitui aceite anterior e não deve ser usada para obter novo aceite. Quando a lei exigir consentimento específico para determinada finalidade, ele será solicitado separadamente.\",\n    ],\n  },\n  {\n    title: \"2. Natureza da plataforma\",\n    paragraphs: [\n      \"A APOIS fornece tecnologia para aproximar passageiros e motoristas parceiros independentes. O transporte é executado pelo motorista parceiro que aceita a solicitação, observadas as regras da plataforma e a legislação aplicável.\",\n      \"A disponibilidade de motoristas, categorias, horários e áreas de atendimento varia conforme localização, demanda, condições operacionais e aprovação dos parceiros. A plataforma não garante que toda solicitação será aceita.\",\n    ],\n  },\n  {\n    title: \"3. Requisitos para usar o aplicativo\",\n    bullets: [\n      \"Ter 18 anos ou mais e capacidade para contratar.\",\n      \"Fornecer dados verdadeiros, atuais e completos.\",\n      \"Manter a senha e o dispositivo sob sua responsabilidade.\",\n      \"Usar o serviço somente para finalidades lícitas e pessoais ou empresariais legítimas.\",\n      \"Comunicar imediatamente suspeita de acesso não autorizado à conta.\",\n    ],\n  },\n  {\n    title: \"4. Cadastro, confirmação e segurança da conta\",\n    paragraphs: [\n      \"O cadastro pode exigir confirmação de e-mail, telefone, localização e outras verificações razoáveis de segurança. A APOIS poderá recusar, suspender ou solicitar nova verificação quando houver inconsistência, indício de fraude, risco à segurança ou descumprimento destes Termos.\",\n      \"O usuário não deve criar contas falsas, emprestar a conta, manipular promoções, cadastrar meios de pagamento de terceiros sem autorização ou tentar contornar bloqueios da plataforma.\",\n    ],\n  },\n  {\n    title: \"5. Solicitação e execução dos serviços\",\n    paragraphs: [\n      \"Para solicitar um serviço, o usuário informa ou confirma o ponto de partida, destino, eventuais paradas, categoria, detalhes específicos e forma de pagamento disponível.\",\n      \"Antes da confirmação, o aplicativo apresenta as informações essenciais disponíveis, incluindo estimativa de distância, duração e valor. O valor poderá ser recalculado quando houver alteração solicitada pelo usuário, paradas adicionais, mudança relevante de trajeto, espera, pedágios, serviços extras ou outra condição previamente informada.\",\n      \"Após a aceitação, o aplicativo poderá exibir dados necessários do motorista e do veículo, acompanhamento de localização, canal de contato e PIN de segurança. O PIN deve ser informado apenas ao motorista correto e somente no momento do embarque.\",\n    ],\n  },\n  {\n    title: \"6. Categorias e informações especiais\",\n    paragraphs: [\n      \"A plataforma pode disponibilizar Carro, Moto, Fretes e Mudanças, Guincho, Envios e outras categorias. Cada categoria possui requisitos, limites e adicionais próprios apresentados no aplicativo.\",\n      \"O usuário é responsável por descrever corretamente carga, peso, dimensões, necessidade de ajudantes, acesso ao local, condição do veículo a ser removido e demais informações relevantes. Omissões que alterem a execução poderão resultar em recusa, cancelamento ou cobrança de adicionais previamente previstos.\",\n    ],\n  },\n  {\n    title: \"7. Preços e formas de pagamento\",\n    paragraphs: [\n      \"Os preços são calculados pelo servidor da APOIS com base nas tarifas vigentes, distância, duração, categoria, paradas e serviços adicionais. A estimativa exibida no aparelho não substitui a validação do servidor.\",\n      \"A nova política em homologação prevê dinheiro e Pix direto ao motorista, condicionado à ativação do backend e às formas apresentadas pelo servidor. Pix eletrônico, cartão e carteira históricos não são apagados nem considerados disponíveis para novas corridas por esta minuta.\",\n      \"No Pix direto, quando habilitado, o passageiro transfere ao motorista; a declaração de recebimento pelo motorista não constitui confirmação bancária da APOIS. Taxas e cobranças eletrônicas, quando aplicáveis, seguem o fluxo informado pelo servidor.\",\n    ],\n  },\n  {\n    title: \"8. Cancelamentos, ausência e multas\",\n    paragraphs: [\n      \"O usuário pode cancelar uma solicitação enquanto o aplicativo permitir. A regra vigente, eventual período gratuito e valor da multa serão informados antes da confirmação do cancelamento.\",\n      \"O cancelamento pode ser bloqueado depois que o motorista registrar chegada ao ponto de embarque ou em outras situações de segurança e execução já iniciada. Caso seja necessário encerrar o serviço, o usuário deverá usar os canais de atendimento e segurança disponíveis.\",\n      \"Quando houver multa pendente, a carteira e novas solicitações poderão ficar bloqueadas até a confirmação do pagamento. O desbloqueio ocorre após a validação do provedor de pagamento e pode depender do processamento do webhook.\",\n    ],\n  },\n  {\n    title: \"9. Conduta e segurança\",\n    bullets: [\n      \"Tratar motoristas, passageiros adicionais e equipe de suporte com respeito.\",\n      \"Não portar itens ilícitos, perigosos ou incompatíveis com a categoria contratada.\",\n      \"Não solicitar direção perigosa, excesso de velocidade ou descumprimento das leis de trânsito.\",\n      \"Não assediar, ameaçar, discriminar, agredir ou causar dano ao veículo ou a terceiros.\",\n      \"Usar os recursos de emergência de forma responsável; em risco imediato, acionar diretamente os serviços públicos competentes.\",\n    ],\n    paragraphs: [\n      \"A APOIS pode preservar registros relacionados a incidentes, cooperar com autoridades mediante base legal e adotar medidas de proteção de usuários e parceiros.\",\n    ],\n  },\n  {\n    title: \"10. Objetos, cargas e passageiros adicionais\",\n    paragraphs: [\n      \"O usuário é responsável pelos objetos e pessoas que leva consigo. Itens de alto valor, frágeis, perecíveis, perigosos ou proibidos devem respeitar a legislação e as condições específicas da categoria.\",\n      \"Objetos esquecidos devem ser comunicados pelo suporte. A APOIS poderá facilitar o contato, mas não garante recuperação e não assume posse do item.\",\n    ],\n  },\n  {\n    title: \"11. Disponibilidade e limitações técnicas\",\n    paragraphs: [\n      \"O aplicativo depende de internet, GPS, serviços de mapas, notificações, provedores de pagamento, sistema operacional e infraestrutura de terceiros. Podem ocorrer indisponibilidades, atrasos, imprecisão de localização ou interrupções.\",\n      \"A APOIS adota medidas razoáveis para continuidade e segurança, mas não garante operação ininterrupta. Sempre que possível, o aplicativo informará falhas e permitirá nova tentativa sem criar solicitações duplicadas.\",\n    ],\n  },\n  {\n    title: \"12. Suspensão e encerramento\",\n    paragraphs: [\n      \"A conta poderá ser limitada, suspensa ou encerrada em caso de fraude, risco à segurança, dívida, uso abusivo, ordem legal, violação destes Termos ou necessidade de proteção da plataforma.\",\n      \"O usuário pode solicitar a exclusão da conta no próprio aplicativo. Registros necessários ao cumprimento de obrigações legais, exercício de direitos, prevenção a fraude e liquidação financeira poderão ser preservados pelo prazo aplicável, com anonimização quando possível.\",\n    ],\n  },\n  {\n    title: \"13. Propriedade intelectual\",\n    paragraphs: [\n      \"A marca APOIS, o aplicativo, identidade visual, software, textos, interfaces e demais conteúdos são protegidos. O uso da conta não transfere ao usuário qualquer direito de propriedade intelectual.\",\n      \"É proibido copiar, desmontar, explorar vulnerabilidades, automatizar acesso não autorizado, remover avisos ou utilizar a plataforma para desenvolver serviço concorrente mediante extração indevida de dados.\",\n    ],\n  },\n  {\n    title: \"14. Responsabilidades\",\n    paragraphs: [\n      \"Cada parte responde pelos danos que causar por ação ou omissão, na forma da legislação aplicável. Nenhuma cláusula exclui direitos obrigatórios do consumidor nem responsabilidade que legalmente não possa ser afastada.\",\n      \"Reclamações sobre cobrança, segurança, atendimento ou execução devem ser enviadas com informações suficientes para análise. A APOIS poderá solicitar comprovantes e registros relacionados ao caso.\",\n    ],\n  },\n  {\n    title: \"15. Comunicações e atualizações\",\n    paragraphs: [\n      \"A APOIS poderá enviar comunicações operacionais por aplicativo, push, e-mail ou telefone. Comunicações promocionais opcionais podem ser desativadas nas preferências, sem afetar avisos necessários ao serviço e à segurança.\",\n      \"Estes Termos podem ser atualizados para refletir alterações legais, operacionais ou tecnológicas. Mudanças relevantes serão comunicadas com destaque e, quando necessário, dependerão de novo aceite.\",\n    ],\n  },\n  {\n    title: \"16. Legislação, solução de conflitos e contato\",\n    paragraphs: [\n      \"Aplica-se a legislação brasileira. O usuário consumidor preserva o direito de recorrer aos órgãos de proteção e ao foro competente previsto em lei, sem imposição de foro que reduza seus direitos.\",\n      `Dúvidas e solicitações podem ser encaminhadas para ${HML_LEGAL_COMPANY.email}. Identifique o assunto e, quando aplicável, informe o protocolo, e-mail da conta e corrida relacionada.`,\n    ],\n  },\n];\n\nconst hmlPrivacySections: HmlLegalSection[] = [\n  {\n    title: \"1. Controlador e alcance desta Política\",\n    paragraphs: [\n      `${HML_LEGAL_COMPANY.legalName}, CNPJ ${HML_LEGAL_COMPANY.cnpj}, com sede em ${HML_LEGAL_COMPANY.address}, é a controladora dos dados pessoais tratados no aplicativo APOIS Passageiro, ressalvadas situações em que um parceiro atue como controlador independente conforme a lei e seus próprios termos.`,\n      \"Esta Política explica quais dados são tratados, para quais finalidades, com quem podem ser compartilhados e como o titular exerce seus direitos.\",\n    ],\n  },\n  {\n    title: \"2. Dados que podemos tratar\",\n    bullets: [\n      \"Cadastro e contato: nome, e-mail, telefone, identificadores da conta e senha armazenada de forma protegida pelo serviço de autenticação.\",\n      \"Perfil: foto, cidade, data de nascimento, gênero e outros dados fornecidos voluntariamente.\",\n      \"Localização: coordenadas precisas, pontos de embarque e destino, paradas, trajetos e registros de atualização necessários ao serviço.\",\n      \"Corridas: categoria, horários, distância, duração, preço, cancelamentos, PIN, avaliações, mensagens operacionais e incidentes.\",\n      \"Dispositivo e segurança: modelo, sistema operacional, endereço IP, identificadores técnicos, token de push, logs, falhas e sinais de fraude.\",\n      \"Pagamentos: método escolhido, valores, status, identificadores de transação, QR Code e registros de conciliação. Dados completos de cartão, quando habilitados, são processados pelo provedor de pagamento conforme sua própria política.\",\n      \"Atendimento: protocolos, conteúdo das solicitações, anexos e histórico de solução.\",\n      \"Contatos de emergência: nome, telefone, vínculo e indicação de contato principal, fornecidos pelo usuário sob sua responsabilidade.\",\n    ],\n  },\n  {\n    title: \"3. Como os dados são obtidos\",\n    paragraphs: [\n      \"Os dados podem ser fornecidos diretamente pelo usuário, gerados durante o uso do aplicativo, obtidos do dispositivo mediante permissão ou recebidos de motoristas parceiros, provedores de mapas, autenticação, pagamento, notificações e prevenção a fraude.\",\n      \"Permissões de localização e notificações podem ser gerenciadas no aparelho. Algumas funcionalidades essenciais deixarão de funcionar quando a permissão necessária for negada.\",\n    ],\n  },\n  {\n    title: \"4. Finalidades e bases legais\",\n    bullets: [\n      \"Criar e proteger a conta, confirmar identidade e manter a sessão.\",\n      \"Calcular rota, preço, disponibilidade e aproximar passageiro e motorista parceiro.\",\n      \"Executar o contrato solicitado pelo usuário, acompanhar a corrida, processar pagamento e emitir registros.\",\n      \"Prevenir fraude, abuso, duplicidade, incidentes e riscos à segurança.\",\n      \"Cumprir obrigações legais, regulatórias, fiscais e ordens válidas de autoridades.\",\n      \"Exercer direitos em processos e responder a reclamações.\",\n      \"Aprimorar desempenho, acessibilidade, estabilidade e experiência da plataforma.\",\n      \"Enviar comunicações operacionais e de segurança; promoções opcionais somente conforme preferência ou outra base legal aplicável.\",\n      \"Proteger a vida e a integridade física do usuário ou de terceiros em situações de emergência.\",\n    ],\n    paragraphs: [\n      \"Conforme a finalidade, o tratamento pode se apoiar na execução de contrato ou procedimentos preliminares, cumprimento de obrigação legal, exercício regular de direitos, legítimo interesse avaliado, proteção da vida, prevenção a fraude e consentimento quando exigido.\",\n    ],\n  },\n  {\n    title: \"5. Compartilhamento de dados\",\n    paragraphs: [\n      \"A APOIS compartilha somente os dados necessários para cada finalidade e aplica controles contratuais, técnicos e de acesso quando cabíveis.\",\n    ],\n    bullets: [\n      \"Motoristas parceiros: informações necessárias para avaliar, aceitar e executar a solicitação, como ponto de embarque, destino, categoria, instruções e identificação operacional do passageiro.\",\n      \"Supabase: autenticação, banco de dados, armazenamento, funções e atualizações em tempo real.\",\n      \"Cartografia própria em homologação: OpenStreetMap, IBGE/CNEFE, MapLibre, PMTiles e Valhalla em infraestrutura da APOIS. O inventário de chamadas legadas ainda precisa ser concluído antes da publicação.\",\n      \"Firebase: infraestrutura de push quando habilitada; o registro e a entrega de push de corridas ainda precisam ser homologados.\",\n      \"Safe2Pay: provedor eletrônico previsto no fluxo atual, sujeito à confirmação dos usos efetivamente ativos. Registros históricos de outros provedores podem permanecer para conciliação e obrigações legais. Pix direto não é processado pelo provedor da APOIS.\",\n      \"Prestadores de suporte, segurança, auditoria e infraestrutura, estritamente conforme necessidade e autorização.\",\n      \"Autoridades públicas, Poder Judiciário ou terceiros quando houver obrigação legal, ordem válida, emergência ou necessidade de exercício de direitos.\",\n      \"Operações societárias legítimas, com preservação dos direitos dos titulares e comunicação quando exigida.\",\n    ],\n  },\n  {\n    title: \"6. Transferência e processamento internacional\",\n    paragraphs: [\n      \"Alguns fornecedores de tecnologia podem processar ou armazenar dados fora do Brasil. Nessas situações, a APOIS busca utilizar mecanismos e salvaguardas compatíveis com a legislação de proteção de dados e limita o compartilhamento ao necessário para o serviço.\",\n    ],\n  },\n  {\n    title: \"7. Retenção e eliminação\",\n    paragraphs: [\n      \"Os dados são mantidos enquanto necessários para prestar o serviço, manter a segurança, cumprir obrigações legais, resolver disputas e exercer direitos. Os prazos variam conforme a categoria do dado e a finalidade.\",\n      \"Após o término do tratamento, os dados são eliminados ou anonimizados quando possível, salvo conservação autorizada ou exigida por lei. A exclusão da conta não apaga imediatamente registros financeiros, de corrida, antifraude ou de auditoria cuja preservação seja necessária.\",\n    ],\n  },\n  {\n    title: \"8. Segurança\",\n    paragraphs: [\n      \"A APOIS adota medidas técnicas e administrativas proporcionais aos riscos, incluindo controle de acesso, políticas de banco de dados, autenticação, criptografia em trânsito, segregação de segredos, registros de eventos e redução de dados expostos no aplicativo.\",\n      \"Nenhum sistema é absolutamente invulnerável. Incidentes confirmados que possam causar risco ou dano relevante serão avaliados e comunicados aos titulares e à autoridade competente conforme a legislação aplicável.\",\n    ],\n  },\n  {\n    title: \"9. Direitos do titular\",\n    bullets: [\n      \"Confirmar a existência de tratamento e acessar os dados.\",\n      \"Corrigir dados incompletos, inexatos ou desatualizados.\",\n      \"Solicitar anonimização, bloqueio ou eliminação quando cabível.\",\n      \"Solicitar portabilidade conforme regulamentação e viabilidade aplicável.\",\n      \"Obter informações sobre compartilhamento e consequências de não fornecer dados.\",\n      \"Revogar consentimento e solicitar eliminação dos dados tratados com essa base, observadas as exceções legais.\",\n      \"Opor-se a tratamento irregular e solicitar revisão de decisões automatizadas quando aplicável.\",\n      \"Peticionar perante a autoridade de proteção de dados e órgãos de defesa do consumidor.\",\n    ],\n    paragraphs: [\n      `As solicitações podem ser feitas pelo suporte do aplicativo ou pelo e-mail ${HML_LEGAL_COMPANY.email}. A APOIS poderá confirmar a identidade do solicitante antes de responder, para proteger a conta e os dados.`,\n    ],\n  },\n  {\n    title: \"10. Decisões e processos automatizados\",\n    paragraphs: [\n      \"A plataforma utiliza regras automatizadas para calcular preço, identificar corrida ativa, selecionar motoristas por proximidade e disponibilidade, detectar duplicidade e aplicar controles de segurança. O usuário pode contestar resultado que produza efeito relevante por meio do suporte, fornecendo informações para análise.\",\n    ],\n  },\n  {\n    title: \"11. Dados de terceiros e contatos de emergência\",\n    paragraphs: [\n      \"Ao cadastrar contato de emergência ou fornecer dados de outra pessoa, o usuário declara possuir autorização ou outra base legítima para fazê-lo e deve informar essa pessoa sobre o uso previsto. Esses dados não devem ser utilizados para marketing sem fundamento próprio.\",\n    ],\n  },\n  {\n    title: \"12. Crianças e adolescentes\",\n    paragraphs: [\n      \"O cadastro de passageiro é destinado a pessoas com 18 anos ou mais. Menores podem utilizar o transporte somente sob responsabilidade e acompanhamento permitido pela legislação e pelas regras aplicáveis, sem criar conta própria quando não possuírem capacidade para contratar.\",\n    ],\n  },\n  {\n    title: \"13. Armazenamento local e tecnologias do aplicativo\",\n    paragraphs: [\n      \"O aplicativo pode armazenar localmente sessão, preferências, endereços favoritos e recentes, estado de corrida e dados estritamente necessários para continuidade e desempenho. A limpeza dos dados do aplicativo ou desinstalação pode remover esse conteúdo local, mas não elimina automaticamente os registros mantidos no servidor.\",\n    ],\n  },\n  {\n    title: \"14. Alterações desta Política\",\n    paragraphs: [\n      \"Esta Política poderá ser atualizada para refletir mudanças legais, técnicas ou operacionais. Alterações relevantes serão comunicadas com destaque e, quando necessário, será solicitado novo aceite ou consentimento específico.\",\n    ],\n  },\n  {\n    title: \"15. Canal de privacidade\",\n    paragraphs: [\n      `Contato do controlador: ${HML_LEGAL_COMPANY.email}. Endereço: ${HML_LEGAL_COMPANY.address}.`,\n      \"A mensagem deve indicar que se trata de assunto de privacidade e descrever a solicitação. Não envie senha, PIN de corrida, número completo de cartão ou chave privada por e-mail.\",\n    ],\n  },\n];\n\n"+profileRouteUI;
console.log('PASSENGER_LEGAL_REVIEW_ONLY_LINKS_PATCHED');
profileRouteUI=once(profileRouteUI,'<PassengerProfileEditor','<PassengerProfileEditor key={user?.id ?? "signed-out"}');
// Physical 04/12: native navigation bar must not obscure the legal document or its actions.
profileRouteUI=once(profileRouteUI,'className="fixed inset-0 z-[115] flex items-end justify-center bg-black/50 sm:items-center"','className="fixed inset-0 z-[115] flex items-end justify-center bg-black/50 pb-[max(24px,env(safe-area-inset-bottom))] sm:items-center sm:pb-0"');
profileRouteUI=once(profileRouteUI,'aria-labelledby="apois-legal-title" className="max-h-[94dvh]','aria-labelledby="apois-legal-title" className="max-h-[90dvh] min-h-0 overscroll-contain');
assert.ok(profileRouteUI.includes('MINUTA DE HOMOLOGAÇÃO — não vigente, sem aceite.'));
writeFileSync(resolve(root,profileRoute),profilePhoneFormatter+profileRouteUI);
// Format on load and blur, not during typing, to preserve cursor and deletion.
profileEditorUI=once(profileEditorUI,"setPhone(profile?.phone ?? \"\");","setPhone(formatProfilePhone(profile?.phone));");
profileEditorUI=once(profileEditorUI,"value={phone} onChange={(event) => setPhone(event.target.value)} disabled={busy || Boolean(success)}","value={phone} onChange={(event) => setPhone(event.target.value)} onBlur={(event) => setPhone(formatProfilePhone(event.currentTarget.value))} disabled={busy || Boolean(success)}");
// HML-PAX-030/038: validate and format contact numbers only; no auth phone mutation.
const profileContactHelpers="function contactPhoneDigits(value:string):string|null{\n const raw=value.trim();\n if(!/^\\+?[\\d().\\s-]+$/.test(raw))return null;\n const digits=raw.replace(/\\D/g,\"\");\n const international=raw.startsWith(\"+\")||digits.length>11;\n if(international&&!digits.startsWith(\"55\"))return null;\n const local=international?digits.slice(2):digits;\n const dd=Number(local.slice(0,2));\n const validDdd=[11,12,13,14,15,16,17,18,19,21,22,24,27,28,31,32,33,34,35,37,38,41,42,43,44,45,46,47,48,49,51,53,54,55,61,62,63,64,65,66,67,68,69,71,73,74,75,77,79,81,82,83,84,85,86,87,88,89,91,92,93,94,95,96,97,98,99];\n return validDdd.includes(dd)&&/^(?:\\d{2}[2-5]\\d{7}|\\d{2}9\\d{8})$/.test(local)?digits:null;\n}\nfunction maskContactPhone(value:string):string{\n if(!/^\\+?[\\d().\\s-]*$/.test(value))return value;\n const digits=value.replace(/\\D/g,\"\");\n const international=value.startsWith(\"+\")||digits.length>11;\n if(international&&!digits.startsWith(\"55\"))return value;\n const local=international?digits.slice(2):digits;\n if(local.length>11)return value;\n const prefix=international?\"+55\"+(local?\" \":\"\"):\"\";\n if(!local)return prefix;\n if(local.length<=2)return prefix+\"(\"+local;\n const subscriber=local.slice(2);\n const split=subscriber.length===9?5:4;\n return prefix+\"(\"+local.slice(0,2)+\") \"+subscriber.slice(0,split)+(subscriber.length>split?\"-\"+subscriber.slice(split):\"\");\n}\n";
const {contactPhoneDigits,maskContactPhone}=new Function(profileContactHelpers.replace('value:string):string|null','value)').replace('value:string):string','value)')+';return {contactPhoneDigits,maskContactPhone};')();
for(const [value,expected] of [["(87) 99999-1234","87999991234"],["+55 (89) 99999-1234","5589999991234"],["(87) 3333-1234","8733331234"],["(55) 99999-1234","55999991234"],["(20) 99999-1234",null],["(87) 88888-1234",null],["(87) 1999-1234",null],["+1 87999991234",null],["87999991234abc",null],["879999912345",null],["",null]]){assert.equal(contactPhoneDigits(value),expected);if(expected)assert.equal(contactPhoneDigits(maskContactPhone(value)),expected);}
assert.equal(maskContactPhone('87999991234'),'(87) 99999-1234');
assert.equal(maskContactPhone('8733331234'),'(87) 3333-1234');
assert.equal(maskContactPhone('8799999123'),'(87) 9999-9123');
console.log('PASSENGER_CONTACT_PHONE_VALIDATION_VERIFIED');
profileEditorUI=once(profileEditorUI,"const cleanPhone = phone.replace(/\\D/g, \"\");","const cleanPhone = contactPhoneDigits(phone);");
profileEditorUI=once(profileEditorUI,"!/^\\d{10,13}$/.test(cleanPhone)","cleanPhone === null");
profileEditorUI=once(profileEditorUI,"Informe o telefone com DDD (10 a 13 números).","Informe um telefone brasileiro válido, com DDD e número fixo ou celular.");
profileEditorUI=once(profileEditorUI,"onChange={(event) => setPhone(event.target.value)} onBlur={(event) => setPhone(formatProfilePhone(event.currentTarget.value))}","onChange={(event) => setPhone(maskContactPhone(event.target.value))} onBlur={(event) => setPhone(maskContactPhone(event.currentTarget.value))}");
profileEditorUI=once(profileEditorUI,"Telefone com DDD</span>","Telefone de contato com DDD</span><span className=\"mb-2 block text-xs text-[#6B7280]\">Editar este campo não confirma a titularidade do número nem altera o telefone da conta de autenticação.</span>");
// HML-PAX-037: use the existing national IBGE directory; do not rewrite legacy city on name-only edits.
profileEditorUI="import {nationalStates, municipalitiesByUf, municipalityByCode} from \"@/services/places/national-municipalities.mjs\";\n"+profileEditorUI;
profileEditorUI=once(profileEditorUI,"  const [city, setCity] = useState(\"\");","  const [cityUf, setCityUf] = useState(\"\");\n  const [cityCode, setCityCode] = useState(\"\");");
profileEditorUI=once(profileEditorUI,"    setCity(profile?.city ?? \"\");","    setCityUf(\"\");\n    setCityCode(\"\");");
profileEditorUI=once(profileEditorUI,"    const cleanCity = city.trim().replace(/\\s+/g, \" \");","    const selectedCity = cityUf ? municipalityByCode(cityCode) : null;");
profileEditorUI=once(profileEditorUI,"    if (field === \"name\" && (cleanName.length < 2 || cleanName.length > 100 || cleanCity.length > 100)) {\n      setError(\"Informe um nome de 2 a 100 caracteres e uma cidade de até 100 caracteres.\");\n      return;\n    }","    if (field === \"name\" && (cleanName.length < 2 || cleanName.length > 100)) {\n      setError(\"Informe um nome de 2 a 100 caracteres.\");\n      return;\n    }\n    if (field === \"name\" && cityUf && (!selectedCity || selectedCity.uf !== cityUf)) {\n      setError(\"Selecione um município válido do estado escolhido.\");\n      return;\n    }");
profileEditorUI=once(profileEditorUI,"? { name: cleanName, city: cleanCity || null }","? { name: cleanName, ...(selectedCity ? { city: selectedCity.name } : {}) }");
profileEditorUI=once(profileEditorUI,"              <label className=\"block\">\n                <span className=\"mb-2 flex items-center gap-2 text-sm font-bold\"><MapPin size={17} /> Cidade</span>\n                <input autoComplete=\"address-level2\" type=\"text\" maxLength={100}\n                  value={city} onChange={(event) => setCity(event.target.value)} disabled={busy || Boolean(success)}\n                  className=\"w-full rounded-2xl border border-[#DCE0E5] bg-white px-4 py-3 text-[16px] text-[#111827] outline-none focus:border-[#E51B23]\" />\n              </label>","              <section aria-label=\"Município de residência\" className=\"space-y-3\">\n                <p className=\"flex items-center gap-2 text-sm font-bold\"><MapPin size={17} /> Município de residência</p>\n                <p className=\"break-words text-sm text-[#4B5563]\">Cadastro atual: {profile?.city || \"Não informado\"}</p>\n                <label className=\"block\">\n                  <span className=\"mb-1 block text-sm font-semibold\">Estado (UF)</span>\n                  <select value={cityUf} onChange={event => { setCityUf(event.target.value); setCityCode(\"\"); }} disabled={busy || Boolean(success)}\n                    className=\"min-h-12 w-full rounded-2xl border border-[#DCE0E5] bg-white px-3 text-[16px] text-[#111827]\">\n                    <option value=\"\">Manter município atual</option>\n                    {nationalStates.map(state => <option key={state.uf} value={state.uf}>{state.name} ({state.uf})</option>)}\n                  </select>\n                </label>\n                {cityUf && <label className=\"block\">\n                  <span className=\"mb-1 block text-sm font-semibold\">Município</span>\n                  <select required value={cityCode} onChange={event => setCityCode(event.target.value)} disabled={busy || Boolean(success)}\n                    className=\"min-h-12 w-full rounded-2xl border border-[#DCE0E5] bg-white px-3 text-[16px] text-[#111827]\">\n                    <option value=\"\">Selecione o município</option>\n                    {municipalitiesByUf(cityUf).map(row => <option key={row.code} value={row.code}>{row.name}</option>)}\n                  </select>\n                </label>}\n                <p className=\"text-xs text-[#6B7280]\">A lista usa a base IBGE. A UF filtra a seleção; o cadastro atual armazena somente o nome do município. Isso não altera a área de atendimento da APOIS.</p>\n              </section>");
assert.ok(profileEditorUI.includes('...(selectedCity ? { city: selectedCity.name } : {})'));
assert.ok(profileEditorUI.includes('selectedCity.uf !== cityUf'));
assert.doesNotMatch(profileEditorUI,/setCity\(|cleanCity|update_own_profile/);
console.log('PASSENGER_IBGE_PROFILE_SELECTION_PATCHED');
// HML-PAX-038/039: verify the active identity before writing; suppress stale editor feedback and duplicate saves.
profileEditorUI=once(profileEditorUI,"import { useEffect, useState, type FormEvent } from \"react\";","import { useEffect, useRef, useState, type FormEvent } from \"react\";");
profileEditorUI=once(profileEditorUI,"  const [busy, setBusy] = useState(false);","  const [busy, setBusy] = useState(false);\n  const savingRef=useRef(false);\n  const mountedRef=useRef(false);\n  useEffect(()=>{mountedRef.current=true;return ()=>{mountedRef.current=false;};},[]);");
profileEditorUI=once(profileEditorUI,"    setBusy(false);\n  }, [field,","  }, [field,");
profileEditorUI=once(profileEditorUI,"    if (busy || success) return;","    if (busy || success || savingRef.current) return;");
profileEditorUI=once(profileEditorUI,"    setBusy(true);\n    try {","    savingRef.current=true;\n    setBusy(true);\n    try {\n      const {data:verified,error:verificationError}=await supabase.auth.getUser();\n      if(!mountedRef.current)return;\n      if(verificationError||verified.user?.id!==authUserId){setError(\"Não foi possível confirmar a sessão desta conta. Entre novamente e tente salvar.\");return;}\n      const {data:sessionData}=await supabase.auth.getSession();\n      if(!mountedRef.current||sessionData.session?.user.id!==authUserId)return;");
profileEditorUI=once(profileEditorUI,"        if (emailError) throw emailError;\n        setSuccess(","        if (emailError) throw emailError;\n        if(!mountedRef.current)return;\n        const {data:emailSession}=await supabase.auth.getSession();\n        if(!mountedRef.current||emailSession.session?.user.id!==authUserId)return;\n        setSuccess(");
profileEditorUI=once(profileEditorUI,"        await onSaved();\n        setSuccess(","        const {data:updatedSession}=await supabase.auth.getSession();\n        if(!mountedRef.current||updatedSession.session?.user.id!==authUserId)return;\n        await onSaved();\n        if(!mountedRef.current)return;\n        setSuccess(");
profileEditorUI=once(profileEditorUI,"    } catch (cause) {\n      console.error(\"[APOIS Profile] Update rejected\", cause instanceof Error ? cause.message : \"unknown\");","    } catch {\n      if(!mountedRef.current)return;");
profileEditorUI=once(profileEditorUI,"    } finally {\n      setBusy(false);\n    }","    } finally {\n      savingRef.current=false;\n      if(mountedRef.current)setBusy(false);\n    }");
console.log('PASSENGER_PROFILE_VERIFIED_SESSION_BOUNDARY_PATCHED');
// Physical 04/12: new email starts empty; retain existing Auth verification and same-address rejection.
profileEditorUI=once(profileEditorUI,'setEmail(currentEmail);','setEmail("");');
profileEditorUI=once(profileEditorUI,'value={email} onChange={(event) => setEmail(event.target.value)} disabled={busy || Boolean(success)}','placeholder="Digite o novo e-mail" value={email} onChange={(event) => setEmail(event.target.value)} disabled={busy || Boolean(success)}');
profileEditorUI=once(profileEditorUI,'type="submit" disabled={busy} className="flex min-h-12','type="submit" disabled={busy || (isEmail && (!email.trim() || email.trim().toLowerCase() === currentEmail.trim().toLowerCase()))} className="flex min-h-12');
profileEditorUI=once(profileEditorUI,'>Estado (UF)</span>','>Escolha o estado para alterar o município</span>');
profileEditorUI=once(profileEditorUI,'>Manter município atual</option>','>Não alterar município</option>');
assert.ok(profileEditorUI.includes('cleanEmail === currentEmail.trim().toLowerCase()')&&profileEditorUI.includes('setEmail("");')&&profileEditorUI.includes('selectedCity.uf !== cityUf'));
writeFileSync(resolve(root,profileEditor),profilePhoneFormatter+profileContactHelpers+profileEditorUI);
// HML-PAX-050: additional breathing room below the existing top safe area.
const photoPath='src/components/profile/PassengerProfilePhoto.tsx';
let compactPhoto=once(read(photoPath),'data-apois-passenger-profile-photo-qa216="true" className="mb-4 flex flex-col items-center gap-2"','data-apois-passenger-profile-photo-qa216="true" className="mb-2 mt-3 flex flex-col items-center gap-1"');
compactPhoto=once(compactPhoto,'className="relative h-24 w-24"','className="relative h-20 w-20"');
compactPhoto=once(compactPhoto,'className="flex h-24 w-24 items-center justify-center','className="flex h-20 w-20 items-center justify-center');
writeFileSync(resolve(root,photoPath),compactPhoto);
const walletPath='src/routes/_authenticated.carteira.tsx';
let walletUI=read(walletPath);
walletUI=once(walletUI,'Atualizado em {latestUpdate}','Última atualização do registro: {latestUpdate}');
walletUI=once(walletUI,'className="rounded-[26px] bg-[#E51B23] px-5 py-6 text-white shadow-[0_12px_28px_rgba(229,27,35,0.17)]"','className="rounded-[18px] bg-[#E51B23] px-4 py-4 text-white"');
walletUI=once(walletUI,'mt-4 break-words text-[34px] font-black tabular-nums tracking-tight','mt-2 break-words text-[30px] font-bold tabular-nums tracking-tight');
walletUI=once(walletUI,'>Forma de pagamento</h2>','>Forma de pagamento selecionada</h2>');
assert.ok(walletUI.includes('formatMoney(wallet.balance)')&&walletUI.includes('wallet.updatedAt')&&walletUI.includes('paymentService.getCancellationFees(domainUserId)'));
writeFileSync(resolve(root,walletPath),walletUI);
console.log('APOIS_AUTOMATIC_SEARCH_AND_CATEGORY_IMAGE_UX_V1');
