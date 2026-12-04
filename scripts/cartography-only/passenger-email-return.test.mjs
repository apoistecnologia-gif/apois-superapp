import assert from "node:assert/strict";
import {test} from "node:test";
import {parseEmailReturn,readEmailReturn,emailChangeVerified,digestEmailValue} from "./passenger-email-return.ts";
test("exact native email paths; legacy Entregas and Google are not handled",()=>{
 assert.deepEqual(parseEmailReturn("br.com.apois.app://auth/corridas-confirm?code=fixture",10),{kind:"confirm",state:"returned",at:10});
 assert.deepEqual(parseEmailReturn("br.com.apois.app://auth/corridas-email-change?message=fixture",10),{kind:"change",state:"returned",at:10});
 for(const u of ["br.com.apois.app://auth/email-change?code=x","br.com.apois.app://auth/callback?code=x","br.com.apois.app://auth/corridas-reset?code=x","br.com.apois.app://auth/corridas-confirm-extra?code=x","https://auth/corridas-confirm?code=x"])assert.equal(parseEmailReturn(u),null);
 for(const q of ["?error=expired","?code=a#code=b","?access_token=fixture"])assert.equal(parseEmailReturn("br.com.apois.app://auth/corridas-confirm"+q,10).state,"rejected");
});
test("notice is time scoped and stores no callback credential",()=>{
 const r=parseEmailReturn("br.com.apois.app://auth/corridas-confirm?code=secret&sb_flow_id=fixture",10);
 assert.deepEqual(Object.keys(r),["kind","state","at"]);
 assert.equal(readEmailReturn(JSON.stringify(r),120011),null);
 assert.equal(readEmailReturn(JSON.stringify(r),9),null);
});
test("only the expected Auth account and confirmed server email can prove change",async()=>{
 const i={userId:"a",emailHash:await digestEmailValue("new@example.invalid"),at:100};
 const u={id:"a",email:"NEW@example.invalid",email_confirmed_at:"fixture"};
 assert.equal(await emailChangeVerified(i,u,100),true);
 for(const v of [null,{...u,id:"b"},{...u,email:"old@example.invalid"},{...u,email_confirmed_at:undefined}])assert.equal(await emailChangeVerified(i,v,100),false);
 assert.equal(await emailChangeVerified(i,u,100+86400001),false);
});

import {requestProfileRecovery} from "./passenger-profile-recovery.ts";
test("profile recovery requires explicit verified same account and sends only existing native callback",async()=>{
 let calls=[];
 const session={user:{id:"fixture"},access_token:"test-token"};
 const user={id:"fixture",email:"FIXTURE@example.invalid",email_confirmed_at:"yes",identities:[{provider:"email"}]};
 const deps={current:()=>true,session:async()=>({session}),user:async()=>({user}),request:async(email,redirect)=>{calls.push([email,redirect]);return {};}};
 assert.equal(await requestProfileRecovery("fixture",true,"http://localhost",deps),"requested");
 assert.deepEqual(calls,[["fixture@example.invalid","br.com.apois.app://auth/corridas-reset"]]);
 calls=[];
 assert.equal(await requestProfileRecovery("fixture",false,"https://example.invalid",deps),"requested");
 assert.deepEqual(calls,[["fixture@example.invalid","https://example.invalid/#/redefinir-senha"]]);
 calls=[];
 for(const u of [{...user,id:"other"},{...user,identities:[{provider:"google"}]},{...user,email_confirmed_at:undefined}]){
  assert.notEqual(await requestProfileRecovery("fixture",true,"",{...deps,user:async()=>({user:u})}),"requested");
 }
 assert.equal(await requestProfileRecovery("fixture",false,"http://example.invalid",deps),"unavailable");
 assert.equal(await requestProfileRecovery("fixture",true,"",{...deps,current:()=>false}),"session_changed");
 let reads=0;
 assert.equal(await requestProfileRecovery("fixture",true,"",{...deps,session:async()=>({session:++reads===1?session:{...session,access_token:"other-token"}})}),"session_changed");
 assert.deepEqual(calls,[]);
 assert.equal(await requestProfileRecovery("fixture",true,"",{...deps,request:async()=>({error:new Error("offline")})}),"unavailable");
});
