// Apply only to the exact generated, official passenger source; never source submodule or production.
import {readFileSync,writeFileSync,existsSync,copyFileSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const [workspaceArg,transportArg]=process.argv.slice(2);
assert.ok(workspaceArg&&transportArg,'explicit disposable workspace and HML transport source required');
const workspace=realpathSync(workspaceArg),transport=realpathSync(transportArg);
assert.ok(workspace.replaceAll('\\','/').endsWith('/.work/corridas'),'only generated .work/corridas may be modified');
const here=dirname(fileURLToPath(import.meta.url));
const files={
 'src/services/places/places-service.ts':'8a301f65f1daa2483e5ccac907d84ad5f5172e082aab590ea3c733e5205c7a24',
 'src/types/places.ts':'6c959289ff43c365861a2f1cbe29e83166e927100f61fb4b47f463af29f38f6b',
 'src/types/rides/stops.ts':'3f31979c8263cb28e5630b356a4549c46f64979878c7a1b8c869064d259321c6',
 'src/routes/_authenticated.buscar-destino.tsx':'3196b92ffd4128ef250070dd05d8028fed7d82528070f97407952406e1127717'
};
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const read=p=>readFileSync(resolve(workspace,p),'utf8');
for(const [p,expected] of Object.entries(files))assert.equal(hash(resolve(workspace,p)),expected,'official baseline drift: '+p);
const added=['src/services/places/regional-places-core.mjs','src/services/places/regional-places-core.d.mts','src/lib/hml-mobile-transport.ts','src/lib/hml-regional-assets.ts'];
for(const p of added)assert.ok(!existsSync(resolve(workspace,p)),'unexpected existing file '+p);
for(const p of added.slice(2))assert.ok(existsSync(resolve(transport,p)),'pinned transport missing '+p);
const patches=[
 ['src/types/places.ts','source: "google_places" | "map_selection";','source: "google_places" | "map_selection" | "osm_regional";\n  eligibleForRide?: false;'],
 ['src/types/rides/stops.ts','source: "google_places" | "favorites" | "recent" | "map_selection";','source: "google_places" | "favorites" | "recent" | "map_selection" | "osm_regional";'],
 ['src/routes/_authenticated.buscar-destino.tsx','source: details.source === "google_places" ? "google_places" : details.source === "map_selection" ? "map_selection" : "recent",','source: details.source === "osm_regional" ? "osm_regional" : details.source === "google_places" ? "google_places" : details.source === "map_selection" ? "map_selection" : "recent",']
];
const replacements=patches.map(([p,old,after])=>{const text=read(p);assert.equal(text.split(old).length,2,p);return [p,text.replace(old,after)];});
for(const [p,text] of replacements)writeFileSync(resolve(workspace,p),text);
for(const p of added.slice(0,2))copyFileSync(resolve(here,p.split('/').at(-1)),resolve(workspace,p));
for(const p of added.slice(2))copyFileSync(resolve(transport,p),resolve(workspace,p));
copyFileSync(resolve(here,'places-service.ts'),resolve(workspace,'src/services/places/places-service.ts'));
console.log('PASSENGER_OFFICIAL_SEARCH_ADAPTER_APPLIED_SOURCE_QA_ONLY');
console.log('RIDE_CREATION_MUST_REMAIN_BLOCKED_UNTIL_ALL_HML_RUNTIME_GATES_PASS');
