// Apply only AFTER the pinned original OSM search overlay in isolated .work/corridas.
// No changes to auth, pricing, ride creation, dispatch or reverse-geocode fallback.
import {readFileSync,writeFileSync,existsSync,realpathSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
export function renderCnefeUiOverlay({types,screen,service,hook}){
 function once(s,a,b){assert.equal(s.split(a).length,2,'CNEFE overlay anchor drift: '+a);return s.replace(a,()=>b);}
 types=once(types,'| "osm_regional";','| "osm_regional" | "ibge_cnefe_street";');
 types=once(types,'eligibleForRide?: false;','eligibleForRide?: false;\n  requiresConfirmation?: true;');
 service=once(service,'import { createRegionalPlacesCore } from "./regional-places-core.mjs";',`import { createRegionalPlacesCore } from "./regional-places-core.mjs";
import { createCnefePlacesCore } from "./cnefe-places-core.mjs";
import { createCnefeSearchClient } from "./cnefe-search-client.mjs";
import { createScopedPlacesCoordinator } from "./scoped-places-coordinator.mjs";
export const cnefeEnabled = import.meta.env["VITE_APOIS_CNEFE_HML"] === "true" &&
  typeof import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] === "string" &&
  import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"].startsWith("sb_publishable_");`);
 service=once(service,'const core=createRegionalPlacesCore({','const regional=createRegionalPlacesCore({');
 service=once(service,'function normalizeError(error:unknown,fallback:PlacesErrorCode):PlacesError {',`const cnefeSession=async()=>{
  const s=await session();
  return s?{account:s.user.id,token:s.access_token}:null;
};
const cnefe=cnefeEnabled?createCnefePlacesCore({
  session:cnefeSession,
  search:createCnefeSearchClient({origin:import.meta.env["VITE_SUPABASE_URL"],transport:"supabase-edge",publishableKey:import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"],session:cnefeSession})
}):undefined;
const core=createScopedPlacesCoordinator({regional,cnefe,enabled:cnefeEnabled});
function normalizeError(error:unknown,fallback:PlacesErrorCode):PlacesError {`);
 service=once(service,'public resetSessionToken():void{core.cancel();}','public resetSessionToken():void{core.cancel();core.setMunicipality(null);}\n  public setSearchMunicipality(code:string|null):void{core.setMunicipality(code);}');
 // The scoped hook cancels stale results immediately (including the debounce window).
 hook=once(hook,'const debounceTimer = useRef<NodeJS.Timeout | null>(null);','const debounceTimer = useRef<NodeJS.Timeout | null>(null);\n  const searchEpoch=useRef(0);');
 hook=once(hook,'  const clearQuery = useCallback(() => {','  const clearQuery = useCallback(() => {\n    searchEpoch.current++;\n    if(debounceTimer.current)clearTimeout(debounceTimer.current);\n    setIsLoading(false);');
 hook=once(hook,'      setIsLoading(true);','      const epoch=++searchEpoch.current;\n      setIsLoading(true);');
 hook=once(hook,'        setSuggestions(results);','        if(epoch!==searchEpoch.current)return;\n        setSuggestions(results);');
 hook=once(hook,'        const placesError = err as PlacesError;','        if(epoch!==searchEpoch.current)return;\n        const placesError = err as PlacesError;');
 hook=once(hook,'      } finally {\n        setIsLoading(false);','      } finally {\n        if(epoch===searchEpoch.current)setIsLoading(false);');
 hook=once(hook,'      setQueryState(cleanText);','      setQueryState(cleanText);\n      searchEpoch.current++;\n      placesService.cancelPendingSearch();\n      setSuggestions([]);\n      setIsLoading(false);');
 if(hook.includes('    [location],'))hook=once(hook,'    [location],','    [currentPosition],');
 else assert.equal(hook.split('    [currentPosition],').length,2,'search dependencies drift');
 hook=once(hook,'      if (debounceTimer.current) clearTimeout(debounceTimer.current);','      searchEpoch.current++;\n      if (debounceTimer.current) clearTimeout(debounceTimer.current);');
 screen='import {cnefeEnabled} from "@/services/places/places-service";\nimport {CNEFE_MUNICIPALITIES} from "@/services/places/scoped-places-coordinator.mjs";\n'+screen;
 screen=once(screen,'  const [isPickingOnMap, setIsPickingOnMap] = useState(false);','  const [isPickingOnMap, setIsPickingOnMap] = useState(false);\n  const [searchMunicipality,setSearchMunicipality]=useState("");\n  useEffect(()=>{placesService.setSearchMunicipality(null);return ()=>placesService.setSearchMunicipality(null);},[]);');
 screen=once(screen,'if(details.source==="osm_regional"){','if(details.source==="osm_regional"||details.source==="ibge_cnefe_street"){\n        if(details.source==="ibge_cnefe_street"&&details.requiresConfirmation!==true)throw Error("places_invalid_location");');
 // Keep the selector OUTSIDE the relative search input row, so absolute
 // loading and clear icons remain anchored to the original text input.
 const row=/<div className="relative flex items-center">(?=\s*<div className="absolute left-4 z-10">)/g;
 assert.equal([...screen.matchAll(row)].length,1,'search row anchor drift');
 screen=screen.replace(row,()=>`{cnefeEnabled&&<label className="block text-sm text-white">
                  <span className="block mb-1">Fonte de pesquisa de endereços</span>
                  <select aria-label="Município para busca de ruas do IBGE" className="w-full rounded-lg bg-[#2a2a2a] p-2 text-white" value={searchMunicipality} disabled={isSelecting} onChange={e=>{
                    const next=e.target.value;
                    clearQuery();
                    placesService.setSearchMunicipality(next||null);
                    setSearchMunicipality(next);
                  }}>
                    <option value="">Busca regional (OSM)</option>
                    {CNEFE_MUNICIPALITIES.map(c=><option key={c.code} value={c.code}>Ruas IBGE · {c.label}</option>)}
                  </select>
                </label>}
              <div className="relative flex items-center">`);
 return {types,screen,service,hook};
}
const here=dirname(fileURLToPath(import.meta.url));
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=realpathSync(process.argv[2]);assert.ok(root.replaceAll('\\','/').endsWith('/.work/corridas'));
 const paths={types:'src/types/places.ts',screen:'src/routes/_authenticated.buscar-destino.tsx',service:'src/services/places/places-service.ts',hook:'src/hooks/use-destination-search.tsx'};
 const inputs=Object.fromEntries(Object.entries(paths).map(([k,p])=>[k,readFileSync(resolve(root,p),'utf8')]));
 const outputs=renderCnefeUiOverlay(inputs);
 const modules=['cnefe-places-core.mjs','cnefe-search-client.mjs','scoped-places-coordinator.mjs','cnefe-places-core.d.mts','cnefe-search-client.d.mts','scoped-places-coordinator.d.mts'];
 const additions=modules.map(name=>[resolve(root,'src/services/places',name),readFileSync(resolve(here,name))]);
 for(const [path] of additions)assert.ok(!existsSync(path),'existing module '+path);
 for(const [k,p] of Object.entries(paths))writeFileSync(resolve(root,p),outputs[k]);
 for(const [p,b] of additions)writeFileSync(p,b);
 console.log('CNEFE_ORIGINAL_SEARCH_UI_OVERLAY_DEFAULT_OFF');
}
