// Final Motorista-only pass, after BHO988 and before the floating safety/chat rail.
// No lifecycle, GPS, route request, heading or session is owned by this pass.
import {lstatSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

function need(ok, label) {
  if (!ok) throw Error('APOIS_CAMERA86_' + label);
}
function at(source, text, label) {
  const i = source.indexOf(text);
  need(i >= 0 && i === source.lastIndexOf(text), label);
  return i;
}
function once(source, text, replacement, label) {
  at(source, text, label);
  return source.replace(text, () => replacement);
}

const limited = 'typeof navigator!=="undefined"&&((navigator.hardwareConcurrency>0&&navigator.hardwareConcurrency<=2)||("deviceMemory" in navigator&&Number(navigator.deviceMemory)>0&&Number(navigator.deviceMemory)<=2))';
const rail = 'data-apois-view-buttons-86="true"';
const surfaceMark = 'data-apois-perspective-86={perspective?"3d":"2d"}';
const credits = 'map.addControl(new lib.AttributionControl({compact:true}),"bottom-left");';
const follow = 'pitch:Math.max(0,Math.min(pose539.pitch,map.getPitch())),zoom:NAVIGATION_ZOOM';
const flat = 'if(autoFollowRef.current&&map.getPitch()!==0)map.setPitch(0);';
const button = `  {!incoming&&!ratingRide&&allow3d86&&mapReadyNonce>0&&<button type="button" data-apois-perspective-86="true"
    aria-label={view3d86?"Voltar ao mapa 2D":"Ativar perspectiva 3D"} aria-pressed={view3d86}
    onClick={()=>setView3d86(previous=>!previous)}
    className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-sm font-extrabold text-slate-900 shadow-md">{view3d86?"2D":"3D"}</button>}`;

// The map host owns the current intent, not the transient pitch of an animation.
// Every map has its own host; nothing is persisted across accounts or sessions.
const camera = `function driverPitch86(map:LibreMap) {
  return map.getContainer().getAttribute("data-apois-perspective-86")==="3d" ? 50 : 0;
}`;

// Vehicle anchors are centered and up to 88 px high. Reserve the actual
// attribution inset + marker radius, not a second estimate of the sheet height.
const preview = `    let frame86=0,disposed86=false;
    const el86=map.getContainer();
    const card86=el86.closest("[data-apois-driver-main-map-owner]")?.querySelector("[data-apois-driver-offer-card-v2]");
    const credits86=el86.querySelector(".maplibregl-ctrl-attrib");
    const fit86=()=>{
      frame86=0;
      if(disposed86||mapRef.current!==map||!offerMapKey||offerManualCamera.current?.key!==offerMapKey||
         offerManualCamera.current.manual||Date.now()>=offerDeadline||!el86.isConnected)return;
      const w=el86.clientWidth,h=el86.clientHeight;
      if(w<80||h<80)return;
      const origin=positionRef.current;
      const bounds=regionalBounds([isRegionalPoint(origin)&&roadFixIsCurrent(origin,roadFixRef.current,Date.now())?origin:null,
        offerPickup,offerDestination,...(offerStops??[]),...(visibleOffer?.pickup?.points??[]),...(visibleOffer?.trip?.points??[])]);
      if(!bounds)return;
      const rect=el86.getBoundingClientRect();
      const overlap86=(element:Element|null|undefined)=>{
        const box=element?.getBoundingClientRect();
        return box&&box.height>0&&box.right>rect.left&&box.left<rect.right&&box.bottom>rect.top?
          Math.max(0,Math.min(rect.height,rect.bottom-box.top)):0;
      };
      const bottom=52+Math.max(28,overlap86(credits86),overlap86(card86));
      const padding=boundedPadding(w,h,{top:54,right:52,bottom,left:52});
      const key=JSON.stringify([offerMapKey,mapReadyNonce,w,h,bounds,padding]);
      if(offerFit86.current===key)return;
      map.fitBounds(bounds,{padding,bearing:0,pitch:0,maxZoom:16,linear:true,duration:320});
      offerFit86.current=key;
    };
    const schedule86=()=>{if(!disposed86&&!frame86)frame86=requestAnimationFrame(fit86);};
    map.on("dragstart",drag);map.on("zoomstart",zoom);map.on("rotatestart",zoom);map.on("pitchstart",zoom);
    const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(schedule86):null;
    observer?.observe(el86);if(card86)observer?.observe(card86);if(credits86)observer?.observe(credits86);
    schedule86();
    return()=>{
      disposed86=true;if(frame86)cancelAnimationFrame(frame86);observer?.disconnect();
      map.off("dragstart",drag);map.off("zoomstart",zoom);map.off("rotatestart",zoom);map.off("pitchstart",zoom);
    };`;

function patchOffer(route) {
  const ref = 'const offerManualCamera=useRef<{key:string;manual:boolean}|null>(null);';
  route = once(route,ref,'const offerFit86=useRef<string|null>(null);\n  '+ref,'OFFER_REF');
  route = once(route,'if(!offerMapKey){offerManualCamera.current=null;return;}',
    'if(!offerMapKey){offerFit86.current=null;offerManualCamera.current=null;return;}','OFFER_RESET');
  const start = at(route,'    const fit=()=>{if(offerManualCamera.current?.manual||!offerMapKey)return;', 'OFFER_FIT');
  const end = at(route,'\n  },[offerMapKey,mapReadyNonce,visibleOffer]);','OFFER_DEPS');
  const old = route.slice(start,end);
  need(end>start && end-start<2600 && old.includes('...(visibleOffer?.trip?.points??[])') &&
    old.includes('map.fitBounds(bounds,') && old.includes('observer?.disconnect();map.off("dragstart",drag);'), 'OFFER_BODY');
  return route.slice(0,start)+preview+route.slice(end);
}

function patchRoute(route) {
  const followRef='const autoFollowRef = useRef(true);';
  route=once(route,followRef,followRef+`\n  const [view3d86,setView3d86]=useState(false);\n  const allow3d86=!(${limited});`,'FOLLOW_REF');
  route=once(route,'allowPerspective={!active&&!incoming&&!ratingRide}',
    'allowPerspective={view3d86&&allow3d86&&!incoming&&!ratingRide}','ALLOW');
  // Preserve the measured course and the existing zoom, phase and rate guards.
  // GPS, manual recenter and returning to idle must all use the chosen pitch.
  route=once(route,follow,'pitch:driverPitch86(map),zoom:NAVIGATION_ZOOM','FOLLOW');
  route=once(route,flat,'if(autoFollowRef.current&&!map.isMoving()&&map.getPitch()!==driverPitch86(map))map.easeTo({pitch:driverPitch86(map),duration:300});','FLAT');
  route=once(route,'zoom:bho423Zoom.read(userId,Date.now()),bearing:0,pitch:0,duration:350',
    'zoom:bho423Zoom.read(userId,Date.now()),bearing:0,pitch:driverPitch86(map964),duration:350','RETURN');
  route=once(route,'map.easeTo({center:lngLat(point),zoom,duration});',
    'map.easeTo({center:lngLat(point),zoom,pitch:driverPitch86(map),duration});','PAN');
  route=once(route,'if(camera538)map.easeTo(camera538);',
    'if(camera538)map.easeTo({...camera538,pitch:driverPitch86(map)});','IDLE');
  route=once(route,'if(isRegionalPoint(position))mapRef.current.panTo(lngLat(position));',
    'if(isRegionalPoint(position))mapRef.current.easeTo({center:lngLat(position),pitch:driverPitch86(mapRef.current)});','ACTIVE');
  route=patchOffer(route);
  const label=at(route,'aria-label="Centralizar mapa"','CENTER');
  const start=route.lastIndexOf('<button',label),end=route.indexOf('</button>',label);
  need(start>=0&&end>label&&end-start<2400&&!route.slice(start,label).includes('</button>'),'BUTTON');
  const center=route.slice(start,end+9);
  need(center.includes('onClick=') && center.indexOf('<button',1)===-1,'RECENTER');
  route=route.slice(0,start)+`<div ${rail}>\n${button}\n${center}\n</div>`+route.slice(end+9);
  return once(route,'function smoothPanZoom(map:LibreMap,',camera+'\nfunction smoothPanZoom(map:LibreMap,','PITCH_SCOPE');
}

function patchSurface(surface) {
  // The default bottom-right attribution would be covered by the new rail.
  // Keep MapLibre's native disclosure and the attribution provided by every source.
  surface=once(surface,'attributionControl:{compact:true},','attributionControl:false,','CREDITS_DEFAULT');
  surface=once(surface,'   ref.current=map;','   '+credits+'\n   ref.current=map;','CREDITS_POSITION');
  // Keep BHO806's automatic appearance and paint effects mounted, including
  // previous user preferences, but remove this strip from layout and tab order.
  surface=once(surface,'data-apois-map-controls="v2"','data-apois-map-controls="v2" hidden style={{display:"none"}}','STRIP');
  surface=once(surface,'<div ref={hostRef} ',`<div ref={hostRef} ${surfaceMark} `,'HOST');
  surface=once(surface,'const [perspective,setPerspective]=useState(false);',
    `const perspective=props.allowPerspective===true&&!props.selectionMode&&!props.isStatic&&!(${limited});`,'STATE');
  surface=once(surface,'if(!props.allowPerspective&&perspective)setPerspective(false);','','RESET');
  surface=once(surface,'map.easeTo({pitch:0,bearing:0,duration:300});',
    'map.easeTo({pitch:0,duration:300});','BEARING');
  const start=at(surface,'{props.allowPerspective&&<button','OLD_BUTTON');
  const end=surface.indexOf('</button>}',start);
  const old=surface.slice(start,end);
  need(end>start && end-start<1800 && old.includes('disabled={'+limited+'}') &&
    old.includes('onClick={()=>setPerspective(v=>!v)}'),'LIMIT');
  return surface.slice(0,start)+surface.slice(end+10);
}

export function patchCamera86(route,surface) {
  for (const marker of ['APOIS_BHO964_DRIVER','data-apois-driver-main-map-owner="true"','aria-label="Centralizar mapa"',
    'const offerManualCamera=','const offerDeadline=','const offerMapKey=','const offerPickup=','const offerDestination=']) at(route,marker,'ROUTE');
  for (const marker of ['data-apois-driver-clear-map="v1"','aria-label="Aparência do mapa"',
    'map.easeTo({pitch:50,duration:350});','apois-buildings-relief","visibility","visible"']) at(surface,marker,'SURFACE');
  if(!route.includes(rail)&&!surface.includes(surfaceMark)) {
    route=patchRoute(route);
    surface=patchSurface(surface);
  }
  for (const marker of [rail,button,camera,preview,'pitch:driverPitch86(map),zoom:NAVIGATION_ZOOM',
    'if(camera538)map.easeTo({...camera538,pitch:driverPitch86(map)});',
    'mapRef.current.easeTo({center:lngLat(position),pitch:driverPitch86(mapRef.current)});',
    'allowPerspective={view3d86&&allow3d86&&!incoming&&!ratingRide}']) at(route,marker,'OUTPUT_ROUTE');
  for (const marker of [surfaceMark,credits,'attributionControl:false,','data-apois-map-controls="v2" hidden style={{display:"none"}}',
    'const perspective=props.allowPerspective===true','map.easeTo({pitch:0,duration:300});']) at(surface,marker,'OUTPUT_SURFACE');
  need(!route.includes(flat)&&!route.includes(follow)&&!surface.includes('setPerspective('),'STALE');
  return {route,surface};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    need(process.argv.length===3,'ARGS');
    const root=realpathSync(process.argv[2]);
    need(basename(root)==='partner-motorista'&&basename(dirname(root))==='.work','SCOPE');
    const files=['routes/motorista.app.tsx','components/maps/RegionalMapSurface.tsx'].map(relative=>{
      const path=join(root,'src',relative),stat=lstatSync(path);
      need(stat.isFile()&&stat.nlink===1&&stat.size<4*1024*1024&&realpathSync(path)===path,'INPUT');
      return {path,text:readFileSync(path,'utf8')};
    });
    const out=patchCamera86(files[0].text,files[1].text);
    for(const [i,source] of [out.route,out.surface].entries()) if(source!==files[i].text)writeFileSync(files[i].path,source,'utf8');
    console.log('APOIS_DRIVER_CAMERA86_OK');
  } catch(error) {
    console.log(/^APOIS_CAMERA86_[A-Z0-9_]+$/.test(error?.message)?error.message:'APOIS_CAMERA86_REJECTED');
    process.exitCode=1;
  }
}
