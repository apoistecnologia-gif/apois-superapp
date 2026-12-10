// BHO402: integrate BHO400/BHO401 on the disposable Motorista workspace only.
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {patchOfflineGuidance} from './apply-driver-offline-guidance-bho400.candidate.mjs';
import {patchTracking} from './apply-driver-tracking-bho401.candidate.mjs';
const cameraPairs=[["{ ...position, heading: normalizeHeading(position.heading) ?? movementHeading }","{ ...position, heading: bho402CourseRef.current }"],["applyNavigationCamera(map, position, cameraPolyline, activeNavigationDestination, true);","applyNavigationCamera(map, {...position,heading:bho402CourseRef.current}, cameraPolyline, activeNavigationDestination, true);"],["applyNavigationCamera(map, pos, points, dest, true);","applyNavigationCamera(map, {...pos,heading:bho402CourseRef.current}, points, dest, true);"],["applyNavigationCamera(mapRef.current, pos, cameraPolyline, activeNavigationDestination, true);","applyNavigationCamera(mapRef.current, {...pos,heading:bho402CourseRef.current}, cameraPolyline, activeNavigationDestination, true);"],["applyNavigationCamera(m,position,polyline,activeNavigationDestination,true);","applyNavigationCamera(m,{...position,heading:bho402CourseRef.current},polyline,activeNavigationDestination,true);"]];
const oldCamera="return routeHeadingFrom(position, route, destination) ?? normalizeHeading(position.heading);";
const newCamera="return normalizeHeading(position.heading) ?? (position.heading===undefined?routeHeadingFrom(position,route,destination):null);";
// The actual historical camera helper was revised by QA209 and VIDEO_20261112.
// Keep the center offset, gesture ownership and rate guards, but use the same
// measured course as the marker, rather than another independently chosen bearing.
const oldHeadingBlock=[
 '  const routeBearing=routeHeadingFrom(position,route,destination);',
 '  const movementBearing=previous && movedMeters >= 12 ? bearingBetween(previous.origin,position) : null;',
 '  const gpsCourse=normalizeHeading(position.heading);',
 '  const movingCourse=movementBearing != null ? (gpsCourse ?? movementBearing) : null;',
 '  const requestedHeading=nearDestination',
 '    ? (previous?.heading ?? gpsCourse ?? routeBearing)',
 '    : (movingCourse ?? routeBearing ?? gpsCourse);',
 '  let heading=requestedHeading ?? previous?.heading ?? null;',
 '  if (previous?.heading != null && heading != null) {',
 '    const delta=((heading-previous.heading+540)%360)-180;',
 '    const limit=immediate && movedMeters >= 20 ? 42 : 22;',
 '    heading=normalizeHeading(previous.heading+Math.max(-limit,Math.min(limit,delta)));',
 '  }',
 '  if (nearDestination && previous?.heading != null) heading=previous.heading;'
].join("\n");
const newHeadingBlock='  const heading=navigationHeadingFor(position,route,destination);';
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
 const cameraAnchor=(id,a,b)=>{
  try{return replaceChecked(s,a,b);}
  catch(error){console.error("BHO406_CAMERA_ANCHOR_"+id+"_REJECTED");throw error;}
 };
 s=cameraAnchor("HEADING_HELPER",oldCamera,newCamera);
 s=cameraAnchor("HEADING_SELECTION",oldHeadingBlock,newHeadingBlock);
 s=cameraAnchor("MOVEMENT",oldMove,"");
 for(const [i,[a,b]] of cameraPairs.entries())s=cameraAnchor("CALL_"+(i+1),a,b);
 s=cameraAnchor("FOLLOW_DEPS",followDeps,followDeps.replace('position?.heading,','bho401Heading,'));
 s=cameraAnchor("WATCH_ORDER",'p.timestamp<=lastWatchFixAt||','p.timestamp<=Math.max(lastWatchFixAt,roadFixRef.current?.at??0)||');
 if((s.match(/applyNavigationCamera\s*\(/g)||[]).length!==6)throw Error("BHO402 camera call coverage");
 return "// APOIS_BHO402_CAMERA — same real course for all camera calls, including asynchronous fit.\n"+s;
}
// BHO414: unknown course is presentation-only, not absence of a vehicle.
// The neutral icon is screen-aligned; zero here is not GPS north or telemetry.
function presentVehicle(marker,point,coordinate){
 const heading=point.heading;
 const known=typeof heading==="number"&&Number.isFinite(heading)&&heading>=0;
 const element=marker.getElement();
 element.dataset.apoisHeadingKnown=String(known);
 element.style.opacity=point.online===false?".88":"1";
 marker.setRotationAlignment(known?"map":"viewport").setLngLat(coordinate).setRotation(known?heading:0);
}
const surfaceAnchor='/** Provider surface only. No ride mutation or production JWT forwarding. */';
const surfaceHeading='const heading=typeof point.heading==="number"&&Number.isFinite(point.heading)&&point.heading>=0?point.heading:0;';
const surfaceDisplay='owner.marker.getElement().style.opacity=point.online===false?".88":"1";\n   owner.marker.setLngLat(lngLat(point)).setRotation(heading);';
function patchSurface(source){
 let s=replaceChecked(source,oldFilter,newFilter,2);
 if(s.split('if(!point?.vehicle){').length!==2)throw Error("BHO402 anchor drift: vehicle eligibility");
 s=replaceChecked(s,surfaceHeading,'// APOIS_BHO414_VEHICLE_VISIBLE_WITHOUT_COURSE');
 s=replaceChecked(s,surfaceDisplay,'bho414PresentVehicle(owner.marker,point,lngLat(point));');
 s=replaceChecked(s,surfaceAnchor,'const bho414PresentVehicle:(marker:LibreMarker,point:RegionalMarker,coordinate:ReturnType<typeof lngLat>)=>void='+presentVehicle.toString()+';\n'+surfaceAnchor);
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
 const fixture=['// APOIS_BHO401_TRACKING','  const roadFixRef=useRef<RoadFix|null>(null);',oldCamera,oldHeadingBlock,oldMove,'function applyNavigationCamera(', 'applyNavigationCamera( map, '+cameraPairs[0][0]+', route, destination);',...cameraPairs.slice(1).map(x=>x[0]),followDeps,'p.timestamp<=lastWatchFixAt||','  type BHO401Course=unknown;\n  const bho401Heading=bho401Course?.scope===userId?bho401Course.heading:null;\n  const regionalDriverMarkers=useMemo(()=>{'].join("\n");
 const result=patchCamera(fixture);
 const surface=[surfaceAnchor,oldFilter,oldFilter,'if(!point?.vehicle){',surfaceHeading,surfaceDisplay].join("\n");
 const assert=(b,m)=>{if(!b)throw Error(m)};
 let n=0;
 for(const [,b] of cameraPairs){assert(result.includes(b),"camera call");n++;}
 assert(result.indexOf("type BHO401Course=")<result.indexOf(newCamera),"hook moved before camera references");n++;
 assert(result.includes(newCamera)&&!result.includes(oldMove),"no fake direction");n++;
 assert(result.includes("Math.max(lastWatchFixAt,roadFixRef.current?.at??0)"),"watch order");n++;
 const rendered=patchSurface(surface);
 assert(rendered.includes(newFilter)&&rendered.includes('if(!point?.vehicle){')&&!rendered.includes('if(!point?.vehicle||')&&rendered.includes("APOIS_BHO414_VEHICLE_VISIBLE_WITHOUT_COURSE"),"vehicle survives unknown course");n++;
 const element={dataset:{},style:{}},calls={};
 const marker={getElement:()=>element,setRotationAlignment:v=>{calls.alignment=v;return marker;},setLngLat:v=>{calls.coordinate=v;return marker;},setRotation:v=>{calls.rotation=v;return marker;}};
 const coord=[-40,-9];
 for(const heading of [null,undefined,NaN,Infinity,-1,0,90,180,270,359,null]){
  const known=typeof heading==="number"&&Number.isFinite(heading)&&heading>=0;
  presentVehicle(marker,{heading,online:true},coord);
  assert(calls.coordinate===coord&&calls.alignment===(known?"map":"viewport")&&calls.rotation===(known?heading:0)&&element.dataset.apoisHeadingKnown===String(known)&&element.style.opacity==="1","marker presentation");
 }
 presentVehicle(marker,{heading:null,online:false},coord);
 assert(element.style.opacity===".88"&&calls.alignment==="viewport","offline presentation");
 assert(rendered.includes('bho414PresentVehicle(owner.marker,point,lngLat(point));'),"actual vehicle effect delegates presentation");
 console.log("BHO414_VEHICLE_VISIBILITY_12_TESTS_OK");
 assert(patchModel(oldModel).includes("headingKnown:"),"geojson contract");n++;
 assert(result.includes(newHeadingBlock)&&!result.includes(oldHeadingBlock),"real camera uses measured course");
 assert(result.includes("position.heading===undefined?routeHeadingFrom")&&!result.includes("let heading=requestedHeading"),"no second heading smoothing");
 console.log("BHO406_EFFECTIVE_CAMERA_2_TESTS_OK");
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
