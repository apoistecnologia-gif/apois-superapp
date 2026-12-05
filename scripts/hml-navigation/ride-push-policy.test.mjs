import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { scopePushRecipients, canonicalPushData, firebaseConfigurationStatus, requireFirebaseConfiguration, GOOGLE_FCM_TOKEN_URI, checkPushDeliveryEligibility, completePushPreferences, completePushTokens } from "../../supabase/functions/send-ride-push/scope-policy.ts";
test("ride offer without ride ID is rejected without lookup", async () => {
  let calls=0;
  assert.deepEqual(await scopePushRecipients("driver.new_ride_request",undefined,["a"],async()=>{calls++;return {data:[],error:null}}),{kind:"missing_ride"});
  assert.equal(calls,0);
});
test("all ride events require a ride ID even for explicit privileged audience",async()=>{
 for(const event of ["ride.accepted","ride.completed","ride.cancelled","ride.future_event"]){
  assert.deepEqual(await scopePushRecipients(event,undefined,["a"],async()=>{throw Error("unexpected lookup")}),{kind:"missing_ride"});
 }
});
test("ride scope narrows recipients and never adds outsiders",async()=>{
  const scoped=await scopePushRecipients("ride.accepted","ride-1",["a","b"],async(ride,event,users)=>{
    assert.deepEqual([ride,event,users],["ride-1","ride.accepted",["a","b"]]);
    return {data:["b","outsider"],error:null};
  });
  assert.deepEqual(scoped,{kind:"allowed",users:["b"]});
});
test("empty official scope suppresses all recipients",async()=>{
  assert.deepEqual(await scopePushRecipients("ride.accepted","ride",["a"],async()=>({data:[],error:null})),{kind:"allowed",users:[]});
});
test("missing, malformed or failed RPC never permits ride push",async()=>{
  for(const lookup of [async()=>({data:null,error:null}),async()=>({data:["a",123],error:null}),async()=>({data:["a"],error:"db_error"}),async()=>{throw Error("transport")}]) {
    assert.deepEqual(await scopePushRecipients("ride.accepted","ride",["a"],lookup),{kind:"unavailable"});
  }
});
test("non-ride notification preserves existing explicit audience behavior",async()=>{
  assert.deepEqual(await scopePushRecipients("admin.notice",undefined,["a"],async()=>{throw Error("unexpected lookup")}),{kind:"allowed",users:["a"]});
});
test("extra data cannot override canonical event URL or ride ID",()=>{
  assert.deepEqual(canonicalPushData({event:"fake",url:"bad",ride_id:"other",custom:"ok"},"ride.accepted","/motorista/app","ride-1"),{event:"ride.accepted",url:"/motorista/app",ride_id:"ride-1",custom:"ok"});
});
test("exact candidate wires scope before token lookup and avoids stale deactivation",()=>{
  const source=readFileSync(new URL("../../supabase/functions/send-ride-push/index.ts",import.meta.url),"utf8");
  const scope=source.indexOf("const scoped = await scopePushRecipients(");
  const preferences=source.indexOf("const preferencePage = await admin");
  const lookup=source.indexOf('.select("id,user_id,token,updated_at",{count:"exact"})');
  assert.ok(scope>0&&scope<preferences&&preferences<lookup);
  assert.ok(source.includes('admin.rpc("apois_hml_push_recipients"'));
  assert.ok(source.includes('if (scoped.kind === "unavailable") return json(req, { error: "push_scope_unavailable" }, 503)'));
  assert.ok(source.includes('if (!finalUserIds.length) return json(req, { ok: true, sent: 0, reason: "scope_suppressed" }, 200)'));
  assert.ok(source.includes("data: canonicalPushData(finalData, input.event, finalUrl, input.ride_id)"));
  assert.ok(source.includes('.eq("token", row.token).eq("updated_at", row.updated_at)'));
  assert.ok(source.includes('.eq("id", row.id).eq("user_id", row.user_id)'));
  assert.ok(source.includes("if (allowedUsers.length) {"));
});

const fakeAccount={project_id:"fixture-project",client_email:"fixture@example.invalid",private_key:"-----BEGIN PRIVATE KEY-----\nsynthetic-no-key\n-----END PRIVATE KEY-----",token_uri:GOOGLE_FCM_TOKEN_URI};
test("Firebase config only accepts exact verified project and Google endpoint",()=>{
 assert.equal(firebaseConfigurationStatus(fakeAccount,"fixture-project").ready,true);
 assert.equal(requireFirebaseConfiguration(fakeAccount,"fixture-project"),fakeAccount);
 for(const [account,expected] of [[fakeAccount,""],[fakeAccount,"other-project"],[{...fakeAccount,project_id:"../../wrong"},"fixture-project"],[{...fakeAccount,token_uri:"https://example.invalid/token"},"fixture-project"],[{...fakeAccount,private_key:"bad"},"fixture-project"],[null,"fixture-project"]]){
  assert.equal(firebaseConfigurationStatus(account,expected).ready,false);
  assert.throws(()=>requireFirebaseConfiguration(account,expected),{message:"firebase_configuration_unconfirmed"});
 }
});
test("readiness check reveals no credential values",()=>{
 const status=firebaseConfigurationStatus(fakeAccount,"fixture-project");
 assert.ok(Object.values(status).every(value=>typeof value==="boolean"));
});
test("Firebase transport uses verified project, fixed endpoint and diagnostics never prove delivery",()=>{
 const s=readFileSync(new URL("../../supabase/functions/send-ride-push/index.ts",import.meta.url),"utf8");
 assert.ok(s.includes('Deno.env.get("APOIS_CORRIDAS_FIREBASE_PROJECT_ID")'));
 assert.ok(s.includes("requireFirebaseConfiguration(parseServiceAccount(), EXPECTED_FIREBASE_PROJECT)"));
 assert.ok(s.includes("fetch(GOOGLE_FCM_TOKEN_URI,"));
 assert.ok(!s.includes("fetch(account.token_uri"));
 assert.ok(s.includes("delivery_verified: false"));
 assert.ok(s.includes("active_device_tokens: tokenCountKnown ? activeTokens : null"));
 assert.ok(s.indexOf("const account = tokenRows")<s.indexOf("const bearer = account ? await accessToken"));
});

test("delivery lease check requires exact token ID, owner and revision without passing raw token",async()=>{
 const row={id:"token-id",user_id:"owner-id",updated_at:"revision"};
 assert.equal(await checkPushDeliveryEligibility(row,async(...args)=>{assert.deepEqual(args,["token-id","owner-id","revision"]);return {data:true,error:null}}),"eligible");
 assert.equal(await checkPushDeliveryEligibility(row,async()=>({data:false,error:null})),"stale");
 for(const lookup of [async()=>({data:null,error:null}),async()=>({data:"true",error:null}),async()=>({data:true,error:"failed"}),async()=>{throw Error("offline")}])assert.equal(await checkPushDeliveryEligibility(row,lookup),"unavailable");
 assert.equal(await checkPushDeliveryEligibility({...row,updated_at:""},async()=>{throw Error("must not call")}),"unavailable");
});
test("delivery candidate preflights all token snapshots and checks again before sending",()=>{
 const s=readFileSync(new URL("../../supabase/functions/send-ride-push/index.ts",import.meta.url),"utf8");
 const first=s.indexOf("const state=await checkPushDeliveryEligibility(row,deliveryLookup)");
 const oauth=s.indexOf("const bearer = account ? await accessToken");
 const second=s.indexOf("const current=await checkPushDeliveryEligibility(row,deliveryLookup)");
 const send=s.indexOf("`https://fcm.googleapis.com/v1/projects/");
 assert.ok(first>0&&first<oauth&&oauth<second&&second<send);
 assert.ok(s.includes('if(state==="unavailable")return json(req,{error:"push_delivery_authority_unavailable",sent:0},503)'));
 assert.ok(s.includes('if(current==="unavailable"){deliveryAuthorityUnavailable=true;unavailableOwners.add(row.user_id);unattemptedDueToAuthority++;continue;}'));
 assert.ok(s.includes("if(deliveryAuthorityUnavailable){unavailableOwners.add(row.user_id);unattemptedDueToAuthority++;continue;}"));
 assert.ok(s.includes("!outcomes.has(id) && !unavailableOwners.has(id)"));
 assert.ok(s.includes("attempted: sent + failedDevices + unknownDevices"));
 assert.ok(s.includes("unknownDevices++;outcome.unknown++;transportUnavailable=true"));
});

test("preference snapshot cannot turn truncated or malformed results into opt-in",()=>{
 const row={user_id:"u",ride_updates:false,ride_requests:true};
 const page=data=>({data,count:data.length,error:null});
 assert.deepEqual(completePushPreferences(page([]),["u"]),[]);
 assert.deepEqual(completePushPreferences(page([row]),["u"]),[row]);
 for(const bad of [{data:[],count:1,error:null},{data:[],count:null,error:null},{data:[row],count:1,error:"failed"},page([row,row]),page([{...row,user_id:"outside"}]),page([{...row,ride_updates:null}])])assert.equal(completePushPreferences(bad,["u"]),null);
});
test("token snapshot rejects incomplete rows and duplicated or foreign recipients",()=>{
 const row={id:"a",user_id:"u",token:"synthetic",updated_at:"revision"};
 const page=data=>({data,count:data.length,error:null});
 assert.deepEqual(completePushTokens(page([row]),["u"]),[row]);
 for(const bad of [{data:[row],count:2,error:null},{data:[],count:null,error:null},page([row,{...row,id:"b"}]),page([row,{...row,token:"other"}]),page([{...row,user_id:"outside"}]),page([{...row,token:" "}])])assert.equal(completePushTokens(bad,["u"]),null);
});
