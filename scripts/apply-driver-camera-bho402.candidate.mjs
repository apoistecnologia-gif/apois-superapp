// BHO402: integrate BHO400/BHO401 on the disposable Motorista workspace only.
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {patchOfflineGuidance} from './apply-driver-offline-guidance-bho400.candidate.mjs';
import {patchTracking} from './apply-driver-tracking-bho401.candidate.mjs';
const cameraPairs=[["{ ...position, heading: normalizeHeading(position.heading) ?? movementHeading }","{ ...position, heading: bho402CourseRef.current }"],["applyNavigationCamera(map, position, cameraPolyline, activeNavigationDestination, true);","applyNavigationCamera(map, {...position,heading:bho402CourseRef.current}, cameraPolyline, activeNavigationDestination, true);"],["applyNavigationCamera(map, pos, points, dest, true);","applyNavigationCamera(map, {...pos,heading:bho402CourseRef.current}, points, dest, true);"],["applyNavigationCamera(mapRef.current, pos, cameraPolyline, activeNavigationDestination, true);","applyNavigationCamera(mapRef.current, {...pos,heading:bho402CourseRef.current}, cameraPolyline, activeNavigationDestination, true);"],["applyNavigationCamera(m,position,polyline,activeNavigationDestination,true);","applyNavigationCamera(m,{...position,heading:bho402CourseRef.current},polyline,activeNavigationDestination,true);"]];
const oldCamera="return normalizeHeading(position.heading) ?? routeHeadingFrom(position, route, destination);";
const newCamera="return normalizeHeading(position.heading) ?? (position.heading===undefined?routeHeadingFrom(position,route,destination):null);";
const oldMove="      const previous = lastNavigationPositionRef.current;\n      const movementHeading = previous && haversineKm(previous, position) > 0.006\n        ? bearingBetween(previous, position)\n        : null;\n";
const followDeps="  }, [position?.lat, position?.lng, position?.heading, active?.id, active?.status, polyline, activeNavigationDestination, inNavigationMode]);";
const oldFilter="[\"==\",[\"get\",\"kind\"],\"driver\"]";
const newFilter="[\"all\",[\"==\",[\"get\",\"kind\"],\"driver\"],[\"==\",[\"get\",\"headingKnown\"],true]]";
const oldModel="heading:typeof p.heading===\"number\"&&Number.isFinite(p.heading)?((p.heading%360)+360)%360:0,";
const newModel="headingKnown:typeof p.heading===\"number\"&&Number.isFinite(p.heading)&&p.heading>=0,heading:typeof p.heading===\"number\"&&Number.isFinite(p.heading)?((p.heading%360)+360)%360:0,";
function replaceChecked(s,a,b,n=1){if(s.split(a).length!==n+1)throw Error("BHO402 anchor drift: "+a.slice(0,90));return s.replaceAll(a,()=>b);}
function patchCamera(source){
 let s=source;
 if(!s.includes("APOIS_BHO401_TRACKING")||s.includes("APOIS_BHO402_CAMERA"))throw Error("BHO402 wrong input");
 const start=s.indexOf("  type BHO401Course="),end=s.indexOf("  const regionalDriverMarkers=useMemo(()=>{",start);
 if(start<0||end<start||end-start>6000)throw Error("BHO402 course block");
 let block=s.slice(start,end);
 block=replaceChecked(block,'const bho401Heading=bho401Course?.scope===userId?bho401Course.heading:null;','const bho401Heading=bho401Course&&bho401Course.scope===userId?bho401Course.heading:null;\n  const bho402CourseRef=useRef<number|null>(null);bho402CourseRef.current=bho401Heading;');
 s=s.slice(0,start)+s.slice(end);
 const anchor='  const roadFixRef=useRef<RoadFix|null>(null);';
 s=replaceChecked(s,anchor,anchor+"\n"+block);
 s=replaceChecked(s,oldCamera,newCamera);
 s=replaceChecked(s,oldMove,"");
 for(const [a,b] of cameraPairs)s=replaceChecked(s,a,b);
 s=replaceChecked(s,followDeps,followDeps.replace('position?.heading,','bho401Heading,'));
 s=replaceChecked(s,'p.timestamp<=lastWatchFixAt||','p.timestamp<=Math.max(lastWatchFixAt,roadFixRef.current?.at??0)||');
 return "// APOIS_BHO402_CAMERA — same real course for all camera calls, including asynchronous fit.\n"+s;
}
function patchSurface(source){
 let s=replaceChecked(source,oldFilter,newFilter,2);
 s=replaceChecked(s,'if(!point?.vehicle){','if(!point?.vehicle||typeof point.heading!=="number"||!Number.isFinite(point.heading)||point.heading<0){');
 s=replaceChecked(s,'const heading=typeof point.heading==="number"&&Number.isFinite(point.heading)&&point.heading>=0?point.heading:0;','const heading=point.heading!;');
 return s;
}
function patchModel(source){return replaceChecked(source,oldModel,newModel);}
// BHO405: public diagnostics are fixed codes, never source lines or error messages.
function diagnosticReason(stage,message){
 const m=typeof message==="string"?message:"";
 if(stage==="OFFLINE"){
  if(m.startsWith("BHO400 missing boundary: "))return "BOUNDARY";
  if(m.startsWith("BHO400 anchor drift: "))return "ANCHOR";
  if(m==="BHO400 input rejected")return "INPUT";
 }
 if(stage==="TRACKING"){
  if(m.startsWith("missing boundary "))return "BOUNDARY";
  if(m.startsWith("BHO401 anchor drift: "))return "ANCHOR";
  if(m==="invalid source")return "INPUT";
 }
 if(stage==="CAMERA"||stage==="SURFACE"||stage==="MODEL"){
  if(m==="BHO402 wrong input")return "INPUT";
  if(m==="BHO402 course block")return "COURSE_BLOCK";
  if(m.startsWith("BHO402 anchor drift: "))return "ANCHOR";
 }
 return "OTHER";
}
function checkedStage(stage,fn){
 console.log("BHO405_STAGE_"+stage+"_BEGIN");
 try{const result=fn();console.log("BHO405_STAGE_"+stage+"_OK");return result;}
 catch(error){console.error("BHO405_DIAG_"+stage+"_"+diagnosticReason(stage,error?.message));throw error;}
}
function tests(){
 const fixture=['// APOIS_BHO401_TRACKING','  const roadFixRef=useRef<RoadFix|null>(null);',oldCamera,oldMove,...cameraPairs.map(x=>x[0]),followDeps,'p.timestamp<=lastWatchFixAt||','  type BHO401Course=unknown;\n  const bho401Heading=bho401Course?.scope===userId?bho401Course.heading:null;\n  const regionalDriverMarkers=useMemo(()=>{'].join("\n");
 const result=patchCamera(fixture);
 const surface=[oldFilter,oldFilter,'if(!point?.vehicle){','const heading=typeof point.heading==="number"&&Number.isFinite(point.heading)&&point.heading>=0?point.heading:0;'].join("\n");
 const assert=(b,m)=>{if(!b)throw Error(m)};
 let n=0;
 for(const [,b] of cameraPairs){assert(result.includes(b),"camera call");n++;}
 assert(result.indexOf("type BHO401Course=")<result.indexOf(newCamera),"hook moved before camera references");n++;
 assert(result.includes(newCamera)&&!result.includes(oldMove),"no fake direction");n++;
 assert(result.includes("Math.max(lastWatchFixAt,roadFixRef.current?.at??0)"),"watch order");n++;
 assert(patchSurface(surface).includes(newFilter)&&patchSurface(surface).includes('point.heading<0'),"unknown course neutral");n++;
 assert(patchModel(oldModel).includes("headingKnown:"),"geojson contract");n++;
 for(const bad of [fixture.replace(oldMove,""),result]){let rejected=false;try{patchCamera(bad)}catch{rejected=true}assert(rejected,"guard");n++;}
 for(const [stage,msg,expected] of [["OFFLINE","BHO400 anchor drift: PRIVATE_SENTINEL","ANCHOR"],["TRACKING","missing boundary PRIVATE_SENTINEL","BOUNDARY"],["CAMERA","BHO402 course block","COURSE_BLOCK"],["SURFACE","unexpected PRIVATE_SENTINEL","OTHER"],["MODEL","BHO402 anchor drift: PRIVATE_SENTINEL","ANCHOR"]]){
  assert(diagnosticReason(stage,msg)===expected&&!diagnosticReason(stage,msg).includes("PRIVATE_SENTINEL"),"diagnostic allowlist");
 }
 console.log("BHO405_DIAGNOSTIC_ALLOWLIST_5_TESTS_OK");
 return n;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv[2]==="--self-test"){console.log("BHO402_CAMERA_"+tests()+"_TESTS_OK_NO_INTEGRATION");}
 else{
 const root=realpathSync(process.argv[2]);if(!root.replaceAll("\\","/").endsWith("/.work/partner-motorista"))throw Error("disposable Motorista only");
 const paths=["src/routes/motorista.app.tsx","src/components/maps/RegionalMapSurface.tsx","src/components/maps/regional-map-model.ts"].map(p=>join(root,p));
 for(const p of paths){const st=lstatSync(p);if(!st.isFile()||st.isSymbolicLink()||st.size>4*1024*1024||!realpathSync(p).startsWith(root+"/"))throw Error("unsafe input");}
 const [route,surface,model]=paths.map(p=>readFileSync(p,"utf8"));
 const guided=checkedStage("OFFLINE",()=>patchOfflineGuidance(route));
 const tracked=checkedStage("TRACKING",()=>patchTracking(guided));
 const outputs=[checkedStage("CAMERA",()=>patchCamera(tracked)),checkedStage("SURFACE",()=>patchSurface(surface)),checkedStage("MODEL",()=>patchModel(model))];
 for(let i=0;i<paths.length;i++)writeFileSync(paths[i],outputs[i]);
 console.log("BHO402_OFFLINE_TRACKING_CAMERA_OVERLAYS_APPLIED_NO_EMISSION");
 }
}
