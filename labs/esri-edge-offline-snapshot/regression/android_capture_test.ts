// Exact synthetic-only Android SDK 200.8.3 solve capture, GitHub Actions
// run 46511657480 / job 142176297129 / commit 2f548e10bc3d554fa23bd02efee4aca68a5d09b3.
// Not a commercial provider profile or deployment configuration.
import {reviewedWire} from "../wire_policy.ts";
import {makeHandler,SDK_ROOT,type RouteRequest,type Authority,type Proof} from "../core.ts";
const pairs: [string,string][]=[
  [
    "accumulateAttributeNames",
    "Kilometers,TravelTime"
  ],
  [
    "attributeParameterValues",
    "[]"
  ],
  [
    "barriers",
    ""
  ],
  [
    "directionsLanguage",
    "pt-BR"
  ],
  [
    "directionsLengthUnits",
    "esriNAUKilometers"
  ],
  [
    "directionsOutputType",
    "esriDOTFeatureSets"
  ],
  [
    "directionsStyleName",
    "NA Desktop"
  ],
  [
    "directionsTimeAttributeName",
    "TravelTime"
  ],
  [
    "f",
    "json"
  ],
  [
    "findBestSequence",
    "false"
  ],
  [
    "ignoreInvalidLocations",
    "true"
  ],
  [
    "impedanceAttributeName",
    "TravelTime"
  ],
  [
    "outSR",
    "{\"wkid\":4326}"
  ],
  [
    "outputGeometryPrecision",
    "0"
  ],
  [
    "outputGeometryPrecisionUnits",
    "esriMeters"
  ],
  [
    "outputLines",
    "esriNAOutputLineTrueShapeWithMeasure"
  ],
  [
    "polygonBarriers",
    ""
  ],
  [
    "polylineBarriers",
    ""
  ],
  [
    "preserveFirstStop",
    "true"
  ],
  [
    "preserveLastStop",
    "true"
  ],
  [
    "preserveObjectID",
    "false"
  ],
  [
    "restrictUTurns",
    "esriNFSBAtDeadEndsAndIntersections"
  ],
  [
    "restrictionAttributeNames",
    "none"
  ],
  [
    "returnBarriers",
    "false"
  ],
  [
    "returnDirections",
    "true"
  ],
  [
    "returnPolygonBarriers",
    "false"
  ],
  [
    "returnPolylineBarriers",
    "false"
  ],
  [
    "returnRoutes",
    "true"
  ],
  [
    "returnStops",
    "true"
  ],
  [
    "returnZ",
    "false"
  ],
  [
    "startTime",
    "none"
  ],
  [
    "startTimeIsUTC",
    "true"
  ],
  [
    "stops",
    "{\"doNotLocateOnRestrictedElements\":true,\"features\":[{\"attributes\":{\"CurbApproach\":0,\"LocationType\":0,\"Name\":\"\",\"ObjectID\":-1,\"RouteName\":\"\",\"Sequence\":1,\"Status\":0},\"geometry\":{\"spatialReference\":{\"wkid\":4326},\"x\":-40.5,\"y\":-9.4}},{\"attributes\":{\"CurbApproach\":0,\"LocationType\":0,\"Name\":\"\",\"ObjectID\":-1,\"RouteName\":\"\",\"Sequence\":2,\"Status\":0},\"geometry\":{\"spatialReference\":{\"wkid\":4326},\"x\":-40.499,\"y\":-9.4}}],\"hasZ\":false,\"type\":\"features\"}"
  ],
  [
    "timeWindowsAreUTC",
    "true"
  ],
  [
    "useHierarchy",
    "false"
  ],
  [
    "useTimeWindows",
    "false"
  ]
];
const captured=()=>new URLSearchParams(pairs);
const profile=Object.fromEntries(pairs.filter(([k])=>["accumulateAttributeNames","attributeParameterValues","restrictUTurns","restrictionAttributeNames","useHierarchy"].includes(k)));
const q:RouteRequest={ride:"11111111-1111-1111-1111-111111111111",request_id:"22222222-2222-2222-2222-222222222222",phase:"PICKUP",kind:"INITIAL",origin:[-40.5,-9.4],destination:[-40.499,-9.4]};
const assert=(v:unknown)=>{if(!v)throw Error("captured SDK contract mismatch")};
Deno.test("exact Android SDK capture is admitted by immutable gateway wire policy",()=>{
 const wire=reviewedWire(JSON.stringify(profile));
 assert(wire.matches(captured(),q));
 for(const key of ["f","outSR","stops","directionsLanguage","restrictionAttributeNames"]){
  const bad=captured();bad.delete(key);assert(!wire.matches(bad,q));
 }
 const duplicate=captured();duplicate.append("f","json");assert(!wire.matches(duplicate,q));
 const changed=captured();changed.set("directionsLanguage","en-US");assert(!wire.matches(changed,q));
 assert(!wire.matches(captured(),{...q,destination:[-40.498,-9.4]}));
});
Deno.test("actual captured form reaches SDK-only authority, rejects duplicates and changed target without provider calls",async()=>{
 const wire=reviewedWire(JSON.stringify(profile));let accepted=0,checked=0,reserved=0;
 const authority:Authority={verify:async()=>null,issue:async()=>false,
  take:async(_hash,kind,form)=>{checked++;if(kind==="solve"&&wire.matches(form,q))accepted++;return null},
  reserve:async()=>{reserved++;return false},current:async()=>false};
 const provider={metadata:async()=>{throw Error("provider forbidden")},solve:async()=>{throw Error("provider forbidden")}};
 const h=makeHandler(authority,provider,Date.now,null,null,"sdk");
 const request=(p:URLSearchParams,extra:Record<string,string>={})=>new Request("https://example.test/functions/v1"+SDK_ROOT+"/solve",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded","X-APOIS-Route-Grant":"a".repeat(43),...extra},body:p.toString()});
 assert((await h(request(captured()))).status===403);assert(checked===1&&accepted===1);
 const duplicate=captured();duplicate.append("f","json");assert((await h(request(duplicate))).status===400);
 const changed=captured();changed.set("directionsLanguage","en-US");assert((await h(request(changed))).status===403);
 assert((await h(request(captured(),{"Authorization":"Bearer a.b.c"}))).status===403);
 assert(checked===2&&accepted===1&&reserved===0);
 console.log("ACTUAL_SYNTHETIC_SDK_WIRE_GATEWAY_MATCH_OK");
});
