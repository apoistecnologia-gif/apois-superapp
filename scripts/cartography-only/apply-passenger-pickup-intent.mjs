// HML-PAX-013: run after signed-review overlay, only in disposable Passenger workspace.
// Preserve GPS, auth and dispatch eligibility. Fare requests mirror the chosen category details.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
assert.ok(root.replaceAll('\\','/').endsWith('/.work/corridas'));
const read=p=>readFileSync(resolve(root,p),'utf8');
const one=(s,a,b)=>{assert.equal(s.split(a).length,2,'pickup intent anchor drift: '+a.slice(0,120));return s.replace(a,()=>b)};
const re=(s,a,b)=>{const m=[...s.matchAll(a)];assert.equal(m.length,1,'pickup intent regex drift: '+a);return s.replace(m[0][0],()=>b(m[0]))};
const changes=new Map();
function edit(p,fn){const s=read(p),t=fn(s);assert.notEqual(t,s,p);changes.set(p,t);}
edit('src/hooks/use-pickup-address.tsx',s=>{
 assert.ok(s.includes('referenceAccountRef')&&s.includes('APOIS_NATIVE_GEOCODER_RECOVERY_V1'));
 s='import {chooseManualPickup,clearPickupChoice,resolvePickup,emptyPickupChoice,type PickupPoint,type ManualPickupPoint} from "@/lib/pickup-intent";\n'+s;
 s=one(s,'interface PickupAddressContextType {','interface PickupAddressContextType {\n  effectivePickup: PickupPoint|null;\n  manualPickup: ManualPickupPoint|null;\n  pickupIntent: string;\n  selectManualPickup: (point:ManualPickupPoint&{source:string})=>void;\n  clearManualPickup: ()=>void;');
 s=one(s,'  const pickupAccount=pickupUser?.id??null;',[
 '  const pickupAccount=pickupUser?.id??null;',
 '  const [pickupChoice,setPickupChoice]=useState(emptyPickupChoice);',
 '  const {manual:manualPickup,point:effectivePickup,intent:pickupIntent}=resolvePickup(pickupChoice,pickupAccount,location);',
 '  const clearManualPickup=useCallback(()=>setPickupChoice(clearPickupChoice),[]);',
 '  const selectManualPickup=useCallback((point:ManualPickupPoint&{source:string})=>{',
 '    const validated=chooseManualPickup(emptyPickupChoice,pickupAccount,point);',
 '    setPickupChoice(previous=>({account:validated.account,revision:previous.revision+1,point:validated.point}));',
 '  },[pickupAccount]);',
 '  useEffect(()=>{setPickupChoice(previous=>previous.account&&previous.account!==pickupAccount?clearPickupChoice(previous):previous);},[pickupAccount]);'
 ].join('\n'));
 for(const [field,value] of Object.entries({address:'formattedAddress',pickupLabel:'label',pickupShortLabel:'label',pickupPlaceId:'placeId'})){
  s=one(s,'        '+field+': referenceCurrent?'+field+':null,','        '+field+': manualPickup?.'+value+'??(referenceCurrent?'+field+':null),');
 }
 s=one(s,'        isLoading,\n        status,\n        error,\n        refreshAddress,','        effectivePickup,manualPickup,pickupIntent,selectManualPickup,clearManualPickup,\n        isLoading:manualPickup?false:isLoading,\n        status:manualPickup?"success":status,\n        error:manualPickup?null:error,\n        refreshAddress,');
 return s;
});
edit('src/hooks/use-route.tsx',s=>{
 assert.ok(s.includes('APOIS_REPORT09_ROUTE_CURRENT_V1')&&s.includes('APOIS_RIDE_GPS_STABILITY_V1'));
 s=one(s,'import { useLocation } from "@/hooks/use-location";','import { usePickupAddress } from "@/hooks/use-pickup-address";\nimport {currentPickupRoute} from "@/lib/pickup-intent";');
 s=one(s,'  const { location } = useLocation();','  const {effectivePickup:location,manualPickup,pickupIntent}=usePickupAddress();\n  const livePickupIntent=useRef(pickupIntent);\n  livePickupIntent.current=pickupIntent;\n  const [routePickupIntent,setRoutePickupIntent]=useState("");');
 s=one(s,'const routeIsCurrent = Boolean(!hasUnrecoveredRouteError && route && location && destination','const routeIsCurrent = Boolean(currentPickupRoute(routePickupIntent,pickupIntent,manualPickup,route?.origin??null) && !hasUnrecoveredRouteError && route && location && destination');
 s=one(s,'    const generation=++routeGenerationRef.current;','    if(livePickupIntent.current!==pickupIntent)return;\n    const generation=++routeGenerationRef.current;');
 s=one(s,'intent: JSON.stringify([destination.latitude, destination.longitude,','intent: JSON.stringify([pickupIntent,destination.latitude, destination.longitude,');
 s=one(s,'const intent = destination ? JSON.stringify([destination.latitude, destination.longitude,','const intent = destination ? JSON.stringify([pickupIntent,destination.latitude, destination.longitude,');
 assert.equal(s.split('if (generation !== routeGenerationRef.current) return;').length,3);
 s=s.replaceAll('if (generation !== routeGenerationRef.current) return;','if (generation !== routeGenerationRef.current || livePickupIntent.current!==pickupIntent) return;');
 s=one(s,'      setRoute(newRoute);','      setRoutePickupIntent(pickupIntent);\n      setRoute(newRoute);');
 s=one(s,'  }, [location, destination, orderedStops]);','  }, [location, destination, orderedStops,pickupIntent]);');
 s=one(s,'        route,\n        status,','        route: location&&destination&&routePickupIntent===pickupIntent?route:null,\n        status,');
 return s;
});
edit('src/routes/_authenticated.buscar-destino.tsx',s=>{
 assert.ok(s.includes('APOIS_REPORT13_HISTORY_SELECTION_V1')&&s.includes('regionalCandidateRef')&&s.includes('isCartographySession'));
 s=one(s,'    stop: search["stop"] === true || search["stop"] === "true",','    stop: search["stop"] === true || search["stop"] === "true",\n    ...(search["pickup"]===true||search["pickup"]==="true"?{pickup:true as const}:{}),');
 s=one(s,'  const { stop: isStopSelection } = Route.useSearch();','  const {stop,pickup}=Route.useSearch();\n  const isPickupSelection=pickup===true;\n  const isStopSelection=stop&&!isPickupSelection;');
 s=one(s,'  const { pickupLabel } = usePickupAddress();','  const {pickupLabel,effectivePickup,selectManualPickup,clearManualPickup}=usePickupAddress();');
 s='import {offerUnmappedPoint,acceptsUnmappedPoint,canOfferUnmappedPoint,unmappedReference,UNMAPPED_LABEL,normalizeAddressNumber,confirmedAddressNumber,withConfirmedAddressNumber,type UnmappedOffer} from "@/lib/pickup-intent";\n'+s;
 s=one(s,'  const selectionCenterRef = useRef<{ lat: number; lng: number } | null>(null);','  const selectionCenterRef = useRef<{ lat: number; lng: number } | null>(null);\n  const unmappedOfferRef=useRef<UnmappedOffer|null>(null);\n  const [unmappedOffered,setUnmappedOffered]=useState(false);');
 s=one(s,'    selectionCenterRef.current = point;','    const previous=selectionCenterRef.current;\n    if(!point||!previous||point.lat!==previous.lat||point.lng!==previous.lng){mapRequestSequenceRef.current++;unmappedOfferRef.current=null;setUnmappedOffered(false);setMapSelectionFeedback(null);}\n    selectionCenterRef.current = point;');
 s=one(s,'  const handleClose = () => {','  const handleClose = () => {\n    mapRequestSequenceRef.current++;unmappedOfferRef.current=null;setUnmappedOffered(false);');
 s=one(s,'if(!isPickingOnMap)setMapSelectionFeedback(null);','if(!isPickingOnMap){setMapSelectionFeedback(null);unmappedOfferRef.current=null;setUnmappedOffered(false);}');
 s=one(s,'const completeAddressSelection=(details: DestinationAddress): boolean => {','const completeAddressSelection=(details: DestinationAddress,confirmedOnMap=false): boolean => {');
 s=one(s,'    let historySaved=false;',[ 
 '    if(isPickupSelection){',
 '      if(!confirmedOnMap){',
 '        regionalCandidateRef.current=null;mapRequestSequenceRef.current++;',
 '        selectionCenterRef.current=null;setMapSelectionCenter(null);',
 '        setRegionalCandidateCenter({lat:details.latitude,lng:details.longitude});',
 '        setIsBottomSheetOpen(false);setIsPickingOnMap(true);return false;',
 '      }',
 '      selectManualPickup(details);handleClose();return true;',
 '    }',
 '    if(confirmedOnMap&&details.source==="map_selection"&&details.formattedAddress===UNMAPPED_LABEL){handleFinalSelection(details);return true;}',
 '    let historySaved=false;'
 ].join('\n'));
 s=one(s,'const beginSaving=(target:"home"|"briefcase"|"heart")=>{','const beginSaving=(target:"home"|"briefcase"|"heart")=>{\n    if(isPickupSelection){inputRef.current?.focus();return;}');
 s=one(s,'      // Reuse the existing authenticated reverse-geocoding service; no new provider.',`      const pickupBefore=(await cartographySupabase.auth.getSession()).data.session;
      if(!pickupBefore||!isCartographySession(pickupBefore))throw Error("geocode_authentication_required");
      const pendingOffer=unmappedOfferRef.current;
      unmappedOfferRef.current=null;setUnmappedOffered(false);
      const confirmedUnmapped=!saveTarget&&acceptsUnmappedPoint(pendingOffer,point,pickupBefore,requestId);
      // Reuse the existing authenticated reverse-geocoding service; no new provider.`.replaceAll("\\n","\n"));
 s=one(s,'const address = await geocodingService.resolvePickupAddress(point).catch','const address = confirmedUnmapped ? unmappedReference() : await geocodingService.resolvePickupAddress(point).catch');
 s=one(s,'        return fallback;\n      });','        return fallback;\n      }).catch((error:unknown)=>{if(canOfferUnmappedPoint(error,!!saveTarget))return null;throw error;});');
 s=one(s,'      const stillCurrent = selectionCenterRef.current;','      const after=(await cartographySupabase.auth.getSession()).data.session;\n      if(!after||!isCartographySession(after)||after.user.id!==pickupBefore.user.id||after.access_token!==pickupBefore.access_token)throw Error("geocode_authentication_required");\n      const stillCurrent = selectionCenterRef.current;');
 s=one(s,'      const formattedAddress = String(address.address || address.label || "").trim();',`      if(!address){
        unmappedOfferRef.current=offerUnmappedPoint(point,after,requestId);
        setUnmappedOffered(true);
        setMapSelectionFeedback("Endereço não identificado. Confira o marcador e confirme o ponto. A disponibilidade de corrida será verificada separadamente.");
        return;
      }
      const formattedAddress = String(address.address || address.label || "").trim();`);
 s=one(s,'isResolvingMapSelection ? "Identificando endereço..." : isStopSelection ? "Confirmar parada" : "Confirmar destino"','isResolvingMapSelection ? "Identificando endereço..." : unmappedOffered?"Confirmar ponto sem endereço":isStopSelection ? "Confirmar parada" : "Confirmar destino"');
 s=one(s,'if (completeAddressSelection(details)) {','if (completeAddressSelection(details,true)) {');
 s=one(s,'toast.success(isStopSelection ? "Parada selecionada no mapa." : "Destino selecionado no mapa.");','toast.success(isPickupSelection?"Embarque selecionado no mapa.":isStopSelection ? "Parada selecionada no mapa." : "Destino selecionado no mapa.");');
 s=one(s,'unmappedOffered?"Confirmar ponto sem endereço":isStopSelection ? "Confirmar parada" : "Confirmar destino"','unmappedOffered?"Confirmar ponto sem endereço":isPickupSelection?"Confirmar embarque":isStopSelection ? "Confirmar parada" : "Confirmar destino"');
 s=one(s,'{isStopSelection ? "Adicionar Parada" : "Para onde vamos?"}','{isPickupSelection?"Alterar embarque":isStopSelection ? "Adicionar Parada" : "Para onde vamos?"}');
 s=one(s,'placeholder={isStopSelection ? "Onde parar?" : "Para onde vamos?"}','placeholder={isPickupSelection?"Onde deseja embarcar?":isStopSelection ? "Onde parar?" : "Para onde vamos?"}');
 s=one(s,'origin={regionalCandidateCenter??undefined}','origin={regionalCandidateCenter??(isPickupSelection&&effectivePickup?{lat:effectivePickup.latitude,lng:effectivePickup.longitude}:undefined)}');
 s=one(s,'{searchPickupDisplay(pickupLabel,searchPickupLocation.location,searchPickupLocation.isLoading,searchPickupLocation.error)}','{searchPickupDisplay(pickupLabel,effectivePickup,searchPickupLocation.isLoading,searchPickupLocation.error)}');
 s=one(s,'<details className="mb-1 rounded-lg border border-white/15 px-3 py-2 text-sm text-white">','{isPickupSelection&&<button type="button" data-apois-use-automatic-pickup="true" onClick={()=>{clearManualPickup();void searchPickupLocation.refreshLocation();handleClose();}} className="mb-2 min-h-11 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm font-bold text-[#111827]">Usar minha localização automática</button>}\n<details className="mb-1 rounded-lg border border-white/15 px-3 py-2 text-sm text-white">');
 // Physical QA 04/12: the original shortcut is white-on-white / undiscoverable.
 // Preserve the exact event handler (including the camera-reset sequence).
 const mapEntry='                      setMapSelectionCenter(null);\n                      setIsBottomSheetOpen(false);\n                      setIsPickingOnMap(true);';
 assert.equal(s.split(mapEntry).length,2,'manual map entry drift');
 const entryAt=s.indexOf(mapEntry),buttonAt=s.lastIndexOf('<button',entryAt),buttonEnd=s.indexOf('</button>',entryAt);
 assert.ok(buttonAt>=0&&buttonEnd>entryAt,'manual map button boundaries');
 const oldButton=s.slice(buttonAt,buttonEnd+9);
 const handlerEnd=oldButton.indexOf('}}',oldButton.indexOf(mapEntry));
 assert.ok(handlerEnd>0,'manual map handler close');
 const openEnd=oldButton.indexOf('>',handlerEnd+2);
 assert.ok(openEnd>handlerEnd,'manual map opening tag');
 let opening=oldButton.slice(0,openEnd+1);
 opening=re(opening,/className="[^"]*"/g,()=> 'className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-[#D7DBE0] bg-white px-3 py-2 text-left text-[#171B23]"');
 opening=opening.replace('<button','<button data-apois-map-picker-visible="true"');
 const newButton=opening+'<MapPin aria-hidden="true" className="h-6 w-6 shrink-0 text-[#E51B23]" /><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-[#171B23]">Selecionar no mapa</span><span className="block text-xs text-[#586272]">Arraste o mapa para marcar o local desejado.</span></span></button>';
 s=s.slice(0,buttonAt)+newButton+s.slice(buttonEnd+9);
 const label='{searchPickupDisplay(pickupLabel,effectivePickup,searchPickupLocation.isLoading,searchPickupLocation.error)}';
 const labelAt=s.indexOf(label),tagAt=s.lastIndexOf('<',labelAt),tagEnd=s.indexOf('>',tagAt);
 assert.ok(tagAt>=0&&tagEnd<labelAt,'pickup label boundaries');
 const tag=s.slice(tagAt,tagEnd+1);
 const wrapped=tag.replace(/\btruncate\b/g,'whitespace-normal break-words leading-snug');
 s=s.slice(0,tagAt)+wrapped+s.slice(tagEnd+1);
 // Directory was inserted using dark-theme classes on the official light sheet.
 s=one(s,'<details className="mb-1 rounded-lg border border-white/15 px-3 py-2 text-sm text-white">','<details className="mb-2 rounded-xl border border-[#D7DBE0] bg-white px-3 py-2 text-sm text-[#171B23]">');
 s=one(s,'className="cursor-pointer font-semibold">Cidade da busca · alterar','className="cursor-pointer rounded-md py-3 font-bold text-[#171B23] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B91C1C]">Cidade da busca · alterar');
 assert.equal(s.split('bg-[#2a2a2a] p-2 text-white').length,3,'directory select style drift');
 s=s.replaceAll('bg-[#2a2a2a] p-2 text-white','min-h-11 border border-[#D7DBE0] bg-white p-2 text-base text-[#171B23] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B91C1C]');
 s=one(s,'text-xs text-amber-200','text-xs text-[#92400E]');
 s=one(s,'text-xs text-white/70">Escolha outra cidade ou digite a rua junto com o município. Sem seleção, a busca prioriza sua região.','text-xs text-[#586272]">Para buscar em outra cidade, digite o endereço ou estabelecimento seguido da cidade e da UF.');
 // Normal informational state, not a failure; keep explicit confirmation.
 s=one(s,'role="alert" data-apois-map-selection-feedback="true"','role={unmappedOffered?"status":"alert"} data-apois-map-selection-feedback="true"');
 s=one(s,'className="pointer-events-none absolute inset-x-4 top-[max(52px,calc(env(safe-area-inset-top)+12px))] z-[60] rounded-xl border border-red-200 bg-white p-3 text-sm font-medium text-[#8B1C1C] shadow-lg"','className={unmappedOffered?"pointer-events-none absolute inset-x-4 top-[max(52px,calc(env(safe-area-inset-top)+12px))] z-[60] rounded-xl border border-[#D7DBE0] bg-white p-3 text-sm font-medium text-[#171B23] shadow-lg":"pointer-events-none absolute inset-x-4 top-[max(52px,calc(env(safe-area-inset-top)+12px))] z-[60] rounded-xl border border-red-200 bg-white p-3 text-sm font-medium text-[#8B1C1C] shadow-lg"}');

 // BHO9: a numbered address or explicit no-number declaration is mandatory
 // for every manually confirmed ride point. Coordinates remain the confirmed map pin.
 s=one(s,'  const [isPickingOnMap, setIsPickingOnMap] = useState(false);',
   '  const [isPickingOnMap, setIsPickingOnMap] = useState(false);\n  const [destinationHouseNumber,setDestinationHouseNumber]=useState("");\n  useEffect(()=>{if(!isPickingOnMap)setDestinationHouseNumber("");},[isPickingOnMap]);');
 const pickupBranch=[
 '    if(isPickupSelection){',
 '      if(!confirmedOnMap){',
 '        regionalCandidateRef.current=null;mapRequestSequenceRef.current++;',
 '        selectionCenterRef.current=null;setMapSelectionCenter(null);',
 '        setRegionalCandidateCenter({lat:details.latitude,lng:details.longitude});',
 '        setIsBottomSheetOpen(false);setIsPickingOnMap(true);return false;',
 '      }',
 '      selectManualPickup(details);handleClose();return true;',
 '    }',
 '    if(confirmedOnMap&&details.source==="map_selection"&&details.formattedAddress===UNMAPPED_LABEL){handleFinalSelection(details);return true;}'
 ].join('\n');
 s=one(s,pickupBranch,[
 '    const directAddress=!confirmedOnMap&&details.source==="ibge_cnefe_address"&&details.requiresConfirmation===false&&/^cnefe2022:address:[0-9]{7}:[0-9]+:[0-4]$/.test(details.placeId);',
 '    if(!confirmedOnMap&&!directAddress){',
 '      regionalCandidateRef.current=null;mapRequestSequenceRef.current++;',
 '      selectionCenterRef.current=null;setMapSelectionCenter(null);',
 '      setDestinationHouseNumber(confirmedAddressNumber(details.formattedAddress)??normalizeAddressNumber(details.components?.numero??"")??"");',
 '      setRegionalCandidateCenter({lat:details.latitude,lng:details.longitude});',
 '      setIsBottomSheetOpen(false);setIsPickingOnMap(true);return false;',
 '    }',
 '    const number=normalizeAddressNumber(directAddress?details.components?.numero:destinationHouseNumber);',
 '    if(!number){setMapSelectionFeedback("Informe o número do local ou selecione Sem número.");return false;}',
 '    details=withConfirmedAddressNumber(details,number);',
 '    if(isPickupSelection){selectManualPickup(details);handleClose();return true;}',
 '    if(details.source==="map_selection"&&details.formattedAddress.startsWith(UNMAPPED_LABEL+" · ")){handleFinalSelection(details);return true;}'
 ].join('\n'));
 const confirmAt=s.indexOf('onClick={() => void handleConfirmMapSelection()}');
 const pinAt=s.indexOf('{/* PIN central fixo quando escolhendo no mapa */}');
 assert.ok(pinAt>=0&&confirmAt>pinAt);
 const btn=[...s.slice(pinAt,confirmAt).matchAll(/<(?:button|Button)\b/g)].at(-1);
 assert.ok(btn&&btn.index!==undefined,'BHO9 mandatory number confirmation button');
 const insertAt=pinAt+btn.index;
 const field='<div data-apois-destination-house-number="true" data-apois-number-required="true" className="mb-2 rounded-xl border border-[#D7DBE0] bg-white p-2 text-[#171B23]"><label className="block text-xs font-bold" htmlFor="apois-confirmed-address-number">Número do local (obrigatório)</label><div className="mt-1 flex gap-2"><input id="apois-confirmed-address-number" aria-label="Número da residência" aria-required="true" autoComplete="off" inputMode="text" maxLength={9} value={destinationHouseNumber} disabled={isResolvingMapSelection} onChange={e=>setDestinationHouseNumber(e.target.value.slice(0,9))} placeholder="Ex.: 125 ou 125A" className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 text-base text-[#171B23]"/><button type="button" aria-pressed={destinationHouseNumber==="s/n"} disabled={isResolvingMapSelection} onClick={()=>setDestinationHouseNumber(destinationHouseNumber==="s/n"?"":"s/n")} className={destinationHouseNumber==="s/n"?"min-h-11 shrink-0 rounded-lg bg-[#B91C1C] px-3 text-sm font-bold text-white":"min-h-11 shrink-0 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm font-bold text-[#171B23]"}>Sem número</button></div><span className="mt-1 block text-xs text-[#586272]">Ajuste o marcador exatamente na entrada. O número informado é uma referência; não muda a posição do marcador.</span></div>\n';
 s=s.slice(0,insertAt)+field+s.slice(insertAt);
 // The number field must not leave the map confirmation under the Android IME.
 // While editing, freeze the pin and hide the CTA; require an explicit confirm
 // after the keyboard closes and the camera settles.
 s=one(s,'const [destinationHouseNumber,setDestinationHouseNumber]=useState("");','const [destinationHouseNumber,setDestinationHouseNumber]=useState("");\n  const [numberEditing,setNumberEditing]=useState(false);');
 s=one(s,'if(!isPickingOnMap)setDestinationHouseNumber("");','if(!isPickingOnMap){setDestinationHouseNumber("");setNumberEditing(false);}');
 s=one(s,'onChange={e=>setDestinationHouseNumber(e.target.value.slice(0,9))}','onFocus={()=>setNumberEditing(true)} onBlur={()=>setNumberEditing(false)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();e.currentTarget.blur();}}} onChange={e=>setDestinationHouseNumber(e.target.value.slice(0,9))}');
 s=one(s,'<Button\n            onClick={() => void handleConfirmMapSelection()}','{numberEditing?<button type="button" className="min-h-11 w-full rounded-xl bg-[#B91C1C] font-bold text-white" onPointerDown={e=>e.preventDefault()} onClick={()=>{(document.getElementById("apois-confirmed-address-number") as HTMLInputElement|null)?.blur();setNumberEditing(false);}}>Concluir número</button>:null}\n          <Button\n            style={numberEditing?{display:"none"}:undefined}\n            onClick={() => void handleConfirmMapSelection()}');
 // Limit bottom controls to the visible viewport. Existing map idle guard
 // remains authoritative after the keyboard resizes the map.
 const fieldAt=s.indexOf('data-apois-number-required="true"'),footerAt=s.lastIndexOf('<div className="fixed',fieldAt);
 assert.ok(footerAt>=0&&fieldAt-footerAt<1500,'number panel owner');
 const footerEnd=s.indexOf('>',footerAt),footerTag=s.slice(footerAt,footerEnd);
 assert.ok(!footerTag.includes('style='),'selection footer already has inline style');
 s=s.slice(0,footerAt)+footerTag+' data-apois-number-panel="true" style={{bottom:"max(12px, env(safe-area-inset-bottom))",maxHeight:"min(48dvh, 260px)",overflowY:"auto",overscrollBehavior:"contain"}}'+s.slice(footerEnd);

 s=one(s,'  const handleConfirmMapSelection = async () => {\n    setMapSelectionFeedback(null);','  const handleConfirmMapSelection = async () => {\n    setMapSelectionFeedback(null);\n    if(!normalizeAddressNumber(destinationHouseNumber)){setMapSelectionFeedback("Informe o número do local ou selecione Sem número.");return;}');
 s=one(s,'if (saveAddress(details, saveTarget)) {','if (saveAddress(withConfirmedAddressNumber(details,normalizeAddressNumber(destinationHouseNumber)!), saveTarget)) {');
 s=one(s,'placeholder={isPickupSelection?"Onde deseja embarcar?":isStopSelection ? "Onde parar?" : "Para onde vamos?"}','placeholder={isPickupSelection?"Onde deseja embarcar?":isStopSelection ? "Onde parar?" : "Rua, número ou estabelecimento"}');

 // Keep OSM attribution above the selection CTA and Android navigation bar.
 // Scope exclusively to the existing full-screen selection map.
 const selectionWrapper='<div data-apois-report12-selection-map="true" className="absolute inset-0 z-[1] min-h-0">';
 s=one(s,selectionWrapper,selectionWrapper+'<style>{`[data-apois-report12-selection-map="true"] .maplibregl-ctrl-bottom-right { bottom: max(88px, calc(env(safe-area-inset-bottom) + 88px)); } [data-apois-report12-selection-map="true"] .maplibregl-ctrl-attrib { color: #374151; background: rgba(255,255,255,.95); }`}</style>');

 assert.ok(s.includes('data-apois-map-picker-visible="true"')&&s.includes('Confirmar ponto sem endereço')&&s.includes('setMapSelectionCenter(null)'));

 return s;
});
// Reject legacy/unconfirmed direct shortcuts at the central destination setter.
edit('src/hooks/use-destination.tsx',s=>{
 s='import {confirmedAddressNumber} from "@/lib/pickup-intent";\nimport {toast as addressToast} from "sonner";\n'+s;
 s=one(s,'const [destination, setDestination] = useState<Destination | null>(null);','const [destination, setDestinationValue] = useState<Destination | null>(null);\n  const setDestination=(next:Destination|null)=>{if(next&&!confirmedAddressNumber(next.formattedAddress)){addressToast.error("Confirme o número e o ponto exato na busca de endereço.");return;}setDestinationValue(next);};');
 return s;
});
edit('src/routes/_authenticated.inicio.tsx',s=>{
 // If the historical quick shortcut survives the approved home overlays,
 // an old favorite must return to the picker instead of silently doing nothing.
 if(s.includes('const fav = type === "home" ? homeFav : workFav;')){
   s='import {confirmedAddressNumber as confirmedShortcutNumber} from "@/lib/pickup-intent";\n'+s;
   s=one(s,'    if (fav) {','    if (fav&&confirmedShortcutNumber(fav.formattedAddress)) {');
 }

 s=one(s,'  const {permissionState:homePickupPermission}=useLocation();','  const {permissionState:homePickupPermission}=useLocation();\n  const {effectivePickup,manualPickup,pickupIntent,clearManualPickup}=usePickupAddress();');
 s=one(s,'<PassengerMap recenterNonce={mapRecenterNonce}','<PassengerMap recenterNonce={mapRecenterNonce} pickupRevision={pickupIntent}');
 s=one(s,'origin={location ? { lat: location.latitude, lng: location.longitude } : undefined}','origin={effectivePickup ? { lat: effectivePickup.latitude, lng: effectivePickup.longitude } : undefined}');
 s=one(s,'aria-label="Centralizar minha localização"','aria-label={manualPickup?"Centralizar embarque escolhido":"Centralizar minha localização"}');
 const at=s.indexOf('>Local de partida</span>'),start=s.lastIndexOf('<button',at),end=s.indexOf('</button>',at)+9;
 assert.ok(at>start&&end>at);
 let row=s.slice(start,end);
 row=one(row,'onClick={() => { refreshLocation(); void refreshAddress(); }}','onClick={()=>navigate({to:"/buscar-destino",search:{stop:false,pickup:true}})}');
 row=one(row,'>Local de partida</span>','>{manualPickup?"Embarque escolhido":"Local de partida · automático"}</span>');
 row=one(row,'{deviceOffline ? "Sem conexão para consultar endereço"','{manualPickup ? manualPickup.formattedAddress : deviceOffline ? "Sem conexão para consultar endereço"');
 row=one(row,'Toque para tentar novamente','Toque para alterar o embarque');
 // Physical retest 04/12: full pickup reference and one navigation action, keeping refresh/reset separate.
 row=one(row,'className="block truncate text-[15px] font-extrabold text-[#111111]"','className="block whitespace-normal break-words py-0.5 text-[15px] font-extrabold leading-tight text-[#111111]"');
 row=one(row,'className="flex min-h-[54px] w-full items-center gap-3 border-b border-[#ECEEF1] text-left"','className="flex min-h-[54px] w-full items-center gap-3 border-b border-[#ECEEF1] py-2 text-left"');
 row=one(row,'<ChevronRight size={20} className="text-[#777D85]" />','<ChevronRight size={20} className="shrink-0 text-[#777D85]" />');
 s=s.slice(0,start)+row+'\n          <div data-apois-pickup-secondary-action="true" className="flex flex-wrap items-center justify-end border-b border-[#ECEEF1]">{manualPickup?<button type="button" onClick={()=>{clearManualPickup();void refreshLocation();}} className="min-h-10 px-2 text-xs font-bold text-[#374151]">Usar minha localização</button>:<button type="button" onClick={()=>{void refreshLocation();void refreshAddress();}} className="min-h-10 px-2 text-xs font-bold text-[#374151]">Atualizar endereço</button>}</div>'+s.slice(end);
 // Destination text must preserve the confirmed residence number.
 const destAt=s.indexOf('>Destino</span>'),destStart=s.lastIndexOf('<button',destAt),destEnd=s.indexOf('</button>',destAt)+9;
 assert.ok(destAt>destStart&&destEnd>destAt,'BHO11 home destination row');
 const destRow=s.slice(destStart,destEnd);
 assert.ok(/\btruncate\b/.test(destRow),'BHO11 destination truncation anchor');
 s=s.slice(0,destStart)+destRow.replace(/\btruncate\b/g,'whitespace-normal break-words leading-tight')+s.slice(destEnd);
 // Shadow belongs to an actionable CTA only; the checkout gate and handler remain unchanged.
 s=one(s,'font-black shadow-[0_12px_30px_rgba(229,27,35,.24)] transition active:scale-[.99]','font-black transition enabled:active:scale-[.99]');
 s=one(s,'!deviceOffline && checkout.readiness && !routeError ? "bg-[#E51B23] text-white"','!deviceOffline && checkout.readiness && !routeError ? "bg-[#E51B23] text-white shadow-[0_6px_16px_rgba(229,27,35,.18)]"');
 assert.ok(row.includes('whitespace-normal break-words')&&!row.includes('block truncate text-[15px]'));
 assert.equal(s.split('navigate({to:"/buscar-destino",search:{stop:false,pickup:true}})').length,2,'pickup navigation duplicated');
 assert.ok(s.includes('clearManualPickup();void refreshLocation();')&&s.includes('void refreshLocation();void refreshAddress();'));
 assert.ok(s.includes('disabled={deviceOffline || !checkout.readiness || !!routeError}'),'checkout gate drift');
 return s;
});
edit('src/components/map/PassengerMap.tsx',s=>{
 s=one(s,' recenterNonce?:number;',' recenterNonce?:number;\n pickupRevision?:string;');
 s=one(s,'selectionMode=false,recenterNonce=0,onSelectionCenterChange','selectionMode=false,recenterNonce=0,pickupRevision="",onSelectionCenterChange');
 s=one(s,'const intent=JSON.stringify([selectionMode,focusPickup,isTrip,approachMode,','const intent=JSON.stringify([selectionMode,focusPickup,isTrip,approachMode,pickupRevision,');
 s=one(s,'   if(!changed)return;\n   const h=map.getContainer().clientHeight;\n   map.easeTo({center:lngLat(origin),zoom:15.5,offset:[0,-Math.min(160,h*.2)],duration:400});','   const prior=followed.current;\n   if(!changed&&prior&&Math.hypot((origin.lat-prior.p.lat)*111320,(origin.lng-prior.p.lng)*111320*Math.cos(origin.lat*Math.PI/180))<85)return;\n   homeRecenter(map,origin,15.5);followed.current={p:origin,at:Date.now()};');
 return s;
});
// BHO10: the generated Report09 pricing hook already keys asynchronous results
// by the request. Carry exactly the same selected-category details as create.
edit('src/types/pricing.ts',s=>{
 if(s.includes('serviceCategoryId?:'))throw Error('BHO10 pricing type already patched');
 s=one(s,'  categoryIds?: string[];','  categoryIds?: string[];\n  serviceCategoryId?: string;\n  serviceDetails?: ServiceDetails;');
 return one(s,'  estimatedPrice: number;','  estimatedPrice: number;\n  quoteToken?: string;\n  quoteExpiresAt?: number;');
});
edit('src/hooks/use-pricing.tsx',s=>{
 assert.ok(s.includes('APOIS_REPORT09_PRICING_V1'));
 s=one(s,'      categoryIds: categories.map((c) => c.id),','      categoryIds: categories.map((c) => c.id),\n      ...(selectedCategory ? {serviceCategoryId: selectedCategory.id,serviceDetails:selectedCategory.details ?? {}} : {}),');
 s=one(s,'  }, [route, routeIsCurrent, orderedStops, categories]);','  }, [route, routeIsCurrent, orderedStops, categories, selectedCategory]);');
 s='import {useAuth as useQuoteAuth} from "@/hooks/use-auth";\n'+s;
 s=one(s,'  const { route, isCurrent: routeIsCurrent } = useRoute();','  const { route, isCurrent: routeIsCurrent } = useRoute();\n  const {user:quoteUser}=useQuoteAuth();\n  const signedQuotesEnabled=import.meta.env["VITE_APOIS_RIDE_QUOTE_HML"]==="true";');
 s=one(s,'  const requestKey = request ? JSON.stringify(request) : "";','  const requestKey = request&&(!signedQuotesEnabled||quoteUser?.id) ? JSON.stringify([signedQuotesEnabled?quoteUser?.id:null,request]) : "";');
 s=one(s,'  const selectedEstimate = visibleEstimates.find((e) => e.categoryId === selectedCategory?.id) || null;','  const selectedEstimate = visibleEstimates.find((e) => e.categoryId === selectedCategory?.id) || null;\n  useEffect(()=>{\n    if(!signedQuotesEnabled||!selectedEstimate?.quoteExpiresAt||!isCurrent)return;\n    const refresh=()=>{if(document.visibilityState==="visible"&&navigator.onLine&&Date.now()>=selectedEstimate.quoteExpiresAt!-15000)void calculatePricing();};\n    const timer=window.setTimeout(refresh,Math.max(1000,selectedEstimate.quoteExpiresAt-Date.now()-15000));\n    window.addEventListener("online",refresh);document.addEventListener("visibilitychange",refresh);\n    return()=>{window.clearTimeout(timer);window.removeEventListener("online",refresh);document.removeEventListener("visibilitychange",refresh);};\n  },[signedQuotesEnabled,selectedEstimate,isCurrent,calculatePricing]);');
 return s;
});
edit('src/services/pricing/pricing-service.ts',s=>{
 // One unavailable category without a price must not hide every valid option.
 s=one(s,'  const estimatedPrice =\n','  const available = readBoolean(value, "available") ?? true;\n  const quotedPrice =\n');
 s=one(s,'    readNumber(value, "total");\n\n  if (!categoryId || estimatedPrice === undefined) {','    readNumber(value, "total");\n  const estimatedPrice=quotedPrice??(available?undefined:0);\n\n  if (!categoryId || estimatedPrice === undefined || estimatedPrice<0 || (available&&estimatedPrice<=0)) {');
 s=one(s,'    available: readBoolean(value, "available") ?? true,','    available,');
 s=one(s,'  const categoryKey = readString(value, "category_key");','  const quoteToken=readString(value,"quoteToken"),quoteExpiresAt=readNumber(value,"quoteExpiresAt");\n  if(quoteToken&&quoteToken.length<=1800000&&/^[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]{43}$/.test(quoteToken)&&typeof quoteExpiresAt==="number"&&Number.isSafeInteger(quoteExpiresAt)){estimate.quoteToken=quoteToken;estimate.quoteExpiresAt=quoteExpiresAt;}\n  const categoryKey = readString(value, "category_key");');
 s=one(s,'    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) {','    if (import.meta.env["VITE_APOIS_RIDE_QUOTE_HML"]!=="true" && cached && Date.now() - cached.timestamp < this.CACHE_TTL) {');
 return s;
});
edit('src/hooks/rides/use-ride-request.tsx',s=>{
 assert.ok(s.includes('APOIS_REPORT09_SUBMIT_GUARD_V1')&&s.includes('APOIS_PILOT_SIGNED_RECEIPT'));
 assert.match(s,/import\s*\{\s*usePickupAddress\s*\}\s*from\s*"@\/hooks\/use-pickup-address";/);
 s='import {ridePickupName} from "@/lib/pickup-intent";\n'+s;
 s=one(s,'  const { route } = useRoute();','  const { route } = useRoute();\n  const {manualPickup,pickupIntent,effectivePickup}=usePickupAddress();\n  const pickupReviewIntentRef=useRef("");\n  const currentPickupIntentRef=useRef(pickupIntent);currentPickupIntentRef.current=pickupIntent;');
 s=one(s,'    const hasChanged =','    const hasChanged =\n      pickupReviewIntentRef.current!==pickupIntent ||');
 s=one(s,'      pilotRef.current=null;\n      legacyQuoteRef.current=null;','      pickupReviewIntentRef.current=pickupIntent;\n      pilotRef.current=null;\n      legacyQuoteRef.current=null;');
 s=one(s,'const matchesReview = latest.checkout.readiness','const matchesReview = pickupReviewIntentRef.current===pickupIntent&&currentPickupIntentRef.current===pickupIntent&&latest.checkout.readiness');
 s=one(s,'return live.checkout.readiness&&live.route===route','return pickupReviewIntentRef.current===pickupIntent&&currentPickupIntentRef.current===pickupIntent&&live.checkout.readiness&&live.route===route');
 s=re(s,/^(\s*origin_name:\s*)([^,\r\n]+),$/gm,m=>m[1]+'ridePickupName(route.origin,effectivePickup,manualPickup?.formattedAddress??pickupAddress??pickupLabel??pickupShortLabel),');
 // Locate each callback's outer dependency list, independently of approved earlier ordering.
 function callbackDeps(source,startAnchor,endAnchor,extras){
  const start=source.indexOf(startAnchor),end=source.indexOf(endAnchor,start);
  assert.ok(start>=0&&end>start,'ride callback boundary drift');
  const block=source.slice(start,end),matches=[...block.matchAll(/\},\s*\[([^\]]*)\]\);/g)];
  assert.ok(matches.length>=1,'ride callback dependencies missing');
  const m=matches.at(-1);assert.ok(m[1].includes('route')&&m[1].includes('selectedCategory'),'ride dependency contract drift');
  const next=block.slice(0,m.index)+m[0].replace('[','['+extras+',')+block.slice(m.index+m[0].length);
  return source.slice(0,start)+next+source.slice(end);
 }
 s=callbackDeps(s,'  const initiateReview = useCallback','  const confirmRide = useCallback','pickupIntent');
 s=callbackDeps(s,'  const confirmRide = useCallback','  const cancelRide =','pickupIntent,manualPickup,effectivePickup');
 // Signed quote branch bypasses the old two-press pilot only when enabled.
 s='import {usePricing as useSignedQuotePricing} from "@/hooks/use-pricing";\nimport {readCurrentServerQuote,readServerQuoteDenial} from "@/lib/legacy-fare-guard.mjs";\n'+s;
 s=one(s,'  const { route } = useRoute();','  const { route } = useRoute();\n  const {estimate:signedEstimate,isCurrent:signedEstimateCurrent,calculatePricing:refreshSignedEstimate}=useSignedQuotePricing();\n  const signedQuoteEnabled=import.meta.env["VITE_APOIS_RIDE_QUOTE_HML"]==="true";\n  const signedQuoteRef=useRef({estimate:signedEstimate,current:signedEstimateCurrent});\n  useLayoutEffect(()=>{signedQuoteRef.current={estimate:signedEstimate,current:signedEstimateCurrent};},[signedEstimate,signedEstimateCurrent]);');
 s=one(s,'        if(eligible(import.meta.env["VITE_APOIS_NAVIGATION_PILOT"]==="1",{...payload})){','        if(signedQuoteEnabled){\n          const live=signedQuoteRef.current;\n          const accepted=live.current?readCurrentServerQuote(live.estimate,selectedCategory.id,liveConfirmRef.current.checkout.finalTotal):null;\n          if(!accepted||accepted.cents!==confirmedCents){setRequest(previous=>({...previous,isSubmitting:false,error:"Atualizando o preço. Confira o valor antes de solicitar."}));void refreshSignedEstimate();return null;}\n          ({data,error}=await invokeRequestRideWithTimeout({...payload,expected_price_cents:accepted.cents,quote_token:accepted.token}));\n          if(await readServerQuoteDenial(error)){setRequest(previous=>({...previous,isSubmitting:false,error:"A cotação precisa ser atualizada. Confira o novo preço."}));void refreshSignedEstimate();return null;}\n        }else if(eligible(import.meta.env["VITE_APOIS_NAVIGATION_PILOT"]==="1",{...payload})){');
 s=callbackDeps(s,'  const confirmRide = useCallback','  const cancelRide =','signedQuoteEnabled,refreshSignedEstimate');
 return s;
});
// Signed quote CTA: the server quote must be ready before the passenger presses.
edit('src/routes/_authenticated.revisar-solicitacao.tsx',s=>{
 s='import {usePricing as useReviewQuotePricing} from "@/hooks/use-pricing";\nimport {readCurrentServerQuote} from "@/lib/legacy-fare-guard.mjs";\n'+s;
 s=one(s,'  const { checkout } = useCheckoutPreparation();','  const { checkout } = useCheckoutPreparation();\n  const {estimate:reviewEstimate,isCurrent:reviewEstimateCurrent}=useReviewQuotePricing();\n  const signedQuoteEnabled=import.meta.env["VITE_APOIS_RIDE_QUOTE_HML"]==="true";\n  const signedQuoteReady=reviewEstimateCurrent&&!!readCurrentServerQuote(reviewEstimate,selectedCategory?.id,checkout.finalTotal);');
 s=one(s,'const inPilot=pilotScope(','const inPilot=!signedQuoteEnabled&&pilotScope(');
 s=one(s,'const canSubmit = checkout.readiness','const canSubmit = (!signedQuoteEnabled||signedQuoteReady)&&checkout.readiness');
 s=one(s,'const response = await confirmRide(comfort,','if(signedQuoteEnabled&&!signedQuoteReady)return;\n      const response = await confirmRide(comfort,');
 s=one(s,'[confirmRide, comfort, checkout.readiness,','[confirmRide, comfort, signedQuoteEnabled,signedQuoteReady,checkout.readiness,');
 s=one(s,'inPilot?"Confirmar pontos e consultar preço":"Solicitar corrida"','inPilot?"Confirmar pontos e consultar preço":signedQuoteEnabled&&!signedQuoteReady?"Validando preço…":"Solicitar corrida"');
 return s;
});
// BHO11 physical recording: readable address, long ETA, safe bottom actions.
edit('src/components/rides/active/ApoisTripInProgressPremium.tsx',s=>{
 s=one(s,'return String(Math.max(1,Math.ceil(seconds/60)))+" min";','const minutes=Math.max(1,Math.ceil(seconds/60));return minutes<60?minutes+" min":Math.floor(minutes/60)+"h"+(minutes%60?" "+minutes%60+"min":"");');
 const start=s.indexOf('function compactDestination('),end=s.indexOf('function paymentName(',start);
 assert.ok(start>=0&&end>start,'BHO11 destination formatter');
 s=s.slice(0,start)+'function compactDestination(value:string):string{return String(value||"Destino final").trim();}\n'+s.slice(end);
 s=one(s,'className="line-clamp-2 text-[22px] font-black leading-tight"','data-apois-full-trip-address="true" className="whitespace-normal break-words text-[18px] font-black leading-tight"');
 s=one(s,'space-y-3 overflow-y-auto px-4 pb-4 [scrollbar-width:none]','space-y-3 overflow-y-auto px-4 pb-[max(32px,calc(env(safe-area-inset-bottom)+16px))] [scrollbar-width:none] overscroll-contain');
 return s;
});
edit('src/routes/_authenticated.corrida.$rideId.tsx',s=>{
 s='import {usePickupAddress as useTripPickupAddress} from "@/hooks/use-pickup-address";\n'+s;
 s=one(s,'  const { clearRoute } = useRoute();','  const { clearRoute } = useRoute();\n  const {clearManualPickup}=useTripPickupAddress();');
 s=one(s,'    clearDestination();\n    clearStops();\n    clearRoute();','    clearManualPickup();\n    clearDestination();\n    clearStops();\n    clearRoute();');
 return s;
});
edit('src/components/rides/RideStopsInput.tsx',s=>{
 assert.ok(s.includes('APOIS_STOPS_CONFIRM_V1'));
 s=one(s,'            Concluído','            Salvar trajeto');
 return s;
});
const helper='src/lib/pickup-intent.ts';assert.ok(!existsSync(resolve(root,helper)));
changes.set(helper,readFileSync(resolve(here,'pickup-intent.ts'),'utf8'));
for(const [p,s] of changes)writeFileSync(resolve(root,p),s,'utf8');
console.log('APOIS_GPS_FIRST_MANUAL_PICKUP_INTENT_APPLIED');
