import assert from 'node:assert/strict';
import {test} from 'node:test';
import {stripTypeScriptTypes} from 'node:module';
import {readFileSync} from 'node:fs';
import {patchCamera86} from './driver-camera86.mjs';

// Contracts of the disposable app, not the private app, device or GPS data.
const limited = 'typeof navigator!=="undefined"&&((navigator.hardwareConcurrency>0&&navigator.hardwareConcurrency<=2)||("deviceMemory" in navigator&&Number(navigator.deviceMemory)>0&&Number(navigator.deviceMemory)<=2))';
const recenter = '<button aria-label="Centralizar mapa" onClick={recenter}><Locate/></button>';
const route = `// APOIS_BHO964_DRIVER
function smoothPanZoom(map:LibreMap,point:LatLng,zoom:number,duration:number){if(isRegionalPoint(point))map.easeTo({center:lngLat(point),zoom,duration});}
const autoFollowRef = useRef(true);
if(autoFollowRef.current&&map.getPitch()!==0)map.setPitch(0);
map.easeTo({...pose539,pitch:Math.max(0,Math.min(pose539.pitch,map.getPitch())),zoom:NAVIGATION_ZOOM});
map964.easeTo({center:lngLat(pos964),zoom:bho423Zoom.read(userId,Date.now()),bearing:0,pitch:0,duration:350});
if(camera538)map.easeTo(camera538);
if(isRegionalPoint(position))mapRef.current.panTo(lngLat(position));
const offerDeadline=0, offerBusy=false;
const offerMapKey=null;
const offerPickup=null;
const offerDestination=null;
const offerManualCamera=useRef<{key:string;manual:boolean}|null>(null);
useEffect(()=>{if(!offerMapKey){offerManualCamera.current=null;return;}
    const fit=()=>{if(offerManualCamera.current?.manual||!offerMapKey)return;const bounds=regionalBounds([position,offerPickup,offerDestination,...(offerStops??[]),...(visibleOffer?.pickup?.points??[]),...(visibleOffer?.trip?.points??[])]);if(!bounds)return;
      map.fitBounds(bounds,{});};
    return()=>{observer?.disconnect();map.off("dragstart",drag);};
  },[offerMapKey,mapReadyNonce,visibleOffer]);
<main data-apois-driver-main-map-owner="true">
  <RegionalMapSurface allowPerspective={!active&&!incoming&&!ratingRide}/>
  {canCenter && ${recenter}}
</main>`;
const surface = `const map=new lib.Map({attributionControl:{compact:true},});
   ref.current=map;
const [perspective,setPerspective]=useState(false);
const enabled=perspective&&props.allowPerspective&&!props.selectionMode&&!props.isStatic&&!(${limited});
if(enabled){map.setLayoutProperty("apois-buildings-relief","visibility","visible");map.easeTo({pitch:50,duration:350});}
else if(appliedPerspective.current===map){map.easeTo({pitch:0,bearing:0,duration:300});}
if(!props.allowPerspective&&perspective)setPerspective(false);
<div data-apois-driver-clear-map="v1">
 <div ref={hostRef} aria-label="Mapa APOIS"/>
 <div data-apois-map-controls="v2">
   <select aria-label="Aparência do mapa" value={appearance806} onChange={e=>writeApoisAppearance806(e.currentTarget.value)} />
   {props.allowPerspective&&<button type="button" disabled={${limited}} aria-pressed={perspective} onClick={()=>setPerspective(v=>!v)}>3D</button>}
 </div>
 <div data-apois-map-state={state}/>
</div>`;
const result=patchCamera86(route,surface);

test('one control above the real recenter; retains the theme and map state without reserving a strip',()=>{
  const {route:r,surface:s}=result;
  assert.ok(r.includes('{canCenter && <div data-apois-view-buttons-86="true">'));
  assert.equal(r.split(recenter).length,2);
  assert.equal(r.split('data-apois-perspective-86="true"').length,2);
  assert.ok(r.indexOf('data-apois-perspective-86="true"')<r.indexOf(recenter));
  assert.match(r,/!incoming&&!ratingRide&&allow3d86/);
  assert.match(s,/data-apois-map-controls="v2" hidden style=\{\{display:"none"\}\}/);
  assert.match(s,/writeApoisAppearance806\(e.currentTarget.value\)/);
  assert.match(s,/data-apois-map-state=\{state\}/);
  assert.doesNotMatch(s,/setPerspective|<button|bearing:0/);
  assert.deepEqual(patchCamera86(r,s),result);
});

test('native source credits mounted once opposite the rail, before exposing the map',()=>{
  const body=result.surface.slice(0,result.surface.indexOf('const perspective='));
  const added=[];
  const lib={Map:class {
    constructor(config){assert.equal(config.attributionControl,false);}
    addControl(credit,corner){added.push([credit.compact,corner]);}
  },AttributionControl:class {constructor(opts){this.compact=opts.compact;}}};
  Function('lib','ref',body)(lib,{set current(value){assert.ok(value instanceof lib.Map);assert.equal(added.length,1);}});
  assert.deepEqual(added,[[true,'bottom-left']]);
  assert.throws(()=>patchCamera86(route,surface.replace('attributionControl:', 'customControl:')),/CREDITS_DEFAULT/);
  assert.throws(()=>patchCamera86(result.route,result.surface.replace('bottom-left','bottom-right')),/OUTPUT_SURFACE/);
});

test('preserves hardware guards, heading, zoom and 3D through follow, user recenter and idle',()=>{
  const {route:r,surface:s}=result;
  const allowed=Function('navigator','return '+r.match(/const allow3d86=(.+);/)[1]);
  const perspective=Function('props','navigator','return '+s.match(/const perspective=(.+);/)[1]);
  for(const [cpu,ram,expected] of [[8,8,true],[2,8,false],[4,2,false],[0,0,true]]){
    const nav={hardwareConcurrency:cpu,deviceMemory:ram};
    assert.equal(allowed(nav),expected);
    assert.equal(perspective({allowPerspective:true},nav),expected);
    assert.equal(perspective({allowPerspective:false},nav),false);
    assert.equal(perspective({allowPerspective:true,isStatic:true},nav),false);
  }
  const helper=r.match(/function driverPitch86[\s\S]*?\n}/)[0];
  const follow=r.match(/map.easeTo\(\{\.\.\.pose539[^\n]+/)[0];
  const pan=r.match(/function smoothPanZoom[^\n]+/)[0];
  const idle=r.match(/if\(camera538\)map.easeTo\([^\n]+/)[0];
  const active=r.match(/if\(isRegionalPoint\(position\)\)mapRef.current.easeTo\([^\n]+/)[0];
  const step=Function('map','pose539','NAVIGATION_ZOOM','isRegionalPoint','lngLat','position','camera538',
    stripTypeScriptTypes(`${helper}\n${pan}\n${follow}\nsmoothPanZoom(map,position,14,400);\n${idle}\nconst mapRef={current:map};${active}`));
  const updates=[],attributes=new Map();
  const key=s.match(/<div ref=\{hostRef\} ([\w-]+)=\{perspective\?/)[1];
  const map={getContainer:()=>({getAttribute:name=>attributes.get(name)}),easeTo:pose=>updates.push(pose)};
  for(const mode of ['2d','3d','3d','3d','2d']){
    attributes.set(key,mode);
    step(map,{pitch:20,bearing:173},17,()=>true,p=>p,[1,2],{bearing:39,duration:450});
    assert.equal(updates.length,4);
    for(const pose of updates)assert.equal(pose.pitch,mode==='3d'?50:0);
    assert.equal(updates[0].bearing,173);assert.equal(updates[0].zoom,17);
    assert.equal(updates[1].zoom,14);
    assert.equal(updates[2].bearing,39);assert.equal(updates[2].duration,450);
    assert.deepEqual(updates[3].center,[1,2]);
    updates.length=0;
  }
  assert.match(r,/map964\.easeTo\([^\n]+pitch:driverPitch86\(map964\)/);
  assert.doesNotMatch(r,/map\.setPitch\(0\)|Math.min\(pose539.pitch,map.getPitch\(\)\)/);
});

// Execute the actual emitted preview lifecycle with a synthetic, deterministic
// layout and time, no MapLibre, browser, GPS, server or dependency download.
function preview({fresh=true,height=400}={}){
  const body=result.route.slice(result.route.indexOf('    let frame86='),result.route.indexOf('\n  },[offerMapKey,'));
  const frames=new Map(),listeners=new Map(),calls=[],observed=new Set();
  let serial=0,resize,cardTop=height;
  const box=(y,h)=>({getBoundingClientRect:()=>({left:0,right:360,top:y(),bottom:y()+h,height:h})});
  const card=box(()=>cardTop,240),credits=box(()=>height-32,28);
  const host={...box(()=>0,height),clientWidth:360,clientHeight:height,isConnected:true,
    closest:()=>({querySelector:()=>card}),querySelector:()=>credits};
  const map={getContainer:()=>host,fitBounds:(points,opts)=>calls.push({points,...opts}),
    on:(event,f)=>listeners.set(event,f),off:(event,f)=>{assert.equal(f,listeners.get(event));listeners.delete(event);}};
  const manual={current:{key:'first',manual:false}};
  const args={map,mapRef:{current:map},mapReadyNonce:1,offerMapKey:'first',offerManualCamera:manual,
    offerFit86:{current:null},positionRef:{current:'driver'},roadFixRef:{current:1},roadFixIsCurrent:()=>fresh,
    isRegionalPoint:()=>true,regionalBounds:points=>points.filter(Boolean),offerPickup:'A',offerDestination:'B',
    offerStops:['stop'],visibleOffer:{pickup:{points:['approach']},trip:{points:['trip']}},
    offerDeadline:100,Date:{now:()=>50},drag:()=>{manual.current.manual=true;},zoom:()=>{},
    requestAnimationFrame:f=>{frames.set(++serial,f);return serial;},cancelAnimationFrame:id=>frames.delete(id),
    ResizeObserver:class { constructor(f){resize=f;}observe(node){observed.add(node);}disconnect(){observed.clear();} },
    boundedPadding:Function(stripTypeScriptTypes(readFileSync(new URL('../hml-map-migration/regional-map-model.ts',import.meta.url),'utf8')
      .match(/function boundedPadding[\s\S]*?\n}/)[0])+'\nreturn boundedPadding;')()};
  const callback=stripTypeScriptTypes(`function effect(){${body}}`);
  const dispose=Function(...Object.keys(args),callback+'\nreturn effect();')(...Object.values(args));
  return {args,calls,dispose,resize,listeners,observed,frames,host,setCard:y=>{cardTop=y;},
    tick:()=>{for(const [id,f] of frames){frames.delete(id);f();}}};
}

test('offer fits driver, A, stops, B and previews without clipping vehicle or B under attribution',()=>{
  const p=preview();
  p.resize();p.resize();assert.equal(p.frames.size,1);p.tick();
  assert.equal(p.calls.length,1);
  assert.deepEqual(p.calls[0].points,['driver','A','B','stop','approach','trip']);
  assert.deepEqual(p.calls[0].padding,{top:54,right:52,bottom:84,left:52});
  assert.equal(p.calls[0].pitch,0);assert.equal(p.calls[0].linear,true);
  p.resize();p.tick();assert.equal(p.calls.length,1);
  p.setCard(328);p.resize();p.tick();assert.equal(p.calls[1].padding.bottom,124);
  p.listeners.get('dragstart')();p.setCard(300);p.resize();p.tick();assert.equal(p.calls.length,2);
  p.resize();p.dispose();assert.equal(p.frames.size+p.observed.size+p.listeners.size,0);
});

test('small views respect bounded padding, stale GPS is excluded and expired/replaced offers cannot move the camera',()=>{
  const p=preview({fresh:false,height:140});p.tick();
  assert.ok(!p.calls[0].points.includes('driver'));
  assert.ok(p.calls[0].padding.top+p.calls[0].padding.bottom<=60);p.dispose();
  for(const invalidate of [x=>x.args.offerManualCamera.current.key='next',x=>x.args.mapRef.current=null,
    x=>x.args.Date.now=()=>101,x=>x.host.isConnected=false,x=>x.host.clientWidth=0]){
    const q=preview();invalidate(q);q.tick();assert.equal(q.calls.length,0);q.dispose();
  }
});

test('rejects drifted controls, missing guard, duplicate view, mixed versions and partial output',()=>{
  for (const [r,s] of [[route.replace('autoFollowRef.current','unknown'),surface],
    [route.replace('mapReadyNonce,visibleOffer','wrong'),surface],
    [route+recenter,surface],[route,surface.replace('disabled=','active=')],
    [route,surface.replace('Aparência do mapa','Changed')],[result.route,surface],
    [route,result.surface],[result.route.replace('pitch:driverPitch86(map),zoom:NAVIGATION_ZOOM',''),result.surface]]) {
    assert.throws(()=>patchCamera86(r,s),/APOIS_CAMERA86_/);
  }
});
