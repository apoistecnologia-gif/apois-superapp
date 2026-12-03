import assert from "node:assert/strict";
import {test} from "node:test";
import {parseRecoveryCallback,recoveryGrant,matchesRecoveryGrant} from "./passenger-recovery-proof.ts";
const native="br.com.apois.app://auth/corridas-reset";
test("exact product callback and single PKCE code",()=>{
 assert.deepEqual(parseRecoveryCallback(native+"?code=fixture&sb_flow_id=flow"),{code:"fixture",flowId:"flow"});
 assert.deepEqual(parseRecoveryCallback(native+"#code=fixture"),{code:"fixture"});
 for(const url of [native+"-extra?code=x","br.com.apois.app://auth/reset?code=x","br.com.apois.app://auth/callback?code=x","br.com.apois.app://auth/email-change?code=x",native+"?code=x#code=y",native+"?code=x&access_token=x",native+"?code=x&refresh_token=x",native+"?code=x&error=expired",native+"?type=signup&code=x",native+"?code=",native+"?code=x&sb_flow_id=a&sb_flow_id=b"])assert.equal(parseRecoveryCallback(url),null,url);
});
test("web recovery hash exact and same origin",()=>{
 assert.deepEqual(parseRecoveryCallback("https://qa.invalid/?code=x#/redefinir-senha","https://qa.invalid"),{code:"x"});
 assert.equal(parseRecoveryCallback("https://foreign.invalid/?code=x#/redefinir-senha","https://qa.invalid"),null);
 assert.equal(parseRecoveryCallback("https://qa.invalid/?code=x#/login","https://qa.invalid"),null);
});
test("ordinary session, wrong flow and empty exchange cannot grant password recovery",()=>{
 const session={user:{id:"u"},access_token:"fixture"};
 for(const data of [null,{session},{session,redirectType:"signup"},{session,redirectType:null},{session:null,redirectType:"recovery"}])assert.equal(recoveryGrant(data,1000),null);
 assert.ok(recoveryGrant({session,redirectType:"recovery"},1000));
});
test("proof is bound to exact account and token and expires",()=>{
 const session={user:{id:"u"},access_token:"fixture"};
 const g=recoveryGrant({session,redirectType:"recovery"},1000);
 assert.equal(matchesRecoveryGrant(g,session,1000),true);
 assert.equal(matchesRecoveryGrant(g,{...session,user:{id:"other"}},1000),false);
 assert.equal(matchesRecoveryGrant(g,{...session,access_token:"rotated"},1000),false);
 assert.equal(matchesRecoveryGrant(g,null,1000),false);
 assert.equal(matchesRecoveryGrant(g,session,301000),false);
 assert.equal(matchesRecoveryGrant(g,session,999),false);
});
