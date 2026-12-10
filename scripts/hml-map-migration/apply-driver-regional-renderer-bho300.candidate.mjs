// Provider-only patch bound to exact generated QA290 Motorista source.
import {readFileSync,writeFileSync,existsSync,copyFileSync,realpathSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const [workArg,transportArg]=process.argv.slice(2);
assert.ok(workArg&&transportArg);
const root=realpathSync(workArg),transport=realpathSync(transportArg),here=dirname(fileURLToPath(import.meta.url));
assert.ok(root.replaceAll('\\','/').endsWith('/.work/partner-motorista'));
const route='src/routes/motorista.app.tsx',pkgPath='package.json';
const hash=p=>createHash('sha256').update(readFileSync(resolve(root,p))).digest('hex');
assert.equal(hash(route),'f937342f696db44edb929d276366317198c0885506aa366ca8bb431b35fda3ba','QA290 driver screen drift');
assert.equal(hash(pkgPath),'3af6f6455f278aa7bb178b9fd996654c4d8a53de855e66f7835e914b4901608d','QA290 package drift');
const added=['src/components/maps/RegionalMapSurface.tsx','src/components/maps/regional-map-model.ts','src/lib/hml-mobile-transport.ts','src/lib/hml-regional-assets.ts','src/lib/hml-regional-tile-source.ts'];
for(const p of added)assert.ok(!existsSync(resolve(root,p)),p);
for(const p of added.slice(2))assert.ok(existsSync(resolve(transport,p)),p);
let s=readFileSync(resolve(root,route),'utf8');
function replace(old,after){assert.equal(s.split(old).length,2,'driver anchor drift: '+old.slice(0,100));s=s.replace(old,after);}
function section(start,end,replacement){const i=s.indexOf(start),j=s.indexOf(end,i+start.length);assert.ok(i>=0&&j>i&&s.indexOf(start,i+1)===-1,'driver section drift: '+start);s=s.slice(0,i)+replacement+s.slice(j);}
replace('import { Marker, Polyline, OverlayView } from "@react-google-maps/api";','import type { Map as LibreMap } from "maplibre-gl";');
replace('import { MovviMap } from "@/components/MovviMap";','import { RegionalMapSurface, clearRegionalRoute, type RegionalMarker } from "@/components/maps/RegionalMapSurface";\nimport { isRegionalPoint, lngLat, regionalBounds, boundedPadding, REGIONAL_DEFAULT_CENTER } from "@/components/maps/regional-map-model";');
replace('import {\n  InterpolatedDriverMarker,\n  PlacePinMarker,\n} from "@/components/mapMarkers";\nimport { smoothPanZoom } from "@/lib/mapCamera";','');
replace('  BRAZIL_CENTER,\n  isBrazilCoordinate,\n  purgeForeignMapCache,\n  safePoint,\n  safeSymbol,','  isBrazilCoordinate,\n  purgeForeignMapCache,');
replace('const driverCameraHistory = new WeakMap<google.maps.Map, {origin: LatLng; heading: number | null; at: number}>();\nconst driverRasterWarningHistory = new WeakSet<google.maps.Map>();','const driverCameraHistory = new WeakMap<LibreMap, {origin: LatLng; heading: number | null; at: number}>();\nfunction smoothPanZoom(map:LibreMap,point:LatLng,zoom:number,duration:number){if(isRegionalPoint(point))map.easeTo({center:lngLat(point),zoom,duration});}');
replace('  map: google.maps.Map,\n  position: LatLng & {heading?: number | null},','  map: LibreMap,\n  position: LatLng & {heading?: number | null},');
// QA235 disabled updates between explicit recenters for external navigation.
// Restore the existing bounded follow loop; drag/follow ownership stays in the route.
replace('  // QA235: no continuous internal navigation camera while external map guides.\n  if(!immediate)return;','  // APOIS HML: continuous camera updates follow the existing GPS/gesture guards.\n  ');
section('  const actualRenderer=map.getRenderingType?.();','\n}\ntype RequestRemovalReason',[
'  // HML: follow the vehicle in the integrated navigation perspective.',
'  if(!isRegionalPoint(position))return;',
'  try {',
'    const target=isRegionalPoint(center)?center:position;',
'    const direction=typeof heading==="number"&&Number.isFinite(heading)&&heading>=0?heading:map.getBearing();',
'    map.easeTo({center:lngLat(target),zoom:NAVIGATION_ZOOM,bearing:direction,pitch:nearDestination?20:50,duration:350,essential:true});',
'    driverCameraHistory.set(map,{origin:{lat:position.lat,lng:position.lng},heading,at:now});',
'  } catch { map.panTo(lngLat(position)); }'].join('\n'));
replace('  const mapRef = useRef<google.maps.Map | null>(null);','  const mapRef = useRef<LibreMap | null>(null);');
replace('  const driverRouteOverlayRefs = useRef<Set<google.maps.Polyline>>(new Set());\n  function clearDriverRouteVisuals() {\n    driverRouteOverlayRefs.current.forEach((line) => line.setMap(null));\n    driverRouteOverlayRefs.current.clear();','  function clearDriverRouteVisuals() {\n    clearRegionalRoute(mapRef.current);');
replace('if (!initialMapCenter && position && isBrazilCoordinate(position.lat, position.lng))','if (!initialMapCenter && isRegionalPoint(position))');
replace('() => initialMapCenter ?? BRAZIL_CENTER,','() => initialMapCenter ?? REGIONAL_DEFAULT_CENTER,');
replace('    const listener = google.maps.event.addListener(map, "dragstart", onDragStart);\n    return () => { google.maps.event.removeListener(listener); };\n  }, [initialMapCenter]);','    const onZoomStart=(event:{originalEvent?:unknown})=>{if(event.originalEvent)onDragStart();};\n    map.on("dragstart",onDragStart);\n    map.on("zoomstart",onZoomStart);\n    map.on("rotatestart",onZoomStart);\n    return () => { map.off("dragstart",onDragStart); map.off("zoomstart",onZoomStart); map.off("rotatestart",onZoomStart); };\n  }, [initialMapCenter,mapReadyNonce]);');
// BHO376: gesture ownership applies during every ride phase. Never let an
// asynchronous first route fit take the camera back from a manual gesture.
{
 const from=s.indexOf('    const onDragStart = () => {');
 const end=s.indexOf('    const onZoomStart=',from);
 assert.ok(from>=0&&end>from&&end-from<600,'BHO376 gesture callback boundary');
 const block=s.slice(from,end);
 assert.match(block,/autoFollowRef\.current\s*=\s*false/);
 assert.doesNotMatch(block,/\b(fetch|callComplete|setActive|submitPin)\b/);
 s=s.slice(0,from)+'    const onDragStart = () => { autoFollowRef.current = false; };\n'+s.slice(end);
}
replace('haversineKm({ lat: center.lat(), lng: center.lng() }, position)','haversineKm({ lat: center.lat, lng: center.lng }, position)');
replace('    mapRef.current.panTo(position);','    if(isRegionalPoint(position))mapRef.current.panTo(lngLat(position));');
replace('    const navMap = map as google.maps.Map & { setHeading?: (heading: number) => void; setTilt?: (tilt: number) => void };\n','');
replace('      navMap.setHeading?.(0);\n      navMap.setTilt?.(0);','      if(autoFollowRef.current&&map.getPitch()!==0)map.setPitch(0);');
// A response arriving after a manual gesture may update the route, but not the camera.
{
 const from=s.indexOf('    const focusRoute = (points: LatLng[]) => {');
 const end=s.indexOf('      if (isNavigationRideStatus(active.status)) {',from);
 assert.ok(from>=0&&end>from&&end-from<400,'BHO376 route focus boundary');
 const block=s.slice(from,end);
 assert.ok(block.includes('lastFitKeyRef.current = fitKey;'),'BHO376 route scope');
 s=s.slice(0,end)+'      if(!autoFollowRef.current)return;\n'+s.slice(end);
}
replace('      const b = new google.maps.LatLngBounds();\n      b.extend(pos);\n      b.extend(dest);\n      points.forEach((p) => b.extend(p));\n      map.fitBounds(b, { top: 110, bottom: Math.round(window.innerHeight * 0.62), left: 56, right: 56 });','      const b=regionalBounds([pos,dest,...points]);\n      if(b){const el=map.getContainer();map.fitBounds(b,{padding:boundedPadding(el.clientWidth,el.clientHeight,{top:110,bottom:Math.round(window.innerHeight*0.62),left:56,right:56}),maxZoom:16,duration:450});}');
replace('            const b=new google.maps.LatLngBounds();\n            b.extend(position);\n            b.extend({lat:active.destination_lat,lng:active.destination_lng});\n            polyline.forEach((p)=>b.extend(p));','            const b=regionalBounds([position,{lat:active.destination_lat,lng:active.destination_lng},...polyline]);\n            if(!b)return;');
replace('            m.fitBounds(b,{top:155,right:32,bottom:220,left:32});','            const el=m.getContainer();m.fitBounds(b,{padding:boundedPadding(el.clientWidth,el.clientHeight,{top:155,right:32,bottom:220,left:32}),maxZoom:16,duration:450});');
replace('  const phase = active?.status;\n  const hasRideUI = !!active || !!incoming || !!ratingRide;',[
'  const phase = active?.status;',
'  const hasRideUI = !!active || !!incoming || !!ratingRide;',
'  const regionalDriverMarkers=useMemo(()=>{',
'    const points:RegionalMarker[]=[];',
'    if(isRegionalPoint(position))points.push({lat:position.lat,lng:position.lng,kind:"driver",online,...(typeof position.heading==="number"&&Number.isFinite(position.heading)?{heading:position.heading}:{})});',
'    if(showDemandZones)for(const zone of demandZones){if(isRegionalPoint(zone))points.push({lat:zone.lat,lng:zone.lng,kind:"demand",level:zone.level});}',
'    if(active){',
'      const pickup={lat:active.origin_lat,lng:active.origin_lng},dropoff={lat:active.destination_lat,lng:active.destination_lng};',
'      if(isRegionalPoint(pickup))points.push({...pickup,kind:"pickup"});',
'      if(isRegionalPoint(dropoff))points.push({...dropoff,kind:"destination"});',
'    }',
'    return points;',
'  },[position,online,showDemandZones,demandZones,active]);'].join('\n'));
section('        <MovviMap navigationMode={inNavigationMode}','        </DriverMapErrorBoundary>',[
'        <RegionalMapSurface recoverOnReconnect awaitLocation center={position??(initialMapCenter?stableMapCenter:null)} zoom={stableMapZoom}',
'          markers={regionalDriverMarkers} route={active?polyline:EMPTY_ROUTE} allowPerspective={!active&&!incoming&&!ratingRide}',
'          onMapChange={(m)=>{',
'            if(mapRef.current===m)return;',
'            mapRef.current=m;',
'            if(!m)return;',
'            setMapReadyNonce(n=>n+1);',
'            if(isRegionalPoint(position)){',
'              if(!active&&!incoming){smoothPanZoom(m,position,16,350);idleCameraMapRef.current=m;}',
'              if(inNavigationMode){',
'                autoFollowRef.current=true;',
'                navigationModeKeyRef.current=String(active?.id??"ride")+"-"+String(active?.status??"status");',
'                lastNavigationPositionRef.current={lat:position.lat,lng:position.lng};',
'                applyNavigationCamera(m,position,polyline,activeNavigationDestination,true);',
'              }',
'            }',
'          }}/>',
''].join('\n'));
// Idle camera must use the latest GPS, not the frozen initial position.
// Map readiness and GPS may arrive in either order. Keep active ride camera ownership.
replace('  const autoFollowRef = useRef(true);','  const autoFollowRef = useRef(true);\n  const idleCameraMapRef = useRef<LibreMap|null>(null);');
replace('  }, [initialMapCenter,mapReadyNonce]);','  }, [initialMapCenter,mapReadyNonce]);\n\n'+[
'  // APOIS_DRIVER_IDLE_GPS_CAMERA_V2 — first current GPS and subsequent idle movement.',
'  useEffect(()=>{',
'    const map=mapRef.current;',
'    if(active||incoming){idleCameraMapRef.current=null;return;}',
'    if(!map||!isRegionalPoint(position))return;',
'    if(!autoFollowRef.current)return;',
'    if(idleCameraMapRef.current!==map){',
'      smoothPanZoom(map,position,16,450);',
'      idleCameraMapRef.current=map;',
'      return;',
'    }',
'    const center=map.getCenter();',
'    if(haversineKm({lat:center.lat,lng:center.lng},position)>0.025){',
'      map.easeTo({center:lngLat(position),duration:450});',
'    }',
'  },[position,mapReadyNonce,active,incoming]);',
''].join('\n'));
// Map-first polish: scope the style change to the exact existing home header.
// Do not rewrite state, event callbacks or shared courier styles.
const headerStart=s.indexOf('<div data-apois-premium-driver-header'),headerEnd=s.indexOf('<DriverSideMenu',headerStart);
assert.ok(headerStart>=0&&headerEnd>headerStart,'driver home header anchors');
let header=s.slice(headerStart,headerEnd);
const compact=(a,b)=>{assert.equal(header.split(a).length,2,'driver compact header '+a);header=header.replace(a,b);};
compact('rounded-b-[24px]','rounded-[18px]');
compact('min-h-[52px]','min-h-[44px]');
compact('h-12 w-12 shrink-0 rounded-full object-contain','h-9 w-9 shrink-0 rounded-full object-contain');
compact('text-[19px] font-black leading-6','text-[15px] font-extrabold leading-5');
compact('min-h-[50px]','min-h-[44px]');
s=s.slice(0,headerStart)+header+s.slice(headerEnd);
assert.doesNotMatch(s,/google\.maps|<MovviMap\s|<Polyline\s|<OverlayView\s|driverRouteOverlayRefs|@react-google-maps\/api/);
for(const marker of ['APOIS_PARTNER_QA290_COMPACT_INCOMING_OFFER_V1','APOIS_DRIVER_PREMIUM_HOME_V1','ApoisSlideAction','ApoisPickupPin','ApoisExternalNavigation','callComplete','clearDriverRouteVisuals','data-apois-driver-main-map-owner'])assert.ok(s.includes(marker),marker);
const pkg=JSON.parse(readFileSync(resolve(root,pkgPath),'utf8'));assert.ok(!pkg.dependencies['maplibre-gl']&&!pkg.dependencies.pmtiles);
pkg.dependencies['maplibre-gl']='5.13.0';pkg.dependencies.pmtiles='4.5.0';
mkdirSync(resolve(root,'src/components/maps'),{recursive:true});
for(const p of added.slice(0,2))copyFileSync(resolve(here,p.split('/').at(-1)),resolve(root,p));
for(const p of added.slice(2))copyFileSync(resolve(transport,p),resolve(root,p));
writeFileSync(resolve(root,route),s);
writeFileSync(resolve(root,pkgPath),JSON.stringify(pkg,null,2)+'\n');
console.log('DRIVER_OFFICIAL_MAP_PROVIDER_PATCH_APPLIED_SOURCE_QA_ONLY');
