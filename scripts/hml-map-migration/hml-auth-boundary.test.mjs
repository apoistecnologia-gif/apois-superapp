import test from "node:test";
import assert from "node:assert/strict";
import { HML_ORIGIN, HML_PASSENGER_STORAGE_KEY, HML_DRIVER_STORAGE_KEY, requireHmlOrigin, createHmlAuthFetch } from "./hml-auth-boundary.ts";
test("HML configuration is exact and storage is isolated",()=>{
  requireHmlOrigin(HML_ORIGIN);
  for(const v of [undefined,"",HML_ORIGIN+"/",HML_ORIGIN+"/auth", "https://tbbzkrfupmqdywnzgnms.supabase.co"])assert.throws(()=>requireHmlOrigin(v));
  assert.notEqual(HML_PASSENGER_STORAGE_KEY,"apois-superapp-corridas-auth-v1");
  assert.notEqual(HML_DRIVER_STORAGE_KEY,"sb-tbbzkrfupmqdywnzgnms-auth-token");
  assert.notEqual(HML_DRIVER_STORAGE_KEY,HML_PASSENGER_STORAGE_KEY);
});
test("network boundary rejects foreign destinations before fetch",async()=>{
  let calls=0;
  const guarded=createHmlAuthFetch(async()=>{calls++;return new Response();});
  for(const u of ["/auth/v1/user","https://tbbzkrfupmqdywnzgnms.supabase.co/auth/v1/user",HML_ORIGIN+".evil.invalid/auth",HML_ORIGIN.replace("https:","http:"),HML_ORIGIN.replace("https://","https://user@"),HML_ORIGIN+"#token"])await assert.rejects(guarded(u));
  assert.equal(calls,0);
});
test("auth fetch preserves request and forces no redirect, cookies or cache",async()=>{
  const request=new Request(HML_ORIGIN+"/auth/v1/token?grant_type=password",{method:"POST",body:"{}"});
  const guarded=createHmlAuthFetch(async(input,init)=>{
    assert.equal(input,request);assert.equal(init.redirect,"error");assert.equal(init.credentials,"omit");assert.equal(init.cache,"no-store");assert.equal(init.referrerPolicy,"no-referrer");
    assert.equal(new Headers(init.headers).get("apikey"),"test");return new Response(null,{status:200});
  });
  assert.equal((await guarded(request,{headers:{apikey:"test"},redirect:"follow",credentials:"include"})).status,200);
});
