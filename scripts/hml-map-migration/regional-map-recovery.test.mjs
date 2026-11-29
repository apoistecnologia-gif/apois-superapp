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
 assert.match(source,/diagnostics\.size>=24/);
 assert.match(source,/maplibre_or_archive_error/);
});
test('empty viewport has explicit reload',()=>assert.match(source,/Recarregar mapa/));

test('physical map failure displays bounded categorical phases and no raw error or session',()=>{
 assert.match(source,/data-apois-map-diagnostic="v1"/);
 assert.match(source,/setDiagnosticCodes\(Array\.from\(diagnostics\)\)/);
 assert.match(source,/report\("archive_header_request"\)/);
 assert.match(source,/report\("map_created"\)/);
 assert.match(source,/state==="error"\?"top-\[40%\]"/);
 assert.doesNotMatch(source,/diagnosticCodes\.push\(|setDiagnosticCodes\([^\n]*\.message/);
});
