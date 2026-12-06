import {useEffect,useRef,useState} from "react";
import type {Map as LibreMap,Marker as LibreMarker,GeoJSONSource,StyleSpecification} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {supabase} from "@/integrations/supabase/client";
import {HML_ORIGIN,uuid} from "@/lib/hml-mobile-transport";
import {createHmlRegionalAssets} from "@/lib/hml-regional-assets";
import {createRegionalTileSource} from "@/lib/hml-regional-tile-source";
import {REGION,REGIONAL_DEFAULT_CENTER,isRegionalPoint,lngLat,markerGeometry,routeGeometry,type RegionalMarker,type RegionalPoint} from "./regional-map-model";
export type {RegionalPoint,RegionalMarker};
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
  {id:"apois-route-line",type:"line",source:routeSource,layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#244C83","line-width":["interpolate",["linear"],["zoom"],7,3,12,4.5,17,6.5]}},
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
/** Provider surface only. No ride mutation or production JWT forwarding. */
export function RegionalMapSurface(props:Props){
 const hostRef=useRef<HTMLDivElement>(null),ref=useRef<LibreMap|null>(null);
 const latest=useRef(props);latest.current=props;
 const vehicleRef=useRef<{map:LibreMap;marker:LibreMarker;arrow:HTMLSpanElement}|null>(null);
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
 // Keep the assigned vehicle visible without relying on style glyphs or symbol collision.
 // Only validated coordinates from the existing GPS/ride feed are used.
 useEffect(()=>{
  const map=ref.current;if(!loaded||!map)return;
  const point=props.markers?.find(p=>p.kind==="driver"&&isRegionalPoint(p));
  if(!point){vehicleRef.current?.marker.remove();vehicleRef.current=null;
   map.setFilter("apois-driver-heading",["==",["get","kind"],"driver"]);map.setFilter("apois-map-points",null);return;}
  let live=true;
  void import("maplibre-gl").then(({Marker})=>{
   if(!live||ref.current!==map)return;
   let owner=vehicleRef.current;
   if(!owner||owner.map!==map){
    owner?.marker.remove();
    const el=document.createElement("div");el.setAttribute("aria-label","Localização do veículo");
    Object.assign(el.style,{width:"24px",height:"24px",borderRadius:"50%",border:"2px solid white",background:"#244C83",boxShadow:"0 1px 3px #182D4933",display:"grid",placeItems:"center",pointerEvents:"none",boxSizing:"border-box"});
    const arrow=document.createElement("span");
    Object.assign(arrow.style,{width:"0",height:"0",borderLeft:"6px solid transparent",borderRight:"6px solid transparent",borderBottom:"12px solid white"});
    el.appendChild(arrow);
    const marker=new Marker({element:el,anchor:"center",rotationAlignment:"map",pitchAlignment:"viewport"}).setLngLat(lngLat(point)).addTo(map);
    owner={map,marker,arrow};vehicleRef.current=owner;
   }
   const heading=typeof point.heading==="number"&&Number.isFinite(point.heading)&&point.heading>=0?point.heading:null;
   owner.arrow.style.visibility=heading===null?"hidden":"visible";
   // The HTML marker owns the vehicle symbol after successful mounting; avoid overlapping vector arrows.
   map.setFilter("apois-driver-heading",["==",["get","kind"],"__none__"]);
   map.setFilter("apois-map-points",["!=",["get","kind"],"driver"]);
   owner.marker.getElement().style.background=point.online===false?"#64748B":"#244C83";
   owner.marker.setLngLat(lngLat(point)).setRotation(heading??0);
  }).catch(()=>{ /* GeoJSON circle remains available as a fallback. */ });
  return()=>{live=false;};
 },[loaded,props.markers]);
 useEffect(()=>{
  const map=ref.current;if(!map||!loaded)return;
  if(props.isStatic){map.dragPan.disable();map.scrollZoom.disable();map.doubleClickZoom.disable();map.touchZoomRotate.disable();map.boxZoom.disable();map.keyboard.disable();}
  else{map.dragPan.enable();map.scrollZoom.enable();map.doubleClickZoom.enable();map.touchZoomRotate.enable();map.boxZoom.enable();map.keyboard.enable();}
  const rotate=perspective&&props.allowPerspective&&!props.selectionMode&&!props.isStatic;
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
