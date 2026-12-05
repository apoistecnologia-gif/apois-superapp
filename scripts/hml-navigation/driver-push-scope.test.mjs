import test from "node:test";
import assert from "node:assert/strict";
import {pushScope,samePushScope,mayTouchToken,sameRememberedToken,deniedOwnedToken,createNativePushEpoch,nativePushIntentMatches,collectActiveTokens,boundedRevocation,ownedDeviceRevocationPlan} from "./driver-push-scope.ts";
test("legacy cache, logout and different account cannot silently touch old token",()=>{
 const a=pushScope({user:{id:"a"},access_token:"one"}),b=pushScope({user:{id:"b"},access_token:"two"});
 assert.equal(mayTouchToken(null,a),false);assert.equal(mayTouchToken("a",null),false);
 assert.equal(mayTouchToken("a",b),false);assert.equal(mayTouchToken("a",a),true);
 assert.equal(samePushScope(a,b),false);assert.equal(samePushScope(a,null),false);
 assert.equal(samePushScope(a,{userId:"a",accessToken:"rotated"}),false);
 assert.equal(samePushScope(a,{userId:"a",accessToken:"one"}),true);
 assert.equal(pushScope({user:{id:"a"}}),null);
});

test("denial without explicit FCM token uses only the current account and platform cache",()=>{
 const a={userId:"a",accessToken:"one"},b={userId:"b",accessToken:"two"};
 const cached={owner:"a",token:"old",platform:"android"};
 assert.equal(deniedOwnedToken(cached,a,"android",""),"old");
 assert.equal(deniedOwnedToken(cached,a,"android","old"),"old");
 assert.equal(deniedOwnedToken(cached,a,"android","new"),"");
 assert.equal(deniedOwnedToken(cached,b,"android",""),"");
 assert.equal(deniedOwnedToken(cached,null,"android",""),"");
 assert.equal(deniedOwnedToken({...cached,owner:null},a,"android",""),"");
 assert.equal(deniedOwnedToken(cached,a,"web",""),"");
});
test("late cleanup cannot erase replacement account, token or platform",()=>{
 const old={owner:"a",token:"old",platform:"android"};
 assert.equal(sameRememberedToken(old,{...old}),true);
 assert.equal(sameRememberedToken(old,{...old,owner:"b"}),false);
 assert.equal(sameRememberedToken(old,{...old,token:"new"}),false);
 assert.equal(sameRememberedToken(old,{...old,platform:"web"}),false);
 assert.equal(sameRememberedToken(old,null),false);
});

test("native push intent is invalid after logout, preference change or account/token replacement",()=>{
 const gate=createNativePushEpoch(),a={userId:"a",accessToken:"one"};
 const intent={scope:a,epoch:gate.capture()};
 assert.equal(nativePushIntentMatches(intent,a,gate.capture()),true);
 assert.equal(nativePushIntentMatches(intent,null,gate.capture()),false);
 assert.equal(nativePushIntentMatches(intent,{userId:"b",accessToken:"two"},gate.capture()),false);
 assert.equal(nativePushIntentMatches(intent,{userId:"a",accessToken:"rotated"},gate.capture()),false);
 gate.invalidate();
 assert.equal(gate.isCurrent(intent.epoch),false);
 assert.equal(nativePushIntentMatches(intent,a,gate.capture()),false);
 assert.equal(nativePushIntentMatches({...intent,epoch:gate.capture()},a,gate.capture()),true);
});

test("global token revocation reads beyond 100 and validates complete snapshot before writing",async()=>{
 const rows=Array.from({length:205},(_,i)=>({id:String(i),token:"token-"+i}));let calls=[];
 const got=await collectActiveTokens(async(from,to)=>{calls.push([from,to]);return {rows:rows.slice(from,to+1),count:rows.length}});
 assert.equal(got.length,205);assert.deepEqual(calls,[[0,99],[100,199],[200,299]]);
 assert.deepEqual(await collectActiveTokens(async()=>({rows:[],count:0})),[]);
});
test("truncated, changing or repeated token pages fail closed",async()=>{
 await assert.rejects(collectActiveTokens(async()=>({rows:[],count:1})),/incomplete/);
 await assert.rejects(collectActiveTokens(async(from)=>({rows:[{id:String(from),token:String(from)}],count:from?3:2}),1),/incomplete/);
 await assert.rejects(collectActiveTokens(async()=>({rows:[{id:"a",token:"a"}],count:2}),1),/incomplete/);
 await assert.rejects(collectActiveTokens(async()=>({rows:[],count:10001})),/incomplete/);
});
test("logout suspension blocks old and newly captured epochs until explicitly resumed",()=>{
 const gate=createNativePushEpoch();const old=gate.capture();gate.suspend();
 assert.equal(gate.isCurrent(old),false);assert.equal(gate.isCurrent(gate.capture()),false);
 gate.resume();assert.equal(gate.isCurrent(gate.capture()),true);assert.equal(gate.isCurrent(old),false);
});
test("local logout can proceed after failed or stalled revocation, without claiming confirmation",async()=>{
 assert.equal(await boundedRevocation(async()=>{}),"confirmed");
 assert.equal(await boundedRevocation(async()=>{throw Error("offline")}),"unconfirmed");
 assert.equal(await boundedRevocation(()=>new Promise(()=>{}),5),"unconfirmed");
});

test("device revocation can recover via stable device ID but never trusts another account's cache",()=>{
 const a={userId:"a",accessToken:"one"},b={userId:"b",accessToken:"two"},cached={token:"old",owner:"a",platform:"android"};
 assert.deepEqual(ownedDeviceRevocationPlan(null,a,"android","device-1"),{deviceId:"device-1",cachedToken:null});
 assert.deepEqual(ownedDeviceRevocationPlan(cached,b,"android","device-1"),{deviceId:"device-1",cachedToken:null});
 assert.deepEqual(ownedDeviceRevocationPlan(cached,a,"web",""),{deviceId:null,cachedToken:null});
 assert.deepEqual(ownedDeviceRevocationPlan(cached,a,"android",""),{deviceId:null,cachedToken:"old"});
 assert.deepEqual(ownedDeviceRevocationPlan(cached,null,"android","device-1"),{deviceId:null,cachedToken:null});
});

test("timed-out local logout revocation aborts future work",async()=>{
 let signal;
 const result=await boundedRevocation(async s=>{signal=s;await new Promise(()=>{});},5);
 assert.equal(result,"unconfirmed");assert.equal(signal.aborted,true);
});
