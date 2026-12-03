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
 assert.match(source,/top:"40%"/);
 assert.match(source,/state!=="ready"/);
 assert.match(source,/data-apois-map-state="ready"/);
 assert.doesNotMatch(source,/diagnosticCodes\.push\(|setDiagnosticCodes\([^\n]*\.message/);
});

test('all initialization phases have a deadline and layout/context/pointer diagnostics',()=>{
 assert.ok(source.indexOf('report("initial_render_timeout")')<source.indexOf('report("renderer_import")'));
 for(const code of ['map_zero_size','map_layout_valid','map_pointer_received','webgl_context_lost','webgl_context_restored','map_feature_query_failed'])assert.ok(source.includes(code),code);
 assert.match(source,/removeCanvasListeners\?\.\(\)/);
});

test("map host has explicit geometry independent of utility CSS and captures gestures at canvas container",()=>{
 assert.match(source,/style=\{\{position:"absolute",inset:0,width:"100%",height:"100%"\}\}/);
 assert.match(source,/canvasContainer\.addEventListener\("pointerdown",pointer,\{passive:true,capture:true\}\)/);
 assert.match(source,/map\.once\("load",\(\)=>\{if\(alive&&map\)\{checkLayout\(\)/);
});

test('reconnect handles failed, loading and empty viewport, including non-static ride screens',()=>{
 assert.match(source,/recoveryState.current==="error"\|\|recoveryState.current==="loading"\|\|recoveryState.current==="empty"/);
 const passenger=readFileSync(new URL('./PassengerMap.tsx',import.meta.url),'utf8');
 const driver=readFileSync(new URL('./apply-driver-regional-renderer.mjs',import.meta.url),'utf8');
 assert.match(passenger,/recoverOnReconnect=\{!isStatic&&!selectionMode\}/);
 assert.match(driver,/<RegionalMapSurface recoverOnReconnect/);
});
