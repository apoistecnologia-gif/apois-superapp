import {makeHandler,MAP_ISSUE} from "./core.ts";
const q={ride:"11111111-1111-1111-1111-111111111111",request_id:"22222222-2222-2222-2222-222222222222",phase:"PICKUP",kind:"INITIAL",origin:[-40.5,-9.4],destination:[-40.499,-9.4]};
const url="https://example.test/functions/v1"+MAP_ISSUE;
const a=(x:unknown)=>{if(!x)throw Error("assertion")};
Deno.test("map path closed by default and isolated from route grants",async()=>{
 const req=()=>new Request(url,{method:"POST",body:JSON.stringify(q),headers:{"content-type":"application/json","authorization":"Bearer a.b.c","x-apois-app-instance":"77777777-7777-7777-7777-777777777777"}});
 a((await makeHandler(null,null)(req())).status===503);
 let calls=0;const handler=makeHandler(null,null,Date.now,{issue:async()=>{calls++;return {session_token:"offline-test-token",max_age_ms:1000}}});
 const res=await handler(req());a(res.status===200&&res.headers.get("cache-control")?.includes("no-store"));a(calls===1);
 const bad=req();bad.headers.set("x-apois-route-grant","a".repeat(43));a((await handler(bad)).status===400);a(calls===1);
 const noAuth=req();noAuth.headers.delete("authorization");a((await handler(noAuth)).status===400);a(calls===1);
 a((await handler(new Request(url,{method:"POST",body:JSON.stringify({...q,kind:"REROUTE"}),headers:req().headers}))).status===400);a(calls===1);
});

Deno.test("map-current is read-only and never falls back to issuance",async()=>{
 const endpoint="https://example.test/functions/v1/apois-esri-hml/map-current";
 let issued=0,checked=0,allowed=true;
 const map={issue:async()=>{issued++;return {session_token:"offline-test-token",max_age_ms:1000}},current:async()=>{checked++;return allowed}};
 const request=(body=q,headers:Record<string,string>={})=>new Request(endpoint,{method:"POST",body:JSON.stringify(body),headers:{"content-type":"application/json","authorization":"Bearer a.b.c","x-apois-app-instance":"77777777-7777-7777-7777-777777777777",...headers}});
 a((await makeHandler(null,null)(request())).status===503);
 a((await makeHandler(null,null,Date.now,{issue:map.issue})(request())).status===503);
 const handler=makeHandler(null,null,Date.now,map);
 const ok=await handler(request());a(ok.status===200&&JSON.stringify(await ok.json())==='{"current":true}'&&ok.headers.get("cache-control")?.includes("no-store"));
 allowed=false;a((await handler(request())).status===403);
 a((await handler(request({...q,kind:"REROUTE"}))).status===400);
 a((await handler(request(q,{"authorization":"Bearer invalid"}))).status===400);
 a((await handler(request(q,{"x-apois-app-instance":"invalid"}))).status===400);
 a(issued===0&&checked===2);
});
