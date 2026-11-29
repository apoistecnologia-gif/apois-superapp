// OSM discovery only. Existing map confirmation and ride/pricing rules stay intact.
import {readFileSync,writeFileSync,copyFileSync,existsSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url)),old=resolve(here,'../hml-map-migration');
assert.ok(root.replaceAll('\\','/').endsWith('/.work/corridas'));
const f=p=>resolve(root,p),read=p=>readFileSync(f(p),'utf8'),hash=p=>createHash('sha256').update(readFileSync(f(p))).digest('hex');
for(const [p,digest] of Object.entries({
 'src/services/places/places-service.ts':'8a301f65f1daa2483e5ccac907d84ad5f5172e082aab590ea3c733e5205c7a24',
 'src/types/places.ts':'6c959289ff43c365861a2f1cbe29e83166e927100f61fb4b47f463af29f38f6b',
 'src/routes/_authenticated.buscar-destino.tsx':'3196b92ffd4128ef250070dd05d8028fed7d82528070f97407952406e1127717'
}))assert.equal(hash(p),digest,'original search source drift '+p);
function once(s,a,b){assert.equal(s.split(a).length,2,'search anchor drift '+a);return s.replace(a,b);}
const types='src/types/places.ts',screen='src/routes/_authenticated.buscar-destino.tsx',service='src/services/places/places-service.ts';
let t=once(read(types),'source: "google_places" | "map_selection";','source: "google_places" | "map_selection" | "osm_regional";\n  eligibleForRide?: false;');
let ui=read(screen);
ui='import {supabase as cartographySupabase} from "@/integrations/supabase/client";\nimport {isOriginalSession as isCartographySession} from "@/lib/cartography-session";\nimport {confirmedSearchFallback} from "@/services/places/regional-places-core.mjs";\n'+ui;
ui=once(ui,'  const [isPickingOnMap, setIsPickingOnMap] = useState(false);','  const [isPickingOnMap, setIsPickingOnMap] = useState(false);\n  const [regionalCandidateCenter,setRegionalCandidateCenter]=useState<{lat:number;lng:number}|null>(null);\n  const regionalCandidateRef=useRef<{details:DestinationAddress;account:string;token:string}|null>(null);\n  useEffect(()=>{if(!isPickingOnMap){setRegionalCandidateCenter(null);regionalCandidateRef.current=null;}},[isPickingOnMap]);');
ui=once(ui,'      const details = await placesService.selectPrediction(suggestion);','      regionalCandidateRef.current=null;\n      const before=(await cartographySupabase.auth.getSession()).data.session;\n      const details = await placesService.selectPrediction(suggestion);\n      // OSM index results are candidates, never saved as confirmed addresses.\n      if(details.source==="osm_regional"){\n        if(details.eligibleForRide!==false||!Number.isFinite(details.latitude)||!Number.isFinite(details.longitude))throw Error("places_invalid_location");\n        const after=(await cartographySupabase.auth.getSession()).data.session;\n        if(!before||!after||!isCartographySession(before)||!isCartographySession(after)||before.user.id!==after.user.id||before.access_token!==after.access_token)throw Error("places_cancelled");\n        regionalCandidateRef.current={details,account:after.user.id,token:after.access_token};\n        mapRequestSequenceRef.current++;selectionCenterRef.current=null;setMapSelectionCenter(null);\n        setRegionalCandidateCenter({lat:details.latitude,lng:details.longitude});\n        setIsBottomSheetOpen(false);setIsPickingOnMap(true);\n        toast.info("Local aproximado. Confira o pin no mapa antes de confirmar.");return;\n      }');
ui=once(ui,'<PassengerMap origin={undefined} destination={undefined} encodedPolyline={undefined}','<PassengerMap origin={regionalCandidateCenter??undefined} destination={undefined} encodedPolyline={undefined}');
// Only an explicitly confirmed, still-current OSM search result may supply a label
// when reverse lookup is empty. Never treat network/auth failures as a valid address.
ui=once(ui,'const address = await geocodingService.resolvePickupAddress(point);',`const address = await geocodingService.resolvePickupAddress(point).catch(async(error:unknown)=>{
        const selected=regionalCandidateRef.current;
        const session=(await cartographySupabase.auth.getSession()).data.session;
        if(!selected||!session||!isCartographySession(session)||session.user.id!==selected.account||session.access_token!==selected.token||regionalCandidateRef.current!==selected)throw error;
        const fallback=confirmedSearchFallback(selected.details,point,error);
        if(!fallback)throw error;
        return fallback;
      });`);
// Preserve the original retry and map-selection actions. Explain incomplete
// coverage without claiming the requested street does not exist.
ui=once(ui,'Nenhum endereço encontrado. Experimente o nome de uma rua ou do estabelecimento.','Não encontramos esse endereço na base disponível. Tente incluir o município ou CEP, ou escolha o local no mapa.');
// Original cards used a single truncated secondary line. A distant homonym's
// actual context and straight-line distance must remain readable.
const secondary=/<p className="([^"]*)">\{suggestion\.secondaryText\}<\/p>/g;
const matches=[...ui.matchAll(secondary)];
assert.equal(matches.length,1,'search result context markup drift');
const classes=matches[0][1].split(/\s+/).filter(c=>c!=='truncate'&&!c.startsWith('line-clamp-')&&c!=='whitespace-nowrap');
ui=ui.replace(matches[0][0],'<p className="'+[...classes,'whitespace-normal','break-words','leading-snug'].join(' ')+'">{suggestion.secondaryText}</p>');
let adapter=readFileSync(resolve(old,'places-service.ts'),'utf8');
adapter=once(adapter,'import { HML_ORIGIN, uuid } from "../../lib/hml-mobile-transport";','import { MAPS_ORIGIN, isOriginalSession } from "../../lib/cartography-session";');
adapter=once(adapter,'  // Never forward a session from the previous production project to HML.\n  if (import.meta.env["VITE_SUPABASE_URL"] !== HML_ORIGIN) return null;\n  const {data,error}=await supabase.auth.getSession();\n  return error || !data.session || !uuid(data.session.user.id) ? null : data.session;','  const {data,error}=await supabase.auth.getSession();\n  return error || !isOriginalSession(data.session) ? null : data.session;');
adapter=once(adapter,'origin:HML_ORIGIN,account,session','origin:MAPS_ORIGIN,account,session');
assert.ok(!adapter.includes('HML_ORIGIN')&&!adapter.includes('hml-mobile-transport'));
for(const name of ['regional-places-core.mjs','regional-places-core.d.mts'])assert.ok(!existsSync(f('src/services/places/'+name)));
for(const name of ['regional-places-core.mjs','regional-places-core.d.mts'])copyFileSync(resolve(old,name),f('src/services/places/'+name));
for(const [p,content] of [[types,t],[screen,ui],[service,adapter]])writeFileSync(f(p),content);
console.log('CARTOGRAPHY_SEARCH_CANDIDATES_ONLY_ORIGINAL_MAP_CONFIRMATION_REQUIRED');
