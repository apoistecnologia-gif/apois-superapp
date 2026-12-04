import test from "node:test";
import assert from "node:assert/strict";
import {pushScope,samePushScope,mayTouchToken} from "./driver-push-scope.ts";
test("legacy cache, logout and different account cannot silently touch old token",()=>{
 const a=pushScope({user:{id:"a"},access_token:"one"}),b=pushScope({user:{id:"b"},access_token:"two"});
 assert.equal(mayTouchToken(null,a),false);assert.equal(mayTouchToken("a",null),false);
 assert.equal(mayTouchToken("a",b),false);assert.equal(mayTouchToken("a",a),true);
 assert.equal(samePushScope(a,b),false);assert.equal(samePushScope(a,null),false);
 assert.equal(samePushScope(a,{userId:"a",accessToken:"rotated"}),false);
 assert.equal(samePushScope(a,{userId:"a",accessToken:"one"}),true);
 assert.equal(pushScope({user:{id:"a"}}),null);
});
