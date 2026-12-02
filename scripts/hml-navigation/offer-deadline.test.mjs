import test from 'node:test';import assert from 'node:assert/strict';import {countdownSeconds,isOffered} from './offer-deadline.mjs';
const now=Date.parse('2026-12-02T12:00:00Z'),offer={request_expires_at:new Date(now+30000).toISOString(),search_expires_at:new Date(now+180000).toISOString(),offered_driver_ids:['driver'],candidate_driver_ids:['driver','waiting']};
test('official deadline and resume',()=>{assert.equal(countdownSeconds(offer,now),30);assert.equal(countdownSeconds(offer,now+20000),10);assert.equal(countdownSeconds(offer,now+30000),0);assert.equal(countdownSeconds(offer,now-120000),30)});
test('missing deadline never starts a new countdown',()=>assert.equal(countdownSeconds({...offer,request_expires_at:null},now),0));
test('search expiry caps active offer',()=>assert.equal(countdownSeconds({...offer,search_expires_at:new Date(now+5000).toISOString()},now),5));
test('remaining candidates are not selected offers',()=>{assert.equal(isOffered(offer,'driver'),true);assert.equal(isOffered(offer,'waiting'),false);assert.equal(isOffered({...offer,offered_driver_ids:null},'driver'),false)});
