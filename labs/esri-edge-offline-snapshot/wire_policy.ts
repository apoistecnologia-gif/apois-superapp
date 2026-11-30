import {point,type RouteRequest} from "./core.ts";
import type {WirePolicy} from "./authority.ts";
// Only the reviewed exact SDK capture may populate mode-dependent fields.
// No fixture or automatic learning from incoming client traffic.
const FIXED:Record<string,string>={barriers:"",directionsLanguage:"pt-BR",directionsLengthUnits:"esriNAUKilometers",directionsOutputType:"esriDOTFeatureSets",directionsStyleName:"NA Desktop",directionsTimeAttributeName:"TravelTime",f:"json",findBestSequence:"false",ignoreInvalidLocations:"true",impedanceAttributeName:"TravelTime",outSR:'{"wkid":4326}',outputGeometryPrecision:"0",outputGeometryPrecisionUnits:"esriMeters",outputLines:"esriNAOutputLineTrueShapeWithMeasure",polygonBarriers:"",polylineBarriers:"",preserveFirstStop:"true",preserveLastStop:"true",preserveObjectID:"false",returnBarriers:"false",returnDirections:"true",returnPolygonBarriers:"false",returnPolylineBarriers:"false",returnRoutes:"true",returnStops:"true",returnZ:"false",startTime:"none",startTimeIsUTC:"true",timeWindowsAreUTC:"true",useTimeWindows:"false"};
const MODE=["accumulateAttributeNames","attributeParameterValues","restrictUTurns","restrictionAttributeNames","useHierarchy"];
const keys=(o:unknown,k:string[])=>!!o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).sort().join(",")===k.slice().sort().join(",");
function stops(raw:string,q:RouteRequest){
 try{
  // Exactly 30 object members, including both spatial references.
  // Reject duplicate members even if JSON.parse would silently overwrite.
  if(raw.length>4096||[...raw.matchAll(/"((?:[^"\\]|\\.)*)"\s*:/g)].length!==30)return false;
  const s=JSON.parse(raw);
  if(!keys(s,["doNotLocateOnRestrictedElements","features","hasZ","type"])||s.doNotLocateOnRestrictedElements!==true||s.hasZ!==false||s.type!=="features"||!Array.isArray(s.features)||s.features.length!==2)return false;
  return s.features.every((f:any,i:number)=>{
   if(!keys(f,["attributes","geometry"]))return false;
   const a=f.attributes,g=f.geometry,p=i?q.destination:q.origin;
   const expected={CurbApproach:0,LocationType:0,Name:"",ObjectID:-1,RouteName:"",Sequence:i+1,Status:0};
   return keys(a,Object.keys(expected))&&Object.entries(expected).every(([k,v])=>a[k]===v)&&keys(g,["x","y","spatialReference"])&&keys(g.spatialReference,["wkid"])&&g.spatialReference.wkid===4326&&point([g.x,g.y])&&g.x===p[0]&&g.y===p[1];
  });
 }catch{return false}
}
export function reviewedWire(raw:string):WirePolicy{
 if(!raw||raw.length>32768)throw Error("wire_profile_missing");
 const profile=JSON.parse(raw);
 if(!keys(profile,MODE)||[...raw.matchAll(/"((?:[^"\\]|\\.)*)"\s*:/g)].length!==MODE.length)throw Error("wire_profile_shape");
 if(MODE.some(k=>typeof profile[k]!=="string"||profile[k].length>16384)||!["true","false"].includes(profile.useHierarchy)||!/^esriNFSB[A-Za-z]+$/.test(profile.restrictUTurns))throw Error("wire_profile_value");
 const attrs=JSON.parse(profile.attributeParameterValues);if(!Array.isArray(attrs)||attrs.length>128)throw Error("wire_profile_attributes");
 const exact=Object.freeze({...FIXED,...profile}) as Readonly<Record<string,string>>;
 return {matches(form,q){return form.size===Object.keys(exact).length+1&&new Set(form.keys()).size===form.size&&Object.entries(exact).every(([k,v])=>form.get(k)===v)&&stops(form.get("stops")??"",q)}};
}
