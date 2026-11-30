import {makeHandler,TARGET,type Proof} from "./core.ts";
const id="11111111-1111-1111-1111-111111111111",other="22222222-2222-2222-2222-222222222222";
const p:Proof={actor:id,session:id,driver:other,ride:id,phase:"PICKUP",evidence:id,version:1,target:[-40.5,-9.4],source:"USER_PIN_APPROVED",verifiedMs:1000};
const request=(body:string,headers:Record<string,string>={},path=TARGET)=>new Request("https://example.test/functions/v1"+path,{method:"POST",body,headers:{Authorization:"Bearer a.b.c","Content-Type":"application/json",...headers}});
const valid=JSON.stringify({ride:id,phase:"PICKUP"});
Deno.test("target endpoint stays closed and only returns exact server proof",async()=>{
 let calls=0;const reader={target:async()=>{calls++;return p}};
 if((await makeHandler(null,null)(request(valid))).status!==503)throw Error("closed");
 const h=makeHandler(null,null,()=>1000,null,reader);
 const response=await h(request(valid));
 const value=await response.json();
 if(response.status!==200||calls!==1||Object.keys(value).sort().join(",")!=="driver,latitude,longitude,phase,ride,source"||value.driver!==other||value.longitude!==-40.5||value.latitude!==-9.4||!response.headers.get("cache-control")?.includes("no-store"))throw Error("target");
 for(const body of [JSON.stringify({ride:id,phase:"PICKUP",longitude:-40.5}),valid.replace('"phase":"PICKUP"','"phase":"TRIP","phase":"PICKUP"'),valid.replace(id,"bad")])if((await h(request(body))).status!==400)throw Error("input");
 if((await h(request(valid,{Authorization:"Bearer malformed"}))).status!==400||calls!==1)throw Error("authentication boundary");
 const mismatch=makeHandler(null,null,()=>1000,null,{target:async()=>({...p,ride:other})});
 if((await mismatch(request(valid))).status!==403)throw Error("mismatch");
 const stale=makeHandler(null,null,()=>8001,null,reader);
 if((await stale(request(valid))).status!==403)throw Error("stale");
});
