import test from "node:test";
import assert from "node:assert/strict";
import {pushScope,samePushScope,mayTouchToken,sameRememberedToken,deniedOwnedToken,createNativePushEpoch,nativePushIntentMatches} from "./driver-push-scope.ts";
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
