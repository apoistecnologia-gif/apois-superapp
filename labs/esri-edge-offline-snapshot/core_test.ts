import {decodeRoute,makeHandler,ROOT,ISSUE} from "./core.ts";
const assert=(x:unknown)=>{if(!x)throw Error("assertion")};
const q={ride:"11111111-1111-1111-1111-111111111111",request_id:"22222222-2222-2222-2222-222222222222",phase:"PICKUP",kind:"INITIAL",origin:[-40.5,-9.4],destination:[-40.499,-9.4]};
Deno.test("strict route JSON",()=>{assert(decodeRoute(JSON.stringify(q)));assert(!decodeRoute(JSON.stringify({...q,origin:[-42,-9.4]})));assert(!decodeRoute(JSON.stringify({...q,token:"secret"})));assert(!decodeRoute(JSON.stringify(q).replace('"phase":"PICKUP"','"phase":"TRIP","phase":"PICKUP"')));assert(!decodeRoute(JSON.stringify({...q,destination:q.origin})))});
Deno.test("initial deploy cannot dispatch anything",async()=>{const h=makeHandler(null,null);for(const path of [ISSUE,ROOT,ROOT+"/solve",ROOT+"/retrieveTravelModes"]){const r=await h(new Request("https://example.test/functions/v1"+path,{method:"POST",body:"{}"}));assert(r.status===503);assert(r.headers.get("Cache-Control")?.includes("no-store"))}assert((await h(new Request("https://example.test/other"))).status===404)});

Deno.test("separated SDK slug cannot issue grants or access identity/map endpoints",async()=>{
 const {SDK_ROOT,MAP_ISSUE,MAP_CURRENT,TARGET}=await import("./core.ts");
 let verified=0,issued=0,taken=0,metadata=0,mapped=0,targeted=0;
 const authority={
  verify:async()=>{verified++;return null},issue:async()=>{issued++;return false},
  take:async()=>{taken++;return null},reserve:async()=>false,current:async()=>false,
 };
 const provider={metadata:async()=>{metadata++;return {}},solve:async()=>{throw Error("unexpected solve")}};
 const map={issue:async()=>{mapped++;return null},current:async()=>{mapped++;return false}};
 const target={target:async()=>{targeted++;return null}};
 const sdk=makeHandler(authority,provider,Date.now,map,target,"sdk");
 const control=makeHandler(authority,provider,Date.now,map,target,"control");
 const req=(path:string,headers:Record<string,string>={},method="GET")=>new Request("https://example.test/functions/v1"+path+(method==="GET"?"?f=json":""),{method,headers,...(method==="POST"?{body:JSON.stringify(q)}:{})});
 for(const path of [ISSUE,TARGET,MAP_ISSUE,MAP_CURRENT,ROOT,ROOT+"/solve",ROOT+"/retrieveTravelModes",SDK_ROOT+"/other"]){
  assert((await sdk(req(path,{"Authorization":"Bearer a.b.c"}))).status===404);
 }
 for(const path of [SDK_ROOT,SDK_ROOT+"/retrieveTravelModes",SDK_ROOT+"/solve",ROOT,ROOT+"/solve"]){
  assert((await control(req(path,{"X-APOIS-Route-Grant":"a".repeat(43)}))).status===404);
 }
 assert((await sdk(req(SDK_ROOT))).status===403);
 assert((await sdk(req(SDK_ROOT,{"Authorization":"Bearer a.b.c","X-APOIS-Route-Grant":"a".repeat(43)}))).status===403);
 assert((await sdk(req(SDK_ROOT,{"X-APOIS-Route-Grant":"invalid"}))).status===403);
 assert((await sdk(req(SDK_ROOT,{"X-APOIS-Route-Grant":"a".repeat(43)}))).status===403);
 assert(taken===1&&verified===0&&issued===0&&metadata===0&&mapped===0&&targeted===0);
 assert((await makeHandler(null,null,Date.now,null,null,"sdk")(req(SDK_ROOT))).status===503);
 assert((await makeHandler(null,null,Date.now,null,null,"sdk")(req(ISSUE))).status===404);
});
