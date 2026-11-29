import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./RegionalMapSurface.tsx',import.meta.url),'utf8');
test('idle can recover after timeout or transient error; no permanent failure latch',()=>{
 assert.doesNotMatch(source,/failed\s*=\s*true|\|\|failed/);
 assert.match(source,/map\.on\("idle",[\s\S]*?setState\(visible\?"ready":"empty"\)/);
 assert.match(source,/nonempty&&map\.queryRenderedFeatures/);
});
test('diagnostics are categorical, not arbitrary exception details',()=>{
 assert.match(source,/report\(category\(e\.error\)\)/);
 assert.match(source,/console\.warn\("\[APOIS_MAP\]",code\)/);
 assert.match(source,/diagnostics\.size>=16/);
 assert.match(source,/maplibre_or_archive_error/);
});
test('empty viewport has explicit reload',()=>assert.match(source,/Recarregar mapa/));
