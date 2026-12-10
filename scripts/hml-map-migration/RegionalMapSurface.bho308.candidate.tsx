import {useEffect,useRef,useState} from "react";
import type {Map as LibreMap,Marker as LibreMarker,GeoJSONSource,StyleSpecification} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {supabase} from "@/integrations/supabase/client";
import {HML_ORIGIN,uuid} from "@/lib/hml-mobile-transport";
import {createHmlRegionalAssets} from "@/lib/hml-regional-assets";
import {createRegionalTileSource} from "@/lib/hml-regional-tile-source";
import {REGION,REGIONAL_DEFAULT_CENTER,isRegionalPoint,lngLat,markerGeometry,routeGeometry,type RegionalMarker,type RegionalPoint,type RegionalVehicleKind} from "./regional-map-model";
export type {RegionalPoint,RegionalMarker,RegionalVehicleKind};
const protocol="apoisregional";
const baseLayers=["green","water","waterway","buildings","roads","place-label","road-label"];
const markerSource="apois-markers",routeSource="apois-route";
const hydrographySource="apois-ana-bho6-pilot";
// ANA BHO6 06.02.04. Display-only pilot: Itainópolis and Petrolina–Juazeiro.
// Geometry is simplified for display and must never feed route or address selection.
const pilotHydrography: Extract<StyleSpecification["sources"][string], {type:"geojson"}>["data"] = {
 type:"FeatureCollection",
 features:[
  {"type":"Feature","id":"ana-bho6:445368","properties":{"name":"Riacho da Gameleira"},"geometry":{"type":"LineString","coordinates":[[-41.466781,-7.35039],[-41.466996,-7.351366],[-41.466623,-7.351988],[-41.466553,-7.352378],[-41.466501,-7.353381],[-41.466722,-7.354072],[-41.467332,-7.354668],[-41.468319,-7.355484],[-41.468567,-7.355858],[-41.468583,-7.356175],[-41.468497,-7.35632],[-41.467862,-7.35695],[-41.467375,-7.357918]]}},
  {"type":"Feature","id":"ana-bho6:2548115","properties":{"name":"Riacho da Gameleira"},"geometry":{"type":"LineString","coordinates":[[-41.46684,-7.334878],[-41.466862,-7.335094],[-41.466562,-7.335672],[-41.466521,-7.336019],[-41.466577,-7.336985],[-41.466747,-7.337669],[-41.466982,-7.338346],[-41.466999,-7.338945],[-41.466712,-7.339321],[-41.466446,-7.339554],[-41.465834,-7.339788],[-41.465187,-7.340469],[-41.464972,-7.340831],[-41.464815,-7.341222],[-41.464894,-7.34226],[-41.464854,-7.342996],[-41.464612,-7.343675],[-41.463995,-7.344371],[-41.463343,-7.344938],[-41.463204,-7.345723],[-41.463332,-7.345956]]}},
  {"type":"Feature","id":"ana-bho6:3928958","properties":{"name":"Riacho da Gameleira"},"geometry":{"type":"LineString","coordinates":[[-41.465507,-7.310339],[-41.465515,-7.311212],[-41.46529,-7.312715],[-41.466224,-7.317825],[-41.466607,-7.318376],[-41.467136,-7.3194],[-41.467904,-7.32044],[-41.46838,-7.320845],[-41.46946,-7.321418],[-41.46959,-7.321541],[-41.469958,-7.322017],[-41.47013,-7.32277],[-41.469999,-7.325032],[-41.46994,-7.32538],[-41.46969,-7.326336],[-41.46935,-7.327284]]}},
  {"type":"Feature","id":"ana-bho6:4294148","properties":{"name":"Riacho da Gameleira"},"geometry":{"type":"LineString","coordinates":[[-41.467375,-7.357918],[-41.467426,-7.358752],[-41.467559,-7.359392],[-41.468132,-7.359674],[-41.468984,-7.359697],[-41.469724,-7.359204],[-41.47006,-7.359132],[-41.470636,-7.359507],[-41.471615,-7.360956],[-41.472072,-7.361306],[-41.472397,-7.361377],[-41.472571,-7.361477],[-41.473352,-7.361545],[-41.473758,-7.361744],[-41.474036,-7.362349],[-41.474142,-7.363545],[-41.474572,-7.363757],[-41.475143,-7.363682],[-41.475356,-7.363467],[-41.476209,-7.362821],[-41.476639,-7.363104],[-41.477785,-7.363668],[-41.478714,-7.363805],[-41.479573,-7.364086],[-41.480219,-7.364724],[-41.479934,-7.365461],[-41.480142,-7.366412],[-41.480665,-7.366957],[-41.481022,-7.367453],[-41.481133,-7.368022],[-41.481211,-7.36906],[-41.481307,-7.369348],[-41.48162,-7.369707],[-41.482381,-7.37018],[-41.482952,-7.370177],[-41.483451,-7.369889],[-41.484238,-7.370241],[-41.48501,-7.369977],[-41.485567,-7.370097],[-41.485887,-7.37065],[-41.486208,-7.371038],[-41.486584,-7.371137],[-41.487393,-7.371103],[-41.487704,-7.37118],[-41.488637,-7.372173],[-41.489355,-7.372739],[-41.489852,-7.372308],[-41.490134,-7.371665],[-41.49062,-7.371965],[-41.491053,-7.371848],[-41.491211,-7.371702],[-41.49179,-7.370775],[-41.492791,-7.370316]]}},
  {"type":"Feature","id":"ana-bho6:4296494","properties":{"name":"Riacho da Gameleira"},"geometry":{"type":"LineString","coordinates":[[-41.46935,-7.327284],[-41.469148,-7.327781],[-41.468948,-7.328078],[-41.468559,-7.328347],[-41.467666,-7.328785],[-41.467149,-7.329408],[-41.466735,-7.330218],[-41.466652,-7.330976],[-41.466489,-7.331648],[-41.466529,-7.332196],[-41.4662,-7.332962],[-41.46613,-7.33328],[-41.466132,-7.333597],[-41.466147,-7.33377],[-41.466235,-7.333928],[-41.466356,-7.333956],[-41.466787,-7.334381],[-41.46684,-7.334878]]}},
  {"type":"Feature","id":"ana-bho6:4653719","properties":{"name":"Riacho da Gameleira"},"geometry":{"type":"LineString","coordinates":[[-41.463332,-7.345956],[-41.46371,-7.346647],[-41.465721,-7.348846],[-41.465441,-7.349845],[-41.466781,-7.35039]]}},
  {"type":"Feature","id":"ana-bho6:5318526","properties":{"name":"Riacho da Gameleira"},"geometry":{"type":"LineString","coordinates":[[-41.492791,-7.370316],[-41.49406,-7.371279],[-41.494855,-7.372843],[-41.495847,-7.373568]]}},
  {"type":"Feature","id":"ana-bho6:103885","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.85,-9.418104],[-40.847586,-9.419724],[-40.845973,-9.420573]]}},
  {"type":"Feature","id":"ana-bho6:311012","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.712484,-9.44215],[-40.707588,-9.444546],[-40.705964,-9.445217]]}},
  {"type":"Feature","id":"ana-bho6:443621","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.689813,-9.451825],[-40.686503,-9.45404],[-40.684159,-9.456072],[-40.68218,-9.458416],[-40.679262,-9.462167],[-40.677491,-9.463886],[-40.672282,-9.466542],[-40.665093,-9.470033],[-40.662618,-9.470411]]}},
  {"type":"Feature","id":"ana-bho6:604002","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.76492,-9.444234],[-40.759211,-9.441317],[-40.750303,-9.437149],[-40.745302,-9.435534],[-40.740718,-9.434753],[-40.738286,-9.434544]]}},
  {"type":"Feature","id":"ana-bho6:709083","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.627977,-9.477039],[-40.624305,-9.477273],[-40.620815,-9.476961],[-40.615137,-9.475763],[-40.608677,-9.473679],[-40.603115,-9.469545]]}},
  {"type":"Feature","id":"ana-bho6:819994","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.813852,-9.43381],[-40.80948,-9.437618],[-40.807813,-9.439598],[-40.805678,-9.441004],[-40.803073,-9.442046],[-40.799739,-9.442984],[-40.795624,-9.444338],[-40.791092,-9.445953],[-40.785205,-9.447672],[-40.782444,-9.448167]]}},
  {"type":"Feature","id":"ana-bho6:985938","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.315777,-9.263171],[-40.312109,-9.258142],[-40.310729,-9.254232],[-40.310039,-9.252047],[-40.310039,-9.249287],[-40.307739,-9.247102],[-40.306589,-9.245493],[-40.304461,-9.240295],[-40.302629,-9.232016],[-40.30231,-9.226774],[-40.300544,-9.218325],[-40.298525,-9.212816],[-40.297371,-9.208258]]}},
  {"type":"Feature","id":"ana-bho6:997864","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.335108,-9.325788],[-40.332105,-9.316508],[-40.329878,-9.311914],[-40.328939,-9.310697],[-40.327287,-9.309313]]}},
  {"type":"Feature","id":"ana-bho6:1458773","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.653506,-9.472362],[-40.647772,-9.472872],[-40.641436,-9.473097]]}},
  {"type":"Feature","id":"ana-bho6:1636578","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.705964,-9.445217],[-40.704254,-9.446383],[-40.701923,-9.447581],[-40.697182,-9.448987],[-40.693119,-9.450446],[-40.689813,-9.451825]]}},
  {"type":"Feature","id":"ana-bho6:1858629","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.528868,-9.412275],[-40.525017,-9.410061],[-40.519807,-9.407717],[-40.514617,-9.40589]]}},
  {"type":"Feature","id":"ana-bho6:1867064","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.386725,-9.369945],[-40.382423,-9.371766],[-40.376855,-9.373158],[-40.371566,-9.373715],[-40.367112,-9.373576],[-40.364746,-9.372601],[-40.36224,-9.372462],[-40.359178,-9.370514],[-40.355141,-9.367173],[-40.350059,-9.366406]]}},
  {"type":"Feature","id":"ana-bho6:2029966","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.782444,-9.448167],[-40.777652,-9.448453],[-40.774058,-9.448141],[-40.768744,-9.446213],[-40.76492,-9.444234]]}},
  {"type":"Feature","id":"ana-bho6:2291544","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.293793,-9.191132],[-40.294141,-9.185704],[-40.29435,-9.183337],[-40.29442,-9.181041],[-40.294002,-9.178466],[-40.293457,-9.174473],[-40.293585,-9.170323],[-40.294002,-9.164547],[-40.293863,-9.156195],[-40.293445,-9.15195],[-40.293324,-9.15]]}},
  {"type":"Feature","id":"ana-bho6:2654174","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.547833,-9.450993],[-40.545385,-9.448141],[-40.543093,-9.443557],[-40.542155,-9.438764],[-40.542051,-9.434597],[-40.542259,-9.430638],[-40.541843,-9.427304],[-40.540592,-9.423866],[-40.538248,-9.419959],[-40.533872,-9.415635],[-40.530382,-9.413187],[-40.528868,-9.412275]]}},
  {"type":"Feature","id":"ana-bho6:2723236","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.662618,-9.470411],[-40.659463,-9.471012]]}},
  {"type":"Feature","id":"ana-bho6:2726157","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.350059,-9.366406],[-40.347208,-9.363554],[-40.342197,-9.359935],[-40.338856,-9.353532],[-40.336351,-9.342954],[-40.336351,-9.33154],[-40.335108,-9.325788]]}},
  {"type":"Feature","id":"ana-bho6:2784769","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.454767,-9.403445],[-40.453131,-9.40044],[-40.452296,-9.39863],[-40.451879,-9.395846],[-40.442692,-9.37636],[-40.439212,-9.369122],[-40.437264,-9.364807],[-40.433227,-9.357847],[-40.426546,-9.353672],[-40.42251,-9.35228],[-40.417499,-9.352001],[-40.412209,-9.35395],[-40.408173,-9.356177],[-40.40635,-9.357808]]}},
  {"type":"Feature","id":"ana-bho6:3036448","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.40635,-9.357808],[-40.402884,-9.360074],[-40.400935,-9.361049],[-40.398012,-9.362162],[-40.395507,-9.363832],[-40.392027,-9.366338],[-40.390357,-9.368287],[-40.386725,-9.369945]]}},
  {"type":"Feature","id":"ana-bho6:3048422","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.738286,-9.434544],[-40.732748,-9.435118],[-40.721392,-9.437774],[-40.714985,-9.440483],[-40.712484,-9.44215]]}},
  {"type":"Feature","id":"ana-bho6:3123995","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.641436,-9.473097],[-40.635479,-9.474434],[-40.629957,-9.476414],[-40.627977,-9.477039]]}},
  {"type":"Feature","id":"ana-bho6:3154176","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.845973,-9.420573],[-40.841126,-9.423267],[-40.835761,-9.425923],[-40.831437,-9.42759],[-40.825429,-9.429149]]}},
  {"type":"Feature","id":"ana-bho6:3472184","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.514617,-9.40589],[-40.510743,-9.40579],[-40.507488,-9.406467],[-40.506133,-9.40743],[-40.50332,-9.408108],[-40.499986,-9.408576],[-40.493221,-9.408781],[-40.485976,-9.411196],[-40.481722,-9.413266],[-40.477697,-9.413036],[-40.474937,-9.413496],[-40.469188,-9.413151],[-40.463668,-9.410621],[-40.460218,-9.409126],[-40.457573,-9.406481],[-40.454767,-9.403445]]}},
  {"type":"Feature","id":"ana-bho6:3711623","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.659463,-9.471012],[-40.653506,-9.472362]]}},
  {"type":"Feature","id":"ana-bho6:3722910","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.327287,-9.309313],[-40.324694,-9.303528],[-40.323023,-9.295316],[-40.320935,-9.288844],[-40.320379,-9.285642],[-40.3201,-9.282441],[-40.320309,-9.279657],[-40.320866,-9.27743],[-40.319961,-9.274089],[-40.318639,-9.269496],[-40.317454,-9.266102]]}},
  {"type":"Feature","id":"ana-bho6:4007417","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.569964,-9.464813],[-40.567316,-9.464862],[-40.564451,-9.464237],[-40.561805,-9.462858]]}},
  {"type":"Feature","id":"ana-bho6:4112558","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.561805,-9.462858],[-40.55721,-9.460317],[-40.552157,-9.456254],[-40.549656,-9.453076],[-40.547833,-9.450993]]}},
  {"type":"Feature","id":"ana-bho6:4140534","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.817258,-9.432028],[-40.815523,-9.432852],[-40.813852,-9.43381]]}},
  {"type":"Feature","id":"ana-bho6:4890618","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.825429,-9.429149],[-40.822712,-9.430195],[-40.817258,-9.432028]]}},
  {"type":"Feature","id":"ana-bho6:5307084","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.603115,-9.469545],[-40.598207,-9.467936],[-40.592476,-9.4658],[-40.587267,-9.464133],[-40.582839,-9.462883],[-40.581016,-9.462414],[-40.579037,-9.462414],[-40.576171,-9.462831],[-40.574036,-9.46356],[-40.572421,-9.464237],[-40.569964,-9.464813]]}},
  {"type":"Feature","id":"ana-bho6:5313042","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.317454,-9.266102],[-40.315777,-9.263171]]}},
  {"type":"Feature","id":"ana-bho6:5407897","properties":{"name":"Rio São Francisco"},"geometry":{"type":"LineString","coordinates":[[-40.297371,-9.208258],[-40.296438,-9.204773],[-40.296438,-9.200527],[-40.295255,-9.197326],[-40.294698,-9.193916],[-40.293793,-9.191132]]}}
 ]
};
type Archive=InstanceType<typeof import("pmtiles").PMTiles>;
type Owner={archive:Archive;alive:()=>boolean;markTile:()=>void};
const owners=new Map<string,Owner>();
let serial=0,registered=false;
function register(lib:Pick<typeof import("maplibre-gl"),"addProtocol"|"removeProtocol">,owner:Owner){
 const id="view"+(++serial);
 if(!registered){
  lib.addProtocol(protocol,async(params,abort)=>{
   const match=/^apoisregional:\/\/(view[0-9]+)\/(\d{1,2})\/(\d{1,5})\/(\d{1,5})$/.exec(params.url);
   if(!match||abort.signal.aborted)throw Error("regional_cancelled");
   const target=owners.get(match[1]!);
   const z=Number(match[2]),x=Number(match[3]),y=Number(match[4]);
   if(!target?.alive()||z<6||z>15||x<0||y<0||x>=2**z||y>=2**z)throw Error("regional_tile_denied");
   let tile;
   try{tile=await target.archive.getZxy(z,x,y,abort.signal);}
   catch(e){
    // A refresh may invalidate an in-flight read. Retry once under the same owner and archive guard.
    if(!target.alive()||abort.signal.aborted||!(e instanceof Error)||e.message!=="hml_session_changed")throw e;
    tile=await target.archive.getZxy(z,x,y,abort.signal);
   }
   if(!target.alive()||abort.signal.aborted)throw Error("regional_cancelled");
   if(tile?.data.byteLength)target.markTile();
   return {data:tile?.data??new ArrayBuffer(0)};
  });
  registered=true;
 }
 owners.set(id,owner);
 return {id,dispose:()=>{
  owners.delete(id);
  if(owners.size===0&&registered){lib.removeProtocol(protocol);registered=false;}
 }};
}
function makeStyle(id:string,emphasizeEndpoints=false):StyleSpecification{
 return {version:8,name:"APOIS — cartografia premium HML",light:{anchor:"viewport",color:"#FFF9EF",intensity:0.42,position:[1.15,210,35]},sources:{
  regional:{type:"vector",tiles:[protocol+"://"+id+"/{z}/{x}/{y}"],bounds:[REGION.west,REGION.south,REGION.east,REGION.north],minzoom:6,maxzoom:15,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>'},
  [hydrographySource]:{type:"geojson",data:pilotHydrography,attribution:"ANA / SNIRH · BHO6"},
  [routeSource]:{type:"geojson",data:routeGeometry([])},[markerSource]:{type:"geojson",data:markerGeometry([])}
 },layers:[
  {id:"background",type:"background",paint:{"background-color":"#E5E2D8"}},
  {id:"green",type:"fill",source:"regional","source-layer":"green",paint:{"fill-color":"#D5DFCB"}},
  {id:"water",type:"fill",source:"regional","source-layer":"water",paint:{"fill-color":"#0D2843"}},
  {id:"waterway",type:"line",source:"regional","source-layer":"waterway",paint:{"line-color":"#52738B","line-width":1.4}},
  {id:"apois-ana-waterway",type:"line",source:hydrographySource,minzoom:11,
   layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#0D2843","line-opacity":0.68,
   "line-width":["interpolate",["linear"],["zoom"],11,0.8,16,1.8]}},
  {id:"buildings",type:"fill",source:"regional","source-layer":"buildings",minzoom:14,paint:{"fill-color":"#D8D1C5","fill-opacity":0.85,"fill-outline-color":"#C5BDB0"}},
  {id:"roads-outline",type:"line",source:"regional","source-layer":"roads",layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#A9A49A","line-width":["interpolate",["linear"],["zoom"],8,1.4,12,3,15,8,18,20]}},
  {id:"roads",type:"line",source:"regional","source-layer":"roads",layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":["match",["get","class"],["motorway","trunk","primary","motorway_link","trunk_link","primary_link"],"#EBC5B6",["secondary","secondary_link","tertiary","tertiary_link"],"#F0D9CA","track","#DDD7CB","#FFFFFF"],"line-width":["interpolate",["linear"],["zoom"],8,0.8,12,2,15,6,18,17]}},
  // Existing tiles contain footprints but no verified heights. Symbolic relief
  // is deliberately small, opt-in, and identified as illustrative in the UI.
  {id:"apois-buildings-relief",type:"fill-extrusion",source:"regional","source-layer":"buildings",minzoom:15,layout:{visibility:"none"},paint:{"fill-extrusion-color":"#D9D4CB","fill-extrusion-height":5,"fill-extrusion-base":0,"fill-extrusion-opacity":0.85}},
  // No glyph URL: MapLibre 5.13 rasterizes local glyphs with TinySDF.
  {id:"place-label",type:"symbol",source:"regional","source-layer":"places",minzoom:9,filter:["has","name"],layout:{"text-field":["get","name"],"text-font":["sans-serif"],"text-size":["interpolate",["linear"],["zoom"],9,11,15,15],"text-max-width":10},paint:{"text-color":"#303B49","text-halo-color":"#E5E2D8","text-halo-width":1.4}},
  {id:"apois-ana-waterway-label",type:"symbol",source:hydrographySource,minzoom:12,
   layout:{"symbol-placement":"line","symbol-spacing":480,"text-field":["get","name"],"text-font":["sans-serif"],"text-size":11,
   "text-keep-upright":true},paint:{"text-color":"#0D2843","text-halo-color":"#E5E2D8","text-halo-width":1.2}},
  {id:"road-label",type:"symbol",source:"regional","source-layer":"roads",minzoom:12.5,filter:["has","name"],layout:{"symbol-placement":"line","text-field":["get","name"],"text-font":["sans-serif"],"text-size":["interpolate",["linear"],["zoom"],12.5,11,15,13,17,14],"text-keep-upright":true,"symbol-spacing":180},paint:{"text-color":"#293746","text-halo-color":"#FFFFFF","text-halo-width":1.5}},
  {id:"apois-route-halo",type:"line",source:routeSource,layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#FFFFFF","line-width":["interpolate",["linear"],["zoom"],7,5,12,7,17,10]}},
  {id:"apois-route-line",type:"line",source:routeSource,layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#B91C1C","line-width":["interpolate",["linear"],["zoom"],7,3,12,5,17,7]}},
  {id:"apois-map-points",type:"circle",source:markerSource,paint:{"circle-radius":["match",["get","kind"],"pickup",emphasizeEndpoints?12:8,"destination",emphasizeEndpoints?12:8,"driver",10,"nearby",5,"demand",9,8],"circle-color":["match",["get","kind"],"pickup","#2563EB","destination","#E51B23","driver",["case",["boolean",["get","online"],false],"#244C83","#94A3B8"],"nearby","#64748B","demand","#F87171","#E51B23"],"circle-stroke-width":2,"circle-stroke-color":"#FFFFFF"}},
  {id:"apois-endpoint-labels",type:"symbol",source:markerSource,filter:["in",["get","kind"],["literal",["pickup","destination"]]],layout:{"text-field":["match",["get","kind"],"pickup","A","B"],"text-font":["sans-serif"],"text-size":emphasizeEndpoints?13:10,"text-allow-overlap":true},paint:{"text-color":"#FFFFFF"}},
  {id:"apois-stop-labels",type:"symbol",source:markerSource,filter:["==",["get","kind"],"stop"],layout:{"text-field":["get","order"],"text-font":["sans-serif"],"text-size":10,"text-allow-overlap":true},paint:{"text-color":"#FFFFFF"}},
  {id:"apois-driver-heading",type:"symbol",source:markerSource,filter:["==",["get","kind"],"driver"],layout:{"text-field":"▲","text-font":["sans-serif"],"text-size":12,"text-rotate":["get","heading"],"text-rotation-alignment":"map","text-allow-overlap":true},paint:{"text-color":"#FFFFFF"}}
 ]};
}
type Props={
 center?:RegionalPoint|null;zoom?:number;awaitLocation?:boolean;markers?:readonly RegionalMarker[];route?:readonly RegionalPoint[];
 isStatic?:boolean;selectionMode?:boolean;selectionOrigin?:RegionalPoint|null;allowPerspective?:boolean;recoverOnReconnect?:boolean;emphasizeEndpoints?:boolean;
 onSelectionCenterChange?:(p:RegionalPoint|null)=>void;onMapChange?:(m:LibreMap|null)=>void;
};
async function currentSession(){
 if(import.meta.env["VITE_SUPABASE_URL"]!==HML_ORIGIN)return null;
 const {data,error}=await supabase.auth.getSession();
 return error||!data.session||!uuid(data.session.user.id)?null:data.session;
}
function driverVehicleSvg(kind:RegionalVehicleKind):string{
 if(kind==="motorcycle")return '<svg viewBox="0 0 40 96" width="34" height="82" aria-hidden="true" focusable="false"><defs><linearGradient id="moto-red" x1="0" x2="1"><stop stop-color="#7f1018"/><stop offset=".48" stop-color="#d21f2b"/><stop offset="1" stop-color="#8f111b"/></linearGradient><linearGradient id="moto-metal" x1="0" x2="1"><stop stop-color="#64748b"/><stop offset=".5" stop-color="#f8fafc"/><stop offset="1" stop-color="#475569"/></linearGradient></defs><ellipse cx="20" cy="49" rx="15" ry="45" fill="#0f172a" opacity=".22"/><rect x="15" y="2" width="10" height="22" rx="5" fill="#101820" stroke="#475569" stroke-width="1"/><rect x="4" y="12" width="32" height="5" rx="2.5" fill="#1f2937"/><path d="M7 23 Q8 15 15 14 L25 14 Q32 15 33 23 L29 37 Q20 42 11 37Z" fill="url(#moto-red)" stroke="#475569" stroke-width="1.2"/><path d="M12 24 Q20 20 28 24 L26 32 Q20 36 14 32Z" fill="#e2e8f0" stroke="#64748b" stroke-width=".8"/><path d="M16 39 Q20 35 24 39 L27 63 Q20 69 13 63Z" fill="#111827" stroke="#475569" stroke-width="1"/><path d="M13 43 Q20 39 27 43 L25 58 Q20 61 15 58Z" fill="#334155"/><path d="M9 62 Q20 57 31 62 L30 78 Q20 83 10 78Z" fill="url(#moto-red)" stroke="#475569" stroke-width="1.2"/><rect x="9" y="65" width="22" height="9" rx="2.5" fill="#a30f1b"/><text x="20" y="71.5" fill="#fff" font-size="5.2" font-weight="800" text-anchor="middle" letter-spacing=".2">APOIS</text><path d="M15 82 Q20 79 25 82 L24 92 Q20 95 16 92Z" fill="#111827" stroke="#475569" stroke-width=".8"/><path d="M14 18 L10 22 M26 18 L30 22" stroke="#f8fafc" stroke-width="2" stroke-linecap="round"/><circle cx="20" cy="14" r="2" fill="#fef3c7"/><circle cx="20" cy="91" r="1.8" fill="#ef4444"/></svg>';
 if(kind==="delivery")return '<svg viewBox="0 0 60 100" width="52" height="88" aria-hidden="true" focusable="false"><defs><linearGradient id="van-body" x1="0" x2="1"><stop stop-color="#94a3b8"/><stop offset=".18" stop-color="#fff"/><stop offset=".5" stop-color="#f8fafc"/><stop offset=".84" stop-color="#e2e8f0"/><stop offset="1" stop-color="#64748b"/></linearGradient><linearGradient id="van-glass" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#334155"/><stop offset="1" stop-color="#0f172a"/></linearGradient></defs><ellipse cx="30" cy="51" rx="27" ry="47" fill="#0f172a" opacity=".2"/><g fill="#111827"><rect x="2" y="17" width="7" height="19" rx="3"/><rect x="51" y="17" width="7" height="19" rx="3"/><rect x="2" y="68" width="7" height="19" rx="3"/><rect x="51" y="68" width="7" height="19" rx="3"/></g><path d="M13 3 Q30 -1 47 3 L52 13 L52 85 Q49 96 30 98 Q11 96 8 85 L8 13Z" fill="url(#van-body)" stroke="#475569" stroke-width="1.5"/><path d="M13 7 Q30 3 47 7 L45 29 Q30 33 15 29Z" fill="url(#van-glass)" stroke="#64748b" stroke-width="1"/><path d="M15 31 L45 31 L47 37 L13 37Z" fill="#cbd5e1"/><path d="M11 41 Q30 38 49 41 L48 78 Q30 83 12 78Z" fill="#fff" stroke="#94a3b8" stroke-width="1"/><rect x="12" y="46" width="36" height="20" rx="3.5" fill="#a90f1b"/><path d="M15 49 H45 V63 H15Z" fill="#c51b28"/><text x="30" y="57.5" fill="#fff" font-size="8" font-weight="900" text-anchor="middle" letter-spacing=".5">APOIS</text><text x="30" y="62.5" fill="#fee2e2" font-size="3.5" font-weight="700" text-anchor="middle" letter-spacing=".9">ENVIOS</text><path d="M15 82 Q30 86 45 82 L43 91 Q30 96 17 91Z" fill="#e2e8f0" stroke="#64748b" stroke-width=".8"/><path d="M11 5 L16 5 L15 9 L12 10Z M49 5 L44 5 L45 9 L48 10Z" fill="#fef3c7"/><path d="M13 93 H47" stroke="#ef4444" stroke-width="2.5" stroke-linecap="round"/></svg>';
 return '';

}
// BHO306: original generated overhead car asset, alpha WebP 75x152, 4938 bytes.
// SHA-256: 16ed263d68d8f91011405b1d09e6b397b70a467e3247a1ea1c07c9de6dc0f3d2
const driverCarPhotoDataUri="data:image/webp;base64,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";
// BHO308: photo motorcycle, alpha WebP 59x128, 3812 bytes.
// SHA-256: 5448ef24cb085f9c511531759b492493e91cbf1adae6c1ddd8aefd277bbc9459
const driverMotoPhotoDataUri="data:image/webp;base64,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";
function createDriverVehicleElement(kind:RegionalVehicleKind):HTMLDivElement{
 const el=document.createElement("div");
 el.dataset.apoisVehicleMarker=kind;
 el.setAttribute("role","img");
 el.setAttribute("aria-label",kind==="motorcycle"?"Motocicleta APOIS":kind==="delivery"?"Veículo de Envios APOIS":"Carro APOIS");
 const width=kind==="motorcycle"?34:kind==="delivery"?52:32;
 const height=kind==="motorcycle"?74:kind==="delivery"?88:64;
 Object.assign(el.style,{width:width+"px",height:height+"px",display:"grid",placeItems:"center",background:"transparent",pointerEvents:"none",boxSizing:"border-box",filter:"drop-shadow(0 2px 4px rgba(15,23,42,.34))",transformOrigin:"center center"});
 if(kind==="car"||kind==="motorcycle"){
  const img=document.createElement("img");
  img.src=kind==="motorcycle"?driverMotoPhotoDataUri:driverCarPhotoDataUri;img.alt="";img.draggable=false;
  img.setAttribute("aria-hidden","true");
  Object.assign(img.style,{display:"block",width:"100%",height:"100%",objectFit:"contain",pointerEvents:"none"});
  img.addEventListener("error",()=>{
   const neutral=document.createElement("span");
   Object.assign(neutral.style,{width:"16px",height:"16px",borderRadius:"50%",background:"#244C83",border:"2px solid white"});
   el.replaceChildren(neutral);
  },{once:true});
  el.appendChild(img);
 }else el.innerHTML=driverVehicleSvg(kind);
 return el;
}

/** Provider surface only. No ride mutation or production JWT forwarding. */
export function RegionalMapSurface(props:Props){
 const hostRef=useRef<HTMLDivElement>(null),ref=useRef<LibreMap|null>(null);
 const latest=useRef(props);latest.current=props;
 const vehicleRef=useRef<{map:LibreMap;marker:LibreMarker;vehicle:RegionalVehicleKind}|null>(null);
 const [account,setAccount]=useState<string|null>(null),[attempt,setAttempt]=useState(0);
 const [perspective,setPerspective]=useState(false);
 const appliedPerspective=useRef<LibreMap|null>(null);
 const [loaded,setLoaded]=useState(false),[state,setState]=useState<"auth"|"loading"|"ready"|"empty"|"error">("auth");
 const [diagnosticCodes,setDiagnosticCodes]=useState<readonly string[]>([]);
 // Reuse the same authenticated initialization and cleanup as manual retry.
 const recoveryState=useRef(state);recoveryState.current=state;
 useEffect(()=>{
  if(!props.recoverOnReconnect||!account)return;
  let wasOffline=navigator.onLine===false;
  const sync=()=>{
   if(navigator.onLine===false){wasOffline=true;return;}
   if(!wasOffline)return;
   wasOffline=false;
   if(recoveryState.current==="error"||recoveryState.current==="loading"||recoveryState.current==="empty")setAttempt(n=>n+1);
  };
  window.addEventListener("offline",sync);window.addEventListener("online",sync);
  document.addEventListener("visibilitychange",sync);sync();
  return()=>{window.removeEventListener("offline",sync);window.removeEventListener("online",sync);document.removeEventListener("visibilitychange",sync);};
 },[account,props.recoverOnReconnect]);
 useEffect(()=>{
  if(import.meta.env["VITE_SUPABASE_URL"]!==HML_ORIGIN){setAccount(null);return;}
  let live=true,epoch=0;
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,s)=>{
   epoch++;if(live)setAccount(uuid(s?.user.id)?s.user.id:null);
  });
  const e=epoch;
  void currentSession().then(s=>{if(live&&epoch===e)setAccount(s?.user.id??null);}).catch(()=>{if(live&&epoch===e)setAccount(null);});
  return()=>{live=false;subscription.unsubscribe();};
 },[]);
 useEffect(()=>{
  const host=hostRef.current;
  if(!host||!account){setDiagnosticCodes([]);setState("auth");setLoaded(false);return;}
  let alive=true,nonempty=false,gesture=false,disposed=false;
  const diagnostics=new Set<string>();
  const report=(code:string)=>{if(!alive||diagnostics.has(code)||diagnostics.size>=24)return;diagnostics.add(code);setDiagnosticCodes(Array.from(diagnostics));console.warn("[APOIS_MAP]",code);};
  const category=(e:unknown)=>{const m=e instanceof Error?e.message:"";return /^hml_(regional_(invalid_range_response|version_changed|truncated|oversized|busy|upstream_busy|timeout|queue_full|assets_unavailable|cancelled|redirect)|session_(required|changed))$/.test(m)||/^regional_(archive_contract|tile_denied|external_resource_denied|cancelled)$/.test(m)?m:"maplibre_or_archive_error";};
  let map:LibreMap|undefined,unregister:(()=>void)|undefined,observer:ResizeObserver|undefined,timeout:number|undefined;
  let removeCanvasListeners:(()=>void)|undefined;
  const source=createRegionalTileSource(createHmlRegionalAssets({origin:HML_ORIGIN,account,session:currentSession}));
  const publishSelection=(p:RegionalPoint|null)=>latest.current.onSelectionCenterChange?.(p);
  const cleanup=()=>{
   if(disposed)return;disposed=true;alive=false;
   if(timeout!==undefined)window.clearTimeout(timeout);
   observer?.disconnect();removeCanvasListeners?.();latest.current.onMapChange?.(null);publishSelection(null);
   if(vehicleRef.current?.map===map){vehicleRef.current?.marker.remove();vehicleRef.current=null;}
   source.dispose();map?.remove();map=undefined;ref.current=null;unregister?.();
  };
  setDiagnosticCodes([]);setLoaded(false);setState("loading");publishSelection(null);
  // Bound the whole initialization, including module imports and the first archive read.
  timeout=window.setTimeout(()=>{if(alive){report("initial_render_timeout");setState("error");publishSelection(null);}},30000);
  void(async()=>{
   report("renderer_import");
   const [{default:lib},{PMTiles}]=await Promise.all([import("maplibre-gl"),import("pmtiles")]);
   if(!alive)return;
   report("archive_header_request");
   const archive=new PMTiles(source),header=await archive.getHeader();
   if(!alive)return;
   if(header.tileType!==1||header.minZoom!==6||header.maxZoom!==15)throw Error("regional_archive_contract");
   report("archive_header_valid");
   const owner=register(lib,{archive,alive:()=>alive,markTile:()=>{nonempty=true;report("vector_tile_received");}});
   unregister=owner.dispose;
   const p=latest.current,initial=isRegionalPoint(p.center)?p.center:REGIONAL_DEFAULT_CENTER;
   map=new lib.Map({container:host,style:makeStyle(owner.id,p.emphasizeEndpoints===true),center:lngLat(initial),
    zoom:Math.max(6,Math.min(17,isRegionalPoint(p.center)?(p.zoom??15):6)),minZoom:6,maxZoom:17,
    maxBounds:[[REGION.west,REGION.south],[REGION.east,REGION.north]],attributionControl:{compact:true},
    renderWorldCopies:false,dragRotate:false,pitchWithRotate:false,maxTileCacheSize:48,
    transformRequest:url=>{if(!url.startsWith(protocol+"://"+owner.id+"/"))throw Error("regional_external_resource_denied");return {url};}});
   ref.current=map;
   report("map_created");
   const canvas=map.getCanvas(),canvasContainer=map.getCanvasContainer();
   const checkLayout=()=>{if(!alive||!map)return;const h=host.getBoundingClientRect(),c=canvas.getBoundingClientRect();if(h.width<1||h.height<1||c.width<1||c.height<1){report("map_zero_size");return;}report("map_layout_valid");};
   const pointer=()=>report("map_pointer_received");
   const lost=()=>{if(alive){report("webgl_context_lost");setState("error");publishSelection(null);}};
   const restored=()=>{if(alive){report("webgl_context_restored");map?.resize();map?.triggerRepaint();}};
   canvasContainer.addEventListener("pointerdown",pointer,{passive:true,capture:true});
   canvas.addEventListener("webglcontextlost",lost);canvas.addEventListener("webglcontextrestored",restored);
   removeCanvasListeners=()=>{canvasContainer.removeEventListener("pointerdown",pointer,true);canvas.removeEventListener("webglcontextlost",lost);canvas.removeEventListener("webglcontextrestored",restored);};
   observer=new ResizeObserver(()=>{if(alive){map?.resize();checkLayout();}});observer.observe(host);checkLayout();
   map.on("movestart",e=>{if(e.originalEvent)gesture=true;if(latest.current.selectionMode)publishSelection(null);});
   map.on("error",e=>{
    if(!alive||/abort|cancelled/i.test(e.error?.message??""))return;
    report(category(e.error));setState("error");publishSelection(null);
   });
   map.once("load",()=>{if(alive&&map){checkLayout();report("map_load");setLoaded(true);latest.current.onMapChange?.(map);}});
   map.on("idle",()=>{
    if(!alive||!map||!map.isStyleLoaded())return;
    checkLayout();
    const bounds=map.getCanvas().getBoundingClientRect();
    if(bounds.width<1||bounds.height<1){report("map_zero_size");return;}
    let visible=false;
    try{visible=nonempty&&map.queryRenderedFeatures({layers:baseLayers}).length>0;}catch{report("map_feature_query_failed");setState("error");publishSelection(null);return;}
    if(timeout!==undefined){window.clearTimeout(timeout);timeout=undefined;}
    report(visible?"visible_features":"no_visible_features");
    setState(visible?"ready":"empty");
    if(latest.current.selectionMode){
     const c=map.getCenter(),point={lat:c.lat,lng:c.lng};
     publishSelection(visible&&(gesture||isRegionalPoint(latest.current.selectionOrigin))&&isRegionalPoint(point)?point:null);
    }
   });
  })().catch(e=>{if(alive){report(category(e));cleanup();setLoaded(false);setState("error");}});
  return()=>{cleanup();host.replaceChildren();};
 },[account,attempt]);
 useEffect(()=>{
  const map=ref.current;if(!loaded||!map)return;
  (map.getSource(markerSource) as GeoJSONSource|undefined)?.setData(markerGeometry(props.markers));
  (map.getSource(routeSource) as GeoJSONSource|undefined)?.setData(routeGeometry(props.route));
 },[loaded,props.markers,props.route]);
 // BHO308 photo car and motorcycle markers; historical delivery candidate retained; unknown profile is neutral.
 // Geometry and heading come only from the validated GPS/route feed; no synthetic motion.
 useEffect(()=>{
  const map=ref.current;if(!loaded||!map)return;
  const point=props.markers?.find(p=>p.kind==="driver"&&isRegionalPoint(p));
  if(!point?.vehicle){vehicleRef.current?.marker.remove();vehicleRef.current=null;
   map.setFilter("apois-driver-heading",["==",["get","kind"],"driver"]);map.setFilter("apois-map-points",null);return;}
  let live=true;
  void import("maplibre-gl").then(({Marker})=>{
   if(!live||ref.current!==map)return;
   let owner=vehicleRef.current;
   const vehicle=point.vehicle;
   if(!vehicle)return;
   if(!owner||owner.map!==map||owner.vehicle!==vehicle){
    owner?.marker.remove();
    const el=createDriverVehicleElement(vehicle);
    const marker=new Marker({element:el,anchor:"center",rotationAlignment:"map",pitchAlignment:"viewport"}).setLngLat(lngLat(point)).addTo(map);
    owner={map,marker,vehicle};vehicleRef.current=owner;
   }
   const heading=typeof point.heading==="number"&&Number.isFinite(point.heading)&&point.heading>=0?point.heading:0;
   map.setFilter("apois-driver-heading",["==",["get","kind"],"__none__"]);
   map.setFilter("apois-map-points",["!=",["get","kind"],"driver"]);
   owner.marker.getElement().style.opacity=point.online===false?".88":"1";
   owner.marker.setLngLat(lngLat(point)).setRotation(heading);
  }).catch(()=>{ /* GeoJSON circle remains available as a safe fallback. */ });
  return()=>{live=false;};
 },[loaded,props.markers]);
 useEffect(()=>{
  const map=ref.current;if(!map||!loaded)return;
  if(props.isStatic){map.dragPan.disable();map.scrollZoom.disable();map.doubleClickZoom.disable();map.touchZoomRotate.disable();map.boxZoom.disable();map.keyboard.disable();}
  else{map.dragPan.enable();map.scrollZoom.enable();map.doubleClickZoom.enable();map.touchZoomRotate.enable();map.boxZoom.enable();map.keyboard.enable();}
  // Driver rotation is independent of the optional 3D perspective.
  const rotate=!props.selectionMode&&!props.isStatic;
  if(rotate){map.dragRotate.enable();map.touchZoomRotate.enableRotation();}
  else{map.dragRotate.disable();map.touchZoomRotate.disableRotation();}
 },[loaded,props.isStatic,perspective,props.allowPerspective,props.selectionMode]);
 // APOIS_MAP_PREMIUM_RELIEF_V1 — no terrain, remote sprites or external tiles.
 useEffect(()=>{
  const map=ref.current;if(!loaded||!map)return;
  const enabled=perspective&&props.allowPerspective&&!props.selectionMode&&!props.isStatic;
  if(enabled){
   map.setLayoutProperty("apois-buildings-relief","visibility","visible");
   map.easeTo({pitch:50,duration:350});
   appliedPerspective.current=map;
  }else if(appliedPerspective.current===map){
   map.setLayoutProperty("apois-buildings-relief","visibility","none");
   map.easeTo({pitch:0,bearing:0,duration:300});
   appliedPerspective.current=null;
  }
  if(!props.allowPerspective&&perspective)setPerspective(false);
 },[loaded,perspective,props.allowPerspective,props.selectionMode,props.isStatic]);
 return <div className="relative h-full min-h-0 w-full overflow-hidden bg-[#E5E2D8]" style={{position:"relative",width:"100%",height:"100%",minHeight:0,overflow:"hidden"}} data-apois-regional-provider="maplibre-pmtiles">
  <div ref={hostRef} className="absolute inset-0" style={{position:"absolute",inset:0,width:"100%",height:"100%"}} aria-label="Mapa APOIS"/>
  {props.awaitLocation&&!isRegionalPoint(props.center)&&<div role="status" className="pointer-events-none absolute inset-0 z-20 grid place-items-center bg-[#E5E2D8]/95"><span className="rounded-xl bg-white px-4 py-3 text-center text-sm font-semibold text-[#303B49] shadow-sm">{props.center?"Mapa ainda sem cobertura para esta localização.":"Buscando sua localização…"}</span></div>}
  {state==="ready"&&(!props.awaitLocation||isRegionalPoint(props.center))&&props.allowPerspective&&!props.selectionMode&&!props.isStatic&&<button type="button" aria-label={perspective?"Voltar ao mapa 2D":"Ativar perspectiva 3D ilustrativa"} aria-pressed={perspective} onClick={()=>setPerspective(v=>!v)}
    className="absolute left-3 top-[34%] z-10 rounded-full border border-[#E2E4E8] bg-white px-3 py-2 text-xs font-bold text-[#30343B] shadow-md">{perspective?"2D":"3D"}</button>}
  {state!=="ready"&&(!props.awaitLocation||isRegionalPoint(props.center))&&<div role={state==="error"?"alert":"status"} data-apois-map-state={state}
    style={{position:"absolute",left:12,right:12,top:"40%",transform:"translateY(-50%)",zIndex:20}}
    className="rounded-[20px] border border-[#E2E4E8] bg-white/95 p-3 text-center text-sm font-semibold text-[#111827] shadow-lg">
    {state==="loading"?"Carregando mapa…":state==="auth"?"Mapa disponível apenas com sessão válida de homologação.":state==="empty"?"Nenhuma feição cartográfica visível nesta área. Mova ou aproxime o mapa.":"Não foi possível carregar os dados do mapa."}
    <div hidden aria-hidden="true" data-apois-map-diagnostic="v1" data-apois-map-codes={diagnosticCodes.join(" · ")||"initialization_pending"}/>
    {(state==="error"||state==="empty")&&<button type="button" onClick={()=>setAttempt(n=>n+1)} className="mx-auto mt-2 block min-h-11 rounded-xl bg-[#E51B23] px-4 font-bold text-white">{state==="empty"?"Recarregar mapa":"Tentar novamente"}</button>}
   </div>}
  {state==="ready"&&<div hidden aria-hidden="true" data-apois-map-state="ready" data-apois-map-diagnostic="v1" data-apois-map-codes={diagnosticCodes.join(" · ")}/>}
  {props.center&&!isRegionalPoint(props.center)&&<div role="status" className="absolute inset-x-3 top-[28%] z-10 rounded-xl bg-white/95 px-3 py-2 text-center text-xs font-semibold text-[#374151] shadow">Mapa ainda sem cobertura para esta localização.</div>}
 </div>;
}
export function clearRegionalRoute(map:LibreMap|null){(map?.getSource(routeSource) as GeoJSONSource|undefined)?.setData(routeGeometry([]));}
