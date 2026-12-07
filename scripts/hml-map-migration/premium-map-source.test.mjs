import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const map=read('./RegionalMapSurface.tsx'),pass=read('./PassengerMap.tsx'),driver=read('./apply-driver-regional-renderer.mjs');
test('local style uses existing layers and no remote resources',()=>{
 assert.match(map,/transformRequest:url=>\{if\(!url\.startsWith\(protocol/);
 assert.doesNotMatch(map,/glyphs:|sprite:|terrain:/);
 assert.match(map,/"source-layer":"buildings",minzoom:15,layout:\{visibility:"none"\}/);
 assert.match(map,/"fill-extrusion-height":5/);
 assert.match(map,/3D ilustrativ/);
});
test('perspective is opt-in and excluded during pin selection and active navigation',()=>{
 assert.match(map,/\[perspective,setPerspective\]=useState\(false\)/);
 assert.match(map,/perspective&&props.allowPerspective&&!props.selectionMode&&!props.isStatic/);
 assert.match(map,/pitch:50/);assert.match(map,/pitch:0/);
 assert.match(pass,/allowPerspective=\{!selectionMode&&!isStatic&&!isTrip&&!approachMode\}/);
 assert.match(driver,/allowPerspective=\{!active&&!incoming&&!ratingRide\}/);
});
test('route line and endpoint labels are derived only from existing geometry',()=>{
 assert.match(map,/routeGeometry\(props.route\)/);assert.match(map,/markerGeometry\(props.markers\)/);
 assert.match(map,/apois-endpoint-labels/);assert.match(map,/apois-route-halo/);
 assert.match(pass,/if\(manual.current\)return/);assert.match(pass,/regionalBounds\(\[origin,destination,\.\.\.\(validRoad\?points:\[\]\)/);
});

test('driver restores continuous follow without commenting out the historical clock declaration',()=>{
 assert.ok(driver.includes('GPS/gesture guards.\\n  '));
 assert.match(driver,/bearing:direction,pitch:nearDestination\?20:50/);
 assert.match(driver,/heading,at:now/);
});

test('preview fits endpoints before routing and only accepts complete validated road geometry',()=>{
 assert.match(pass,/points.length>=2&&points.length<=20000&&points.every\(isRegionalPoint\)/);
 assert.match(pass,/!validRoad&&fittedEndpoints.current/);
 assert.match(pass,/if\(validRoad\)fittedRoute.current=points/);
});
test('perspective enables rotation only on interactive non-selection maps, and resets north on exit',()=>{
 assert.match(map,/const rotate=perspective&&props.allowPerspective&&!props.selectionMode&&!props.isStatic/);
 assert.match(map,/if\(rotate\)\{map.dragRotate.enable\(\);map.touchZoomRotate.enableRotation\(\);\}/);
 assert.match(map,/pitch:0,bearing:0/);
});

test('passenger endpoint emphasis does not change driver/default styling or coordinates',()=>{
 assert.ok(map.includes('"pickup",emphasizeEndpoints?12:8,"destination",emphasizeEndpoints?12:8'));
 assert.ok(map.includes('style:makeStyle(owner.id,p.emphasizeEndpoints===true)'));
 assert.ok(pass.includes('<RegionalMapSurface emphasizeEndpoints={true}'));
 assert.ok(!driver.includes('emphasizeEndpoints'));
 assert.match(pass,/result\.push\(\{\.\.\.origin,kind:"pickup"\}\)/);
});

test('map-first presentation uses neutral overview and actual GPS on driver load',()=>{
 assert.ok(driver.includes('awaitLocation center={position??(initialMapCenter?stableMapCenter:null)}'));
 assert.ok(driver.includes('if(!active&&!incoming){smoothPanZoom(m,position,16,350);'));
 assert.match(map,/props.awaitLocation&&!isRegionalPoint\(props.center\)/);
 assert.match(map,/minzoom:12.5,filter:\["has","name"\]/);
 assert.match(map,/"line-color":"#B91C1C"/);
 assert.ok(map.includes('map.setFilter("apois-map-points",["!=",["get","kind"],"driver"])'));
 assert.match(read('./regional-map-model.ts'),/lat:\(REGION.south\+REGION.north\)\/2/);
});

test('approved warm map palette preserves road hierarchy and route contrast',()=>{for(const color of ['#E5E2D8','#0D2843','#EBC5B6','#F0D9CA','#FFFFFF','#244C83','#B91C1C'])assert.ok(map.includes(color),color);});

test('APOIS route uses red over the established light cartography, not reference screenshot cyan',()=>{
 assert.match(map,/id:"apois-route-line"[^\n]+#B91C1C/);
 assert.match(map,/id:"apois-route-halo"[^\n]+#FFFFFF/);
 assert.match(map,/id:"background"[^\n]+#E5E2D8/);
});

test('approach camera uses pickup and driver only, not remote destination',()=>{
 const from=pass.indexOf('else if(approachMode&&o)'),to=pass.indexOf('else if(o&&d)',from);assert.ok(from>=0&&to>from);
 assert.ok(pass.slice(from,to).includes('regionalBounds([origin,driverLocation])'));assert.doesNotMatch(pass.slice(from,to),/regionalBounds\([^\n]*destination/);
 assert.ok(pass.includes('if(!approachMode&&isRegionalPoint(destination))'));
});
