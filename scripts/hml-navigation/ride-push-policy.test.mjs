import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { scopePushRecipients, canonicalPushData } from "../../supabase/functions/send-ride-push/scope-policy.ts";
test("ride offer without ride ID is rejected without lookup", async () => {
  let calls=0;
  assert.deepEqual(await scopePushRecipients("driver.new_ride_request",undefined,["a"],async()=>{calls++;return {data:[],error:null}}),{kind:"missing_ride"});
  assert.equal(calls,0);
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
  const preferences=source.indexOf("const { data: preferences, error: preferencesError }");
  const lookup=source.indexOf('.select("id,user_id,token,updated_at")');
  assert.ok(scope>0&&scope<preferences&&preferences<lookup);
  assert.ok(source.includes('admin.rpc("apois_hml_push_recipients"'));
  assert.ok(source.includes('if (scoped.kind === "unavailable") return json(req, { error: "push_scope_unavailable" }, 503)'));
  assert.ok(source.includes('if (!finalUserIds.length) return json(req, { ok: true, sent: 0, reason: "scope_suppressed" }, 200)'));
  assert.ok(source.includes("data: canonicalPushData(finalData, input.event, finalUrl, input.ride_id)"));
  assert.ok(source.includes('.eq("token", row.token).eq("updated_at", row.updated_at)'));
  assert.ok(source.includes('.eq("id", row.id).eq("user_id", row.user_id)'));
  assert.ok(source.includes("if (allowedUsers.length) {"));
});
