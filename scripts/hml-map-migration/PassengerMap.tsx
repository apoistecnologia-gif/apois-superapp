// Preserve the official component contract; replace only its map provider.
import {useMemo,useEffect,useRef,useState} from "react";
import type {Map as LibreMap} from "maplibre-gl";
import {useLocation} from "@/hooks/use-location";
import {useRoute} from "@/hooks/use-route";
import {useRideStops} from "@/hooks/rides/use-ride-stops";
import {useDestination} from "@/hooks/use-destination";
import {PolylineDecoder} from "@/services/routes/polyline-decoder";
import {RegionalMapSurface,type RegionalPoint,type RegionalMarker} from "@/components/maps/RegionalMapSurface";
import {isRegionalPoint,lngLat,regionalBounds,boundedPadding} from "@/components/maps/regional-map-model";
function visibleHomeOffset(height:number,panelTop:number):number{if(!Number.isFinite(height)||height<=0||!Number.isFinite(panelTop)||panelTop<=0||panelTop>=height)return 0;const top=Math.min(100,panelTop*.25);return Math.round((top+panelTop)/2-height/2);}
function homeRecenter(map:LibreMap,origin:RegionalPoint,zoom:number){
 const el=map.getContainer(),home=el.closest('[data-apois-reference-home-v2]');
 const panel=home?.querySelector('.apois-kit-home-panel');
 const rect=el.getBoundingClientRect(),p=panel?.getBoundingClientRect();
 if(!p){map.easeTo({center:lngLat(origin),zoom,duration:400});return;}
 const y=visibleHomeOffset(rect.height,p.top-rect.top);
 map.easeTo({center:lngLat(origin),zoom,offset:[0,y],padding:{top:0,right:0,bottom:0,left:0},duration:400});
}
interface PassengerMapProps{
 origin:RegionalPoint|undefined;destination:RegionalPoint|undefined;encodedPolyline:string|undefined;
 driverLocation:(RegionalPoint&{heading?:number})|undefined;isStatic:boolean|undefined;
 isTrip?:boolean;approachMode?:boolean;nearbyDrivers?:RegionalPoint[]|undefined;
 journeyRoutePoints?:RegionalPoint[]|undefined;focusPickup?:boolean;selectionMode?:boolean;
 recenterNonce?:number;
 onSelectionCenterChange?:(point:RegionalPoint|null)=>void;
}
function PassengerMap({origin:givenOrigin,destination:givenDestination,encodedPolyline,driverLocation,isStatic=false,
 isTrip=false,approachMode=false,nearbyDrivers,journeyRoutePoints,focusPickup=false,selectionMode=false,recenterNonce=0,onSelectionCenterChange}:PassengerMapProps){
 const {location}=useLocation(),{route}=useRoute(),{orderedStops}=useRideStops(),{destination:globalDestination}=useDestination();
 const origin=useMemo(()=>givenOrigin??(location?{lat:location.latitude,lng:location.longitude}:null),[givenOrigin?.lat,givenOrigin?.lng,location?.latitude,location?.longitude]);
 const destination=useMemo(()=>givenDestination??(globalDestination?{lat:globalDestination.latitude,lng:globalDestination.longitude}:null),[givenDestination?.lat,givenDestination?.lng,globalDestination?.latitude,globalDestination?.longitude]);
 const points=useMemo(()=>{
  if(selectionMode)return [];
  if(journeyRoutePoints&&journeyRoutePoints.length>1)return journeyRoutePoints;
  if(approachMode)return [];
  if(encodedPolyline){try{return PolylineDecoder.decode(encodedPolyline);}catch{return [];}}
  return route?.decodedPoints??[];
 },[selectionMode,journeyRoutePoints,approachMode,encodedPolyline,route?.decodedPoints]);
 const markers=useMemo(()=>{
  const result:RegionalMarker[]=[];
  if(selectionMode)return result;
  if(isRegionalPoint(origin))result.push({...origin,kind:"pickup"});
  if(!approachMode&&isRegionalPoint(destination))result.push({...destination,kind:"destination"});
  for(const [i,stop] of orderedStops.entries()){
   const p={lat:stop.latitude,lng:stop.longitude};if(isRegionalPoint(p))result.push({...p,kind:"stop",order:i+1});
  }
  if(isRegionalPoint(driverLocation))result.push({...driverLocation,kind:"driver",online:true});
  for(const p of nearbyDrivers??[])if(isRegionalPoint(p))result.push({...p,kind:"nearby"});
  return result;
 },[selectionMode,approachMode,origin,destination,orderedStops,driverLocation,nearbyDrivers]);
 // APOIS_PASSENGER_ROUTE_CAMERA_V2: fit the itinerary once, preserve manual browsing.
 const [map,setMap]=useState<LibreMap|null>(null);
 const lastFocus=useRef(""),manual=useRef(false),followed=useRef<{p:RegionalPoint;at:number}|null>(null);
 const fittedRoute=useRef<readonly RegionalPoint[]|null>(null);
 const fittedEndpoints=useRef(false);
 const seenRecenter=useRef(recenterNonce);
 const intent=JSON.stringify([selectionMode,focusPickup,isTrip,approachMode,
  isRegionalPoint(destination)?lngLat(destination):null,
  orderedStops.map(s=>[s.latitude,s.longitude])]);
 useEffect(()=>{
  lastFocus.current="";manual.current=false;followed.current=null;fittedRoute.current=null;fittedEndpoints.current=false;
  if(!map)return;
  const onGesture=(e:{originalEvent?:unknown})=>{if(e.originalEvent){manual.current=true;}};
  map.on("movestart",onGesture);
  return()=>{map.off("movestart",onGesture);};
 },[map]);
 useEffect(()=>{
  if(!map||selectionMode)return;
  const changed=lastFocus.current!==intent;
  if(changed){lastFocus.current=intent;manual.current=false;fittedRoute.current=null;fittedEndpoints.current=false;followed.current=null;}
  const o=isRegionalPoint(origin),d=isRegionalPoint(destination),driver=isRegionalPoint(driverLocation);
  if(seenRecenter.current!==recenterNonce&&o){
   seenRecenter.current=recenterNonce;manual.current=true;
   homeRecenter(map,origin,15.5);
   return;
  }
  if(manual.current)return;
  if(focusPickup&&o){
   if(!changed)return;
   const h=map.getContainer().clientHeight;
   map.easeTo({center:lngLat(origin),zoom:15.5,offset:[0,-Math.min(160,h*.2)],duration:400});
  }else if(isTrip&&driver){if(changed)map.easeTo({center:lngLat(driverLocation),zoom:16,duration:400});}
  else if(approachMode&&o){
   // Never frame the final destination while the driver is approaching pickup.
   if(driver){
    const previous=followed.current;
    if(changed||!previous||Math.hypot((driverLocation.lat-previous.p.lat)*111320,(driverLocation.lng-previous.p.lng)*111320*Math.cos(origin.lat*Math.PI/180))>=85){
     const bounds=regionalBounds([origin,driverLocation]),el=map.getContainer();
     if(bounds)map.fitBounds(bounds,{padding:boundedPadding(el.clientWidth,el.clientHeight,{top:90,right:30,bottom:40,left:30}),maxZoom:16,duration:450});
     followed.current={p:driverLocation,at:Date.now()};
    }
   }else if(changed)homeRecenter(map,origin,15.5);
  }
  else if(o&&d){
   // Fit actual endpoints immediately, without manufacturing a line. Fit the first valid road geometry once it arrives.
   const validRoad=points.length>=2&&points.length<=20000&&points.every(isRegionalPoint);
   if(fittedRoute.current!==null||(!validRoad&&fittedEndpoints.current))return;
   const bounds=regionalBounds([origin,destination,...(validRoad?points:[]),...orderedStops.map(s=>({lat:s.latitude,lng:s.longitude}))]);
   if(bounds){
    const el=map.getContainer();
    const h=el.clientHeight;
    // The compact home overlays the bottom half of the full-screen map.
    // Reserve a usable upper viewport, with bounded padding on small screens.
    const home=el.closest('[data-apois-reference-home-v2]');
    const panel=home?.querySelector('.apois-kit-home-panel');
    const rect=el.getBoundingClientRect(),panelRect=panel?.getBoundingClientRect();
    const badge=home?.querySelector('[data-apois-qa217-route-distance]')?.getBoundingClientRect();
    const bottom=panelRect?Math.max(24,Math.round(rect.bottom-panelRect.top+18)):isStatic?40:Math.round(h*.55);
    const top=badge?Math.max(50,Math.round(badge.bottom-rect.top+18)):Math.min(130,Math.round(h*.19));
    map.fitBounds(bounds,{padding:boundedPadding(el.clientWidth,h,{top,right:32,bottom,left:32}),maxZoom:16,duration:450});
    fittedEndpoints.current=true;
    if(validRoad)fittedRoute.current=points;
   }
  }else if(o&&(!followed.current||(!isStatic&&Date.now()-followed.current.at>=1800&&Math.hypot((origin.lat-followed.current.p.lat)*111320,(origin.lng-followed.current.p.lng)*111320*Math.cos(origin.lat*Math.PI/180))>=85))){
   homeRecenter(map,origin,15);
   followed.current={p:origin,at:Date.now()};
  }
 },[map,intent,origin,destination,points,orderedStops,focusPickup,isTrip,isStatic,approachMode,selectionMode,driverLocation,recenterNonce]);
 useEffect(()=>{
  if(!map||!isTrip||isStatic||selectionMode||manual.current||!isRegionalPoint(driverLocation))return;
  const now=Date.now(),old=followed.current;
  if(old&&(now-old.at<1800||Math.hypot(old.p.lat-driverLocation.lat,old.p.lng-driverLocation.lng)<0.00007))return;
  followed.current={p:driverLocation,at:now};map.easeTo({center:lngLat(driverLocation),duration:600});
 },[map,isTrip,isStatic,selectionMode,driverLocation?.lat,driverLocation?.lng]);
 return <div className="relative h-full min-h-[320px] w-full overflow-hidden bg-transparent">
  <RegionalMapSurface emphasizeEndpoints={true} recoverOnReconnect={!isStatic&&!selectionMode} center={origin} zoom={isRegionalPoint(origin)?15:11} markers={markers} route={points}
   isStatic={isStatic} allowPerspective={!selectionMode&&!isStatic&&!isTrip&&!approachMode} selectionMode={selectionMode} selectionOrigin={origin} onMapChange={setMap}
   {...(onSelectionCenterChange?{onSelectionCenterChange}:{})}/>
 </div>;
}
export default PassengerMap;
