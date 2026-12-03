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
