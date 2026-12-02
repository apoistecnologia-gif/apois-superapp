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
 assert.match(pass,/if\(manual.current\)return/);assert.match(pass,/regionalBounds\(\[origin,destination,\.\.\.points/);
});

test('driver restores continuous follow without commenting out the historical clock declaration',()=>{
 assert.ok(driver.includes('GPS/gesture guards.\\n  '));
 assert.match(driver,/bearing:direction,pitch:nearDestination\?20:50/);
 assert.match(driver,/heading,at:now/);
});
