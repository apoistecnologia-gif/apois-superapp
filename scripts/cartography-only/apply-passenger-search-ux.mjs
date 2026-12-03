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
const cnefeClientPath='src/services/places/cnefe-search-client.mjs';
const cnefeClient=readFileSync(resolve(here,'../hml-map-migration/cnefe-search-client.mjs'),'utf8');
// Reuse the authenticated original session and the existing trusted maps origin.
assert.ok(service.includes('import { MAPS_ORIGIN, isOriginalSession }'));
service='import {createOsmV2SearchClient} from "./osm-v2-search-client.mjs";\n'+service;
service=once(service,'search:(account,query,limit,signal)=>createHmlRegionalAssets({origin:MAPS_ORIGIN,account,session}).search(query,limit,signal),',`search:(account,query,limit,signal,bias)=>import.meta.env["VITE_APOIS_OSM_SEARCH_V2"]==="true"
    ?createOsmV2SearchClient({origin:MAPS_ORIGIN,session:async()=>{const s=await session();return s?{account:s.user.id,token:s.access_token}:null;}})(account,query,limit,signal,bias)
    :createHmlRegionalAssets({origin:MAPS_ORIGIN,account,session}).search(query,limit,signal),`);
service=once(service,'origin:import.meta.env["VITE_SUPABASE_URL"],transport:"supabase-edge",publishableKey:import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"],session:cnefeSession,geographic:import.meta.env["VITE_APOIS_CNEFE_GEOGRAPHIC_HML"] === "true"','origin:MAPS_ORIGIN,transport:"regional",session:cnefeSession');
service=once(service,'import { createScopedPlacesCoordinator } from "./scoped-places-coordinator.mjs";','import { createAutomaticPlacesCoordinator } from "./automatic-places.mjs";');
service=once(service,'const core=createScopedPlacesCoordinator({regional,...(cnefe?{cnefe}:{}),enabled:cnefeEnabled});','const core=createAutomaticPlacesCoordinator({regional,...(cnefe?{cnefe}:{}),enabled:cnefeEnabled,session:cnefeSession});');
service=once(service,'  public setSearchMunicipality(code:string|null):void{core.setMunicipality(code);}','');
ui=once(ui,'import {cnefeEnabled} from "@/services/places/places-service";\nimport {CNEFE_MUNICIPALITIES} from "@/services/places/scoped-places-coordinator.mjs";\n','');
ui=once(ui,'  const [searchMunicipality,setSearchMunicipality]=useState("");\n  useEffect(()=>{placesService.setSearchMunicipality(null);return ()=>placesService.setSearchMunicipality(null);},[]);','');
const a=ui.indexOf('{cnefeEnabled&&<label'),b=ui.indexOf('</label>}',a);
assert.ok(a>=0&&b>a&&ui.indexOf('{cnefeEnabled&&<label',a+1)===-1);
ui=ui.slice(0,a)+ui.slice(b+'</label>}'.length);
ui='import {nationalStates,municipalitiesByUf,municipalityByCode,isRegionalCartographyUf} from "@/services/places/national-municipalities.mjs";\n'+ui;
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
  <summary className="cursor-pointer font-medium">Pesquisar por estado e cidade</summary>
  <div className="mt-2 grid grid-cols-2 gap-2">
    <label className="min-w-0 text-xs">Estado
      <select aria-label="Estado" className="mt-1 w-full rounded-md bg-[#2a2a2a] p-2 text-white" value={directoryUf} disabled={isSelecting} onChange={e=>{setDirectoryUf(e.target.value);setDirectoryCode("");}}>
        <option value="">Selecione</option>
        {nationalStates.map(s=><option key={s.uf} value={s.uf}>{s.name} ({s.uf})</option>)}
      </select>
    </label>
    <label className="min-w-0 text-xs">Município
      <select aria-label="Município" className="mt-1 w-full rounded-md bg-[#2a2a2a] p-2 text-white" value={directoryCode} disabled={!directoryUf||isSelecting} onChange={e=>{
        const code=e.target.value;setDirectoryCode(code);
        const city=municipalityByCode(code);
        if(city&&city.uf===directoryUf){setQuery(city.name+" "+city.uf);}
      }}>
        <option value="">Selecione</option>
        {municipalitiesByUf(directoryUf).map(c=><option key={c.code} value={c.code}>{c.name}</option>)}
      </select>
    </label>
  </div>
  {directoryCode&&!isRegionalCartographyUf(directoryUf)?<p role="status" className="mt-2 text-xs text-amber-200">Município disponível no cadastro nacional. A cartografia detalhada desta região ainda não está disponível.</p>:<p className="mt-2 text-xs text-white/70">Seleção opcional. Você também pode digitar uma rua, local ou cidade diretamente.</p>}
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
  latestPickupFixRef.current=location;
  latestPickupAccountRef.current=pickupAccount;`);
pickupHook=once(pickupHook,'    const now = Date.now();',`    const requestAccount=latestPickupAccountRef.current;
    const stillCurrent=()=>!!requestAccount&&requestAccount===latestPickupAccountRef.current&&!!latestPickupFixRef.current&&distanceMeters(location,latestPickupFixRef.current)<=25;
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
  const referenceCurrent=!!pickupAccount&&pickupAccount===referenceAccountRef.current&&!!location&&!!lastGeocodeRef.current&&distanceMeters(lastGeocodeRef.current,location)<40;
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
for(const [p,s] of [[sp,service],[up,ui],[cp,cat],[hp,home],[hookPath,hook],[cnefeClientPath,cnefeClient]])writeFileSync(resolve(root,p),s);
for(const name of ['automatic-places.mjs','automatic-places.d.mts','osm-v2-search-client.mjs','osm-v2-search-client.d.mts','national-municipalities.mjs','national-municipalities.d.mts','national-municipality-data.mjs']){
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
writeFileSync(resolve(root,historyPath),history);
// HML-PAX-035: case center palette and safe area, preserving support calls.
const casePath='src/components/ApoisCaseCenter.tsx';
let caseUI=read(casePath);
for(const [from,to] of [["min-h-full bg-[#090B0E] px-4 pb-24 pt-5 text-white","min-h-full bg-[#F7F7F8] px-4 pb-24 pt-[max(20px,calc(env(safe-area-inset-top)+16px))] text-[#111827]"],["border-white/20","border-[#E2E4E8]"],["border-white/10","border-[#E2E4E8]"],["bg-zinc-900","bg-white"],["border-zinc-600","border-[#D7DBE0]"],["border-zinc-700","border-[#E2E4E8]"],["bg-zinc-800","bg-[#F7F7F8]"],["text-zinc-400","text-[#626B78]"],["text-red-300","text-[#B91C1C]"],["bg-red-950/40","bg-[#FFF1F2]"],["bg-red-950/50","bg-[#FFF1F2] text-[#B91C1C]"],["bg-[#E00029] font-bold","bg-[#E51B23] text-white font-bold"],["bg-[#E00029] text-sm font-bold","bg-[#E51B23] text-white text-sm font-bold"],["border-[#E00029]/30","border-[#E51B23]/30"]]){
 assert.ok(caseUI.includes(from),'case center palette drift '+from);
 caseUI=caseUI.replaceAll(from,to);
}
assert.ok(caseUI.includes('apois_open_ride_case')&&caseUI.includes('apois_case_reply')&&caseUI.includes('apois_case_register_evidence'));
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
writeFileSync(resolve(root,profileEditor),profilePhoneFormatter+profileContactHelpers+profileEditorUI);
// HML-PAX-050: additional breathing room below the existing top safe area.
const photoPath='src/components/profile/PassengerProfilePhoto.tsx';
writeFileSync(resolve(root,photoPath),once(read(photoPath),"data-apois-passenger-profile-photo-qa216=\"true\" className=\"mb-4 flex flex-col items-center gap-2\"","data-apois-passenger-profile-photo-qa216=\"true\" className=\"mb-4 mt-3 flex flex-col items-center gap-2\""));
console.log('APOIS_AUTOMATIC_SEARCH_AND_CATEGORY_IMAGE_UX_V1');
