import test from 'node:test';import assert from 'node:assert/strict';import {createIdleZoomMemory} from './driver-idle-zoom-bho423.mjs';
test('default and valid manual zoom',()=>{const m=createIdleZoomMemory();assert.equal(m.read('a',0),16);assert.equal(m.save('a',14.2,1000),true);assert.equal(m.read('a',1001),14.2);});
test('different account discards prior preference',()=>{const m=createIdleZoomMemory();m.save('a',12,0);assert.equal(m.read('b',1),16);assert.equal(m.read('a',2),16);});
test('expired or future preference rejected',()=>{const m=createIdleZoomMemory();m.save('a',12,1000);assert.equal(m.read('a',601001),16);m.save('a',12,1000);assert.equal(m.read('a',999),16);});
test('invalid input and recenter clear',()=>{const m=createIdleZoomMemory();for(const v of [NaN,Infinity,5,18])assert.equal(m.save('a',v,1000),false);assert.equal(m.save(null,12,1000),false);m.save('a',13,1000);m.clear();assert.equal(m.read('a',1001),16);});
test('loading session does not discard zoom before same account verified',()=>{const m=createIdleZoomMemory();m.save('a',14,1000);assert.equal(m.read(null,1001),16);assert.equal(m.read('a',1002),14);});
