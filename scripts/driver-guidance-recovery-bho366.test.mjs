import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGuidanceRecovery as advance} from './apply-driver-refinement-bho295.candidate.mjs';
const route={},nextRoute={};
test('initial valid match is immediate; stale or invalid sample clears actionable guidance',()=>{
 let state=advance(null,'ride-a',route,1000,true);
 assert.equal(state.count,2);
 state=advance(state,'ride-a',route,2000,false);
 assert.equal(state.count,0);
 assert.equal(advance(state,'ride-a',route,2000,true),state);
});
test('two distinct valid GPS fixes are required after a lost match',()=>{
 let state=advance(null,'ride-a',route,1000,false);
 state=advance(state,'ride-a',route,2000,true);
 assert.equal(state.count,1);
 assert.equal(advance(state,'ride-a',route,2000,true),state);
 assert.equal(advance(state,'ride-a',route,1500,true),state);
 assert.equal(advance(state,'ride-a',route,3000,true).count,2);
});
test('scope and route changes do not inherit stale recovery state',()=>{
 const old=advance(null,'ride-a',route,1000,true);
 assert.equal(advance(old,'ride-b',route,2000,false).count,0);
 assert.equal(advance(old,'ride-b',nextRoute,2000,true).count,2);
 assert.equal(advance(old,null,route,2000,true),null);
 assert.equal(advance(old,'ride-a',null,2000,true),null);
 assert.equal(advance(old,'ride-a',route,NaN,true).count,0);
});
test('repeated loss resets recovery count',()=>{
 let state=advance(null,'ride-a',route,1000,false);
 state=advance(state,'ride-a',route,2000,true);
 assert.equal(state.count,1);
 state=advance(state,'ride-a',route,3000,false);
 assert.equal(state.count,0);
 assert.equal(advance(state,'ride-a',route,4000,true).count,1);
});

test('missing GPS and stale timestamps cannot bypass recovery',()=>{
 let state=advance(null,'ride-a',route,1000,true);
 state=advance(state,'ride-a',route,0,false);
 assert.equal(state.count,0);
 assert.equal(state.at,1000);
 assert.equal(advance(state,'ride-a',route,1000,true),state);
 state=advance(state,'ride-a',route,2000,true);
 assert.equal(state.count,1);
 assert.equal(advance(state,'ride-a',route,3000,true).count,2);
});
