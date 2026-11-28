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
interface PassengerMapProps{
 origin:RegionalPoint|undefined;destination:RegionalPoint|undefined;encodedPolyline:string|undefined;
 driverLocation:(RegionalPoint&{heading?:number})|undefined;isStatic:boolean|undefined;
 isTrip?:boolean;approachMode?:boolean;nearbyDrivers?:RegionalPoint[]|undefined;
 journeyRoutePoints?:RegionalPoint[]|undefined;focusPickup?:boolean;selectionMode?:boolean;
 onSelectionCenterChange?:(point:RegionalPoint|null)=>void;
}
function PassengerMap({origin:givenOrigin,destination:givenDestination,encodedPolyline,driverLocation,isStatic=false,
 isTrip=false,approachMode=false,nearbyDrivers,journeyRoutePoints,focusPickup=false,selectionMode=false,onSelectionCenterChange}:PassengerMapProps){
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
  if(isRegionalPoint(destination))result.push({...destination,kind:"destination"});
  for(const [i,stop] of orderedStops.entries()){
   const p={lat:stop.latitude,lng:stop.longitude};if(isRegionalPoint(p))result.push({...p,kind:"stop",order:i+1});
  }
  if(isRegionalPoint(driverLocation))result.push({...driverLocation,kind:"driver",online:true});
  for(const p of nearbyDrivers??[])if(isRegionalPoint(p))result.push({...p,kind:"nearby"});
  return result;
 },[selectionMode,origin,destination,orderedStops,driverLocation,nearbyDrivers]);
 const [map,setMap]=useState<LibreMap|null>(null),lastFocus=useRef("");
 const followed=useRef<{p:RegionalPoint;at:number}|null>(null);
 useEffect(()=>{lastFocus.current="";followed.current=null;},[map]);
 useEffect(()=>{
  if(!map||selectionMode)return;
  const o=isRegionalPoint(origin),d=isRegionalPoint(destination),driver=isRegionalPoint(driverLocation);
  const key=JSON.stringify([focusPickup,isTrip,approachMode,o?lngLat(origin):null,d?lngLat(destination):null,points.length?lngLat(points[0]!):null,points.length?lngLat(points[points.length-1]!):null]);
  if(lastFocus.current===key)return;
  lastFocus.current=key;
  if(focusPickup&&o){
   const h=map.getContainer().clientHeight;
   map.easeTo({center:lngLat(origin),zoom:15.5,offset:[0,-Math.min(160,h*.2)],duration:400});
  }else if(isTrip&&driver){map.easeTo({center:lngLat(driverLocation),zoom:16,duration:400});}
  else if(o&&d){
   const bounds=regionalBounds([origin,destination,...points]);
   if(bounds){const el=map.getContainer();map.fitBounds(bounds,{padding:boundedPadding(el.clientWidth,el.clientHeight,{top:130,right:40,bottom:180,left:40}),maxZoom:16,duration:450});}
  }else if(o){map.easeTo({center:lngLat(origin),zoom:15,duration:400});}
 },[map,origin,destination,points,focusPickup,isTrip,approachMode,selectionMode,driverLocation]);
 useEffect(()=>{
  if(!map||!isTrip||isStatic||selectionMode||!isRegionalPoint(driverLocation))return;
  const now=Date.now(),old=followed.current;
  if(old&&(now-old.at<1800||Math.hypot(old.p.lat-driverLocation.lat,old.p.lng-driverLocation.lng)<0.00007))return;
  followed.current={p:driverLocation,at:now};map.easeTo({center:lngLat(driverLocation),duration:600});
 },[map,isTrip,isStatic,selectionMode,driverLocation?.lat,driverLocation?.lng]);
 return <div className="relative h-full min-h-[320px] w-full overflow-hidden bg-transparent">
  <RegionalMapSurface center={origin} zoom={isRegionalPoint(origin)?15:11} markers={markers} route={points}
   isStatic={isStatic} selectionMode={selectionMode} selectionOrigin={origin} onMapChange={setMap}
   {...(onSelectionCenterChange?{onSelectionCenterChange}:{})}/>
 </div>;
}
export default PassengerMap;
