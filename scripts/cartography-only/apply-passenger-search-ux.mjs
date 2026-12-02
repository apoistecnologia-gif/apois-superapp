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
const sp='src/services/places/places-service.ts',up='src/routes/_authenticated.buscar-destino.tsx',cp='src/components/pricing/CategorySelector.tsx',rp='src/services/places/regional-places-core.mjs';
let service=read(sp),ui=read(up),cat=read(cp),regional=read(rp);
service=once(service,'import { createScopedPlacesCoordinator } from "./scoped-places-coordinator.mjs";','import { createAutomaticPlacesCoordinator } from "./automatic-places.mjs";');
service=once(service,'const core=createScopedPlacesCoordinator({regional,...(cnefe?{cnefe}:{}),enabled:cnefeEnabled});','const core=createAutomaticPlacesCoordinator({regional,...(cnefe?{cnefe}:{}),enabled:cnefeEnabled,session:cnefeSession});');
service=once(service,'  public setSearchMunicipality(code:string|null):void{core.setMunicipality(code);}','');
ui=once(ui,'import {cnefeEnabled} from "@/services/places/places-service";\nimport {CNEFE_MUNICIPALITIES} from "@/services/places/scoped-places-coordinator.mjs";\n','');
ui=once(ui,'  const [searchMunicipality,setSearchMunicipality]=useState("");\n  useEffect(()=>{placesService.setSearchMunicipality(null);return ()=>placesService.setSearchMunicipality(null);},[]);','');
const a=ui.indexOf('{cnefeEnabled&&<label'),b=ui.indexOf('</label>}',a);
assert.ok(a>=0&&b>a&&ui.indexOf('{cnefeEnabled&&<label',a+1)===-1);
ui=ui.slice(0,a)+ui.slice(b+'</label>}'.length);
assert.ok(ui.includes('details.source==="ibge_cnefe_street"')&&ui.includes('setRegionalCandidateCenter')&&ui.includes('confirmedSearchFallback'));
assert.doesNotMatch(ui,/searchMunicipality|Busca regional \(OSM\)|setSearchMunicipality/);
// Presentation only: singular and plural category keys represent the same art.
cat=once(cat,'import { vehicleSprite } from "@/assets/categoryVehicleData";','import { vehicleSprite } from "@/assets/categoryVehicleData";\nimport {visualVehiclePosition} from "@/services/places/automatic-places.mjs";');
cat=once(cat,'const spritePosition = servicePosition[cat.key] ?? servicePosition.carros;','const spritePosition = visualVehiclePosition(cat.key) ?? servicePosition[cat.key] ?? servicePosition.carros;');
regional=once(regional,"const label=clean(details.label)+' (aproximado)';","const label=clean(details.label)+' (aproximado)';"); // retain confirmation source and tolerance
for(const [p,s] of [[sp,service],[up,ui],[cp,cat]])writeFileSync(resolve(root,p),s);
for(const name of ['automatic-places.mjs','automatic-places.d.mts']){
 const out=resolve(root,'src/services/places',name);assert.ok(!existsSync(out));writeFileSync(out,readFileSync(resolve(here,name)));
}
console.log('APOIS_AUTOMATIC_SEARCH_AND_CATEGORY_IMAGE_UX_V1');
