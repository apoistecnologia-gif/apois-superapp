// BHO423: isolated candidate only, preserve active navigation and vehicle rendering.
import {readFileSync,writeFileSync,realpathSync,lstatSync,existsSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
export function patchIdleCamera(s){
 const guard=(v,k)=>{if(!v)throw Error("BHO423_"+k)};
 const once=(a,b,k)=>{guard(s.split(a).length===2,k);s=s.replace(a,()=>b)};
 guard(s.includes("APOIS_BHO421_WATCHDOG")&&s.includes("APOIS_DRIVER_IDLE_GPS_CAMERA_V2")&&s.includes("APOIS_BHO402_CAMERA"),"BASE");
 guard(!s.includes("APOIS_BHO423_IDLE_ZOOM"),"REPEATED");
 const imp='import type { Map as LibreMap } from "maplibre-gl";';
 once(imp,imp+'\nimport {idleZoomMemory as bho423Zoom} from "@/lib/driver-idle-zoom-bho423.mjs";',"IMPORT");
 const zoomStart='    const onZoomStart=(event:{originalEvent?:unknown})=>{if(event.originalEvent)onDragStart();};';
 once(zoomStart,`    // APOIS_BHO423_IDLE_ZOOM: only user gestures, only idle, no saved location.
    let manualZoom=false;
    const idleZoomAllowed=()=>!!userId&&!bho422AuthRevoked.current&&!activeRef.current&&!incomingRef.current&&!ratingRide;
    const onZoomStart=(event:{originalEvent?:unknown})=>{
      manualZoom=!!event.originalEvent&&idleZoomAllowed();
      if(event.originalEvent)onDragStart();
    };
    const onZoomEnd=()=>{
      if(manualZoom&&idleZoomAllowed())bho423Zoom.save(userId,map.getZoom(),Date.now());
      manualZoom=false;
    };`,"GESTURE");
 once('    map.on("zoomstart",onZoomStart);','    map.on("zoomstart",onZoomStart);\n    map.on("zoomend",onZoomEnd);',"LISTENER");
 once('map.off("zoomstart",onZoomStart);','map.off("zoomstart",onZoomStart); map.off("zoomend",onZoomEnd);',"CLEANUP");
 once('  }, [initialMapCenter,mapReadyNonce]);','  }, [initialMapCenter,mapReadyNonce,userId,ratingRide]);',"DEPS");
 once('if(!active&&!incoming){smoothPanZoom(m,position,16,350);idleCameraMapRef.current=m;}','if(!active&&!incoming){smoothPanZoom(m,position,ratingRide?16:bho423Zoom.read(userId,Date.now()),350);idleCameraMapRef.current=m;}',"READY");
 once('      smoothPanZoom(map,position,16,450);','      smoothPanZoom(map,position,ratingRide?16:bho423Zoom.read(userId,Date.now()),450);',"IDLE");
 once('  },[position,mapReadyNonce,active,incoming]);','  },[position,mapReadyNonce,active,incoming,userId,ratingRide]);',"IDLE_DEPS");
 once('zoom={stableMapZoom}\n','zoom={!active&&!incoming&&!ratingRide&&isRegionalPoint(position)?bho423Zoom.read(userId,Date.now()):stableMapZoom}\n',"INITIAL");
 const gps='smoothPanZoom(mapRef.current, { lat, lng }, 16, 700);';
 const count=s.split(gps).length-1;guard(count>=1&&count<=3,"GPS_ZOOM_COUNT");
 s=s.replaceAll(gps,'smoothPanZoom(mapRef.current, { lat, lng }, activeRef.current||incomingRef.current?16:bho423Zoom.read(userId,Date.now()), 700);');
 once('  function recenter() {','  function recenter() {\n    bho423Zoom.clear();',"RECENTER");
 once('        bho422AuthRevoked.current=true;','        bho422AuthRevoked.current=true;\n        bho423Zoom.clear();',"AUTH");
 return s;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
 if(!root.replaceAll('\\','/').endsWith('/.work/partner-motorista'))throw Error('BHO423_WORKSPACE');
 const p=join(root,'src/routes/motorista.app.tsx'),st=lstatSync(p);
 if(!st.isFile()||st.isSymbolicLink()||!realpathSync(p).startsWith(root+'/')||st.size>4*1024*1024)throw Error('BHO423_INPUT');
 const names=['driver-idle-zoom-bho423.mjs','driver-idle-zoom-bho423.d.mts'],targets=names.map(n=>join(root,'src/lib',n));
 if(targets.some(t=>existsSync(t)))throw Error('BHO423_DUPLICATE');
 let result;try{result=patchIdleCamera(readFileSync(p,'utf8'));}catch(e){console.error(e instanceof Error&&/^BHO423_[A-Z_]+$/.test(e.message)?e.message:'BHO423_UNKNOWN');process.exit(1);}
 for(let i=0;i<names.length;i++)writeFileSync(targets[i],readFileSync(join(here,names[i]),'utf8'),{flag:'wx'});
 writeFileSync(p,result);console.log('BHO423_IDLE_ZOOM_CANDIDATE_APPLIED_NO_APK');
}
