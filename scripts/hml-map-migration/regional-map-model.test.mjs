import test from 'node:test';
import assert from 'node:assert/strict';
import {routeGeometry,markerGeometry,regionalBounds,boundedPadding,isRegionalPoint} from './regional-map-model.ts';
const p={lat:-7.0769,lng:-41.4667},q={lat:-9.3891,lng:-40.5031};
test('route geometry is only the supplied validated points, in longitude-latitude order',()=>{
 assert.deepEqual(routeGeometry([p,q]).features[0].geometry.coordinates,[[-41.4667,-7.0769],[-40.5031,-9.3891]]);
 assert.equal(routeGeometry([]).features.length,0);
 assert.equal(routeGeometry([p]).features.length,0);
 assert.equal(routeGeometry([p,{lat:0,lng:0},q]).features.length,0);
 assert.equal(routeGeometry([p,{lat:NaN,lng:q.lng},q]).features.length,0);
});
test('overlays preserve role, heading and stops, omit invalid/outside coverage and cap size',()=>{
 const r=markerGeometry([{...p,kind:'driver',heading:-5},{...q,kind:'stop',order:2},{lat:0,lng:0,kind:'pickup'}]);
 assert.equal(r.features.length,2);
 assert.equal(r.features[0].properties.heading,355);
 assert.equal(r.features[1].properties.order,'2');
 assert.equal(markerGeometry(Array.from({length:300},()=>({...p,kind:'nearby'}))).features.length,256);
});
test('bounds only include real supplied locations and keep padding inside viewport',()=>{
 assert.equal(regionalBounds([]),null);
 assert.deepEqual(regionalBounds([p,q]),[[-41.4667,-9.3891],[-40.5031,-7.0769]]);
 assert.equal(isRegionalPoint({lat:NaN,lng:0}),false);
 const pad=boundedPadding(320,220,{top:170,bottom:330,left:170,right:170});
 assert.ok(pad.top+pad.bottom<=141);
 assert.ok(pad.left+pad.right<=241);
 assert.deepEqual(boundedPadding(0,0,{top:100,bottom:100,left:20,right:20}),{top:0,bottom:0,left:0,right:0});
});
