import fs from "node:fs";import path from "node:path";import {fileURLToPath} from "node:url";import {createHash} from "node:crypto";import assert from "node:assert/strict";
const [role,root]=process.argv.slice(2);
assert.ok(root&&["passenger","driver"].includes(role)&&fs.realpathSync(root).replaceAll("\\","/").endsWith(role==="passenger"?"/.work/corridas":"/.work/partner-motorista"));
const here=path.dirname(fileURLToPath(import.meta.url)),dest=p=>path.join(root,"src",p),changes=new Map();
function once(s,a,b){assert.equal(s.split(a).length,2,"route anchor drift: "+a);return s.replace(a,b);}
function section(s,a,b,r){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,"route section drift: "+a);return s.slice(0,i)+r+s.slice(j);}
function edit(p,hash,fn){const s=fs.readFileSync(dest(p),"utf8");assert.equal(createHash("sha256").update(s).digest("hex"),hash,"route baseline drift "+p);const out=fn(s);assert.notEqual(s,out,p);assert.doesNotMatch(out,/passenger-routes-compute|DirectionsService|googleMapsLoader/);changes.set(p,out);}
for(const p of ["hml-regional-route-client.ts","hml-regional-route.ts"]){assert.ok(!fs.existsSync(dest("lib/"+p)));changes.set("lib/"+p,fs.readFileSync(path.join(here,p),"utf8"));}
if(role==="passenger"){
 edit("services/routes/route-service.ts","fdcc04698c7f38ad454d26610a76ba464b8e4f4b9b4b5c6923eddc63530745c3",()=>[
 'import {computeHmlRegionalRoute} from "@/lib/hml-regional-route";',
 'import type {RouteRequest,RouteResponse} from "@/types/routes";',
 '// Route preview owns its own cancellation. Do not cache coordinates across users.',
 'class RouteService {',
 ' private abortController:AbortController|null=null;',
 ' async computeRoute(request:RouteRequest):Promise<RouteResponse>{',
 '  this.abortController?.abort();const controller=new AbortController();this.abortController=controller;',
 '  try{return await computeHmlRegionalRoute(request,controller.signal);}',
 '  finally{if(this.abortController===controller)this.abortController=null;}',
 ' }',
 '}',
 'export const routeService=new RouteService();',''].join("\n"));
 edit("hooks/rides/use-passenger-arrival-estimate.ts","e7b029a938281396d685f73dca3a8850679104dec15f0803ab91777605ee6774",s=>{
  s=once(s,'import { supabase } from "@/integrations/supabase/client";','import { computeHmlRegionalRoute } from "@/lib/hml-regional-route";');
  s=once(s,"// Reuse the existing authenticated passenger-routes-compute; frontend throttles","// Use the authenticated regional route contract; frontend throttles");
  // Avoid cancelling every GPS fix: hold latest coordinates in a ref, reset only on ride/phase/destination.
  s=once(s,"  const destinationLng = ride?.destination.lng;","  const destinationLng = ride?.destination.lng;\n  const driverRef=useRef({latitude,longitude});driverRef.current={latitude,longitude};");
  s=section(s,"    let cancelled = false;","    const compute = async () => {",[
   "    let cancelled=false;let busy=false;",
   "    const controller=new AbortController();",
   "    const key=rideId+':'+phase;",
   "    setEstimate(null);requestAt.current={key,time:0};",
   "    if(!phase||!rideId)return ()=>controller.abort();",
   '    const end=phase==="pickup"?{lat:pickupLat,lng:pickupLng}:{lat:destinationLat,lng:destinationLng};',
   "    if(!valid(end.lat)||!valid(end.lng)||!coordinate({lat:end.lat,lng:end.lng}))return ()=>controller.abort();",
   ""].join("\n"));
  s=once(s,'      if (!navigator.onLine || document.visibilityState === "hidden") return;','      if (cancelled||busy||!navigator.onLine||document.visibilityState==="hidden") return;\n      const {latitude,longitude}=driverRef.current;\n      if(!valid(latitude)||!valid(longitude)||!coordinate({lat:latitude,lng:longitude}))return;\n      const start={lat:latitude,lng:longitude};');
  s=once(s,"      requestAt.current = {key,time:now};","      requestAt.current = {key,time:now};busy=true;");
  s=section(s,'        const { data, error } = await supabase.functions.invoke','        const meters = response?.distanceMeters;',[
    "        const response=await computeHmlRegionalRoute({origin:start,destination:{lat:end.lat!,lng:end.lng!}},controller.signal);",
    "        if(cancelled)return;",""].join("\n"));
  s=once(s,"      }\n    };\n    void compute();","      }finally{busy=false;}\n    };\n    void compute();");
  s=once(s,"return () => { cancelled = true; window.clearInterval(pollId); };","return () => { cancelled = true; controller.abort(); window.clearInterval(pollId); };");
  s=once(s,"[rideId,phase,latitude,longitude,pickupLat,pickupLng,destinationLat,destinationLng]","[rideId,phase,pickupLat,pickupLng,destinationLat,destinationLng]");
  // Retry promptly when first real GPS arrives, but retain original 90s throttle.
  s=once(s,"const pollId = window.setInterval(() => { void compute(); }, MIN_INTERVAL_MS);","const pollId = window.setInterval(() => { void compute(); }, 5000);");
  return s;
 });
 edit("components/rides/active/ApoisTripInProgressPremium.tsx","4a4aeee2267a53512baf264aaeeec1aae0583eb3288e78edf5c426d1af4b8149",s=>{
  s=once(s,'import { googleMapsLoader } from "@/services/google/google-maps-loader";','import {computeHmlRegionalRoute} from "@/lib/hml-regional-route";\nimport {decodeRegionalRoute} from "@/lib/hml-regional-route-client";');
  s=once(s,"    let disposed=false;\n    let busy=false;","    let disposed=false;\n    let busy=false;\n    const controller=new AbortController();");
  s=section(s,'        await googleMapsLoader.importLibrary("routes");','        if (meters>0 && seconds>0 && points.length>1){',[
   '        const result=await computeHmlRegionalRoute({origin:current,destination:dest},controller.signal);',
   '        if(disposed)return;',
   '        const meters=result.distanceMeters,seconds=result.durationSeconds,points=decodeRegionalRoute(result.encodedPolyline);',''].join("\n"));
  s=once(s,"        // Do not fabricate an ETA if the Maps Directions service fails.","        if(!disposed)setRoute(null); // Never display an old ETA as a new route.");
  s=once(s,"return ()=>{disposed=true;window.clearInterval(interval);};","return ()=>{disposed=true;controller.abort();window.clearInterval(interval);};");
  s=once(s,"if (lastSuccess.current && distanceMeters(lastSuccess.current,current)<80) return;","if (lastSuccess.current && distanceMeters(lastSuccess.current,current)<80 && Date.now()-lastAttempt.current<180000) return;");
  s=once(s,"    const interval=window.setInterval(()=>{void refreshRoute();},90_000);","    const interval=window.setInterval(()=>{void refreshRoute();},5000);");
  return s;
 });
}else{
 edit("lib/driverRoutes.mobile.ts","1a754364e70666a54b57069235943404b524c3a3a3d9c40972fa7f78f76ad902",()=>[
 'import {computeHmlRegionalRoute} from "@/lib/hml-regional-route";',
 'export type DriverRouteStep={lat:number;lng:number;distanceMeters:number;instruction:string;maneuver?:string|null};',
 'type Point={lat:number;lng:number};',
 'export async function computeDriverRoute({data}:{data:{origin:Point;destination:Point;stops?:Point[]}}){',
 ' const result=await computeHmlRegionalRoute(data);',
 ' return {encodedPolyline:result.encodedPolyline,distanceMeters:result.distanceMeters,durationSeconds:result.durationSeconds,steps:result.steps as DriverRouteStep[]};',
 '}',''].join("\n"));
}
for(const [p,s] of changes)fs.writeFileSync(dest(p),s);
console.log("OFFICIAL_"+role.toUpperCase()+"_REGIONAL_ROUTE_SOURCE_PATCHED");
