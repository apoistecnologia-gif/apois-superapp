// BHO401 isolated source candidate; no release or native background service changes.
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const oldOptions="void Geolocation.watchPosition(\n        { enableHighAccuracy: true, maximumAge: 4000, timeout: 15000 },";
const newOptions="void Geolocation.watchPosition(\n        { enableHighAccuracy: true, maximumAge: 0, timeout: 30000, interval: 1000, minimumUpdateInterval: 1000, enableLocationFallback: true },";
const native="if (nativePosition?.coords&&!watchStopRequestedRef.current) { recordRoadFix(nativePosition); applyCoords(nativePosition.coords); }";
const web="(webPosition) => { if (!watchStopRequestedRef.current) { recordRoadFix(webPosition); applyCoords(webPosition.coords); } }";
const start="    const applyCoords = (coords: {";
const marker="  const regionalDriverMarkers=useMemo(()=>{";
const heading="      const heading=normalizeHeading(position?.heading);";
const deps="  },[position,online,showDemandZones,demandZones,active,roadGuidance,offerMapKey,driverCategory,navigationProfile]);";
export const course=(prev,scope,fix,speed,now)=>{
 if(!scope)return null;
 const old=prev?.scope===scope?prev:null;
 if(!fix||!Number.isFinite(now)||!Number.isFinite(fix.at)||fix.at<=0||now<fix.at||now-fix.at>=15000||!Number.isFinite(fix.accuracy)||fix.accuracy<0||fix.accuracy>35||!Number.isFinite(fix.lat)||!Number.isFinite(fix.lng)||Math.abs(fix.lat)>90||Math.abs(fix.lng)>180)return old;
 if(old&&fix.at<=old.seen)return old;
 if(!old||fix.at-old.anchor.at>30000)return {scope,anchor:fix,seen:fix.at,heading:old?.heading??null};
 const a=old.anchor,b=fix,rad=Math.PI/180,dlat=(b.lat-a.lat)*rad,dlng=(b.lng-a.lng)*rad;
 const y=dlng*Math.cos((a.lat+b.lat)*rad/2),x=dlat;
 const meters=Math.hypot(x,y)*6371000,seconds=(b.at-a.at)/1000;
 const known=typeof speed==="number"&&Number.isFinite(speed)&&speed>=0;
 const threshold=known?Math.max(8,Math.min(25,(a.accuracy+b.accuracy)/2)):Math.max(12,a.accuracy+b.accuracy);
 if(known&&speed<1.4)return {scope,anchor:fix,seen:fix.at,heading:old.heading};
 if(meters<threshold||meters/seconds<1.4)return {...old,seen:fix.at};
 if(meters/seconds>75)return {scope,anchor:fix,seen:fix.at,heading:old.heading};
 const bearing=Math.atan2(Math.sin(dlng)*Math.cos(b.lat*rad),Math.cos(a.lat*rad)*Math.sin(b.lat*rad)-Math.sin(a.lat*rad)*Math.cos(b.lat*rad)*Math.cos(dlng))/rad;
 return {scope,anchor:fix,seen:fix.at,heading:(bearing+360)%360};
};
export function patchTracking(source){
 if(typeof source!=="string"||source.length>4*1024*1024||source.includes("APOIS_BHO401_TRACKING"))throw Error("invalid source");
 const required=['const roadFixIsCurrent:','const roadFixRef=useRef<RoadFix|null>(null);','if(!watchStopRequestedRef.current)recordRoadFix(null);','completeDriverWithIntent','const displayPosition=roadGuidance?.projectedPosition??position;'];
 for(const token of required)if(!source.includes(token))throw Error("missing boundary "+token);
 let out=source;
 const exact=(a,b)=>{if(out.split(a).length!==2)throw Error("BHO401 anchor drift: "+a);out=out.replace(a,()=>b);};
 exact(oldOptions,newOptions);
 exact(start,'    let lastWatchFixAt=0;\n    const acceptWatchFix=(p:{timestamp:number;coords:{latitude:number;longitude:number}})=>{\n      if(!Number.isFinite(p.timestamp)||p.timestamp<=lastWatchFixAt||p.timestamp>Date.now()||Date.now()-p.timestamp>=15000||!isBrazilCoordinate(p.coords.latitude,p.coords.longitude))return false;\n      lastWatchFixAt=p.timestamp;return true;\n    };\n'+start);
 exact(native,native.replace('!watchStopRequestedRef.current','!watchStopRequestedRef.current&&acceptWatchFix(nativePosition)'));
 exact(web,web.replace('!watchStopRequestedRef.current','!watchStopRequestedRef.current&&acceptWatchFix(webPosition)'));
 const hook=[
 '  type BHO401Course={scope:string;anchor:RoadFix;seen:number;heading:number|null};',
 '  const updateBho401Course:(prev:BHO401Course|null,scope:string|null,fix:RoadFix|null,speed:number|null|undefined,now:number)=>BHO401Course|null='+course.toString()+';',
 '  const [bho401Course,setBho401Course]=useState<BHO401Course|null>(null);',
 '  useEffect(()=>{setBho401Course(prev=>updateBho401Course(prev,userId??null,roadFixIsCurrent(position,roadFix,Date.now())?roadFix:null,position?.speed,Date.now()));},[userId,roadFix,position]);',
 '  const bho401Heading=bho401Course?.scope===userId?bho401Course.heading:null;',
 marker].join('\n');
 exact(marker,hook);
 exact(heading,'      const heading=bho401Heading;');
 exact(deps,deps.replace('navigationProfile]','navigationProfile,bho401Heading]'));
 return "// APOIS_BHO401_TRACKING — real GPS cadence, monotonic watch samples and measured marker course only.\n"+out;
}
function tests(){
 const assert=(b,m)=>{if(!b)throw Error(m)};
 let n=0;const t=(m,fn)=>{fn();n++;};
 const f=(lat,lng,at,accuracy=3)=>({lat,lng,at,accuracy});
 const a=f(-7,-41,1000),north=f(-6.9998,-41,3000),south=f(-7.0002,-41,5000),east=f(-7,-40.9998,3000);
 const init=course(null,"a",a,5,1000);
 t("initial course unknown",()=>assert(init.heading===null,"initial"));
 t("north",()=>assert(course(init,"a",north,10,3000).heading<1,"north"));
 t("south reversal",()=>{const p=course(init,"a",north,10,3000);assert(Math.abs(course(p,"a",south,12,5000).heading-180)<1,"south");});
 t("east",()=>assert(Math.abs(course(init,"a",east,10,3000).heading-90)<1,"east"));
 t("stationary retains last direction",()=>{const p=course(init,"a",north,10,3000);assert(course(p,"a",f(-6.9997,-41.0001,4000),0,4000).heading===p.heading,"stopped");});
 t("duplicate and older fix ignored",()=>assert(course(init,"a",a,5,1000)===init&&course(init,"a",f(-7,-41,900),5,1000)===init,"old"));
 t("invalid accuracy",()=>assert(course(init,"a",f(-6.9998,-41,3000,99),5,3000)===init,"accuracy"));
 t("stale fix",()=>assert(course(init,"a",north,5,19000)===init,"stale"));
 t("new account no inherited course",()=>assert(course(init,"b",north,5,3000).heading===null,"scope"));
 t("logout clears",()=>assert(course(init,null,north,5,3000)===null,"logout"));
 t("unknown speed from displacement",()=>assert(course(init,"a",north,null,3000).heading!==null,"unknown speed"));
 t("implausible jump rejected",()=>assert(course(init,"a",f(-6,-41,2000),5,2000).heading===null,"jump"));
 const fixture=[oldOptions,start,native,web,marker,heading,deps,'const roadFixIsCurrent:','const roadFixRef=useRef<RoadFix|null>(null);','if(!watchStopRequestedRef.current)recordRoadFix(null);','completeDriverWithIntent','const displayPosition=roadGuidance?.projectedPosition??position;'].join("\n");
 const result=patchTracking(fixture);
 t("native cadence explicit",()=>assert(result.includes(newOptions),"cadence"));
 t("both watch callbacks guarded",()=>assert(result.includes("acceptWatchFix(nativePosition)")&&result.includes("acceptWatchFix(webPosition)"),"order"));
 t("marker uses measured course only",()=>assert(result.includes("const heading=bho401Heading;")&&result.includes("navigationProfile,bho401Heading]"),"marker"));
 t("raw position and server boundary untouched",()=>assert(result.includes("const displayPosition=roadGuidance?.projectedPosition??position;")&&result.includes("completeDriverWithIntent"),"authority"));
 t("duplicate patch rejected",()=>{let rejected=false;try{patchTracking(result)}catch{rejected=true}assert(rejected,"duplicate");});
 t("missing anchor rejected",()=>{let rejected=false;try{patchTracking(fixture.replace(oldOptions,""))}catch{rejected=true}assert(rejected,"missing");});
 return n;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv[2]==="--self-test"){console.log("BHO401_TRACKING_"+tests()+"_TESTS_OK_NO_INTEGRATION");}
 else{
 const root=realpathSync(process.argv[2]);if(!root.replaceAll("\\","/").endsWith("/.work/partner-motorista"))throw Error("disposable Motorista only");
 const p=join(root,"src/routes/motorista.app.tsx"),st=lstatSync(p);if(!st.isFile()||st.isSymbolicLink()||st.size>4*1024*1024||!realpathSync(p).startsWith(root+"/"))throw Error("unsafe input");
 writeFileSync(p,patchTracking(readFileSync(p,"utf8")));
 console.log("BHO401_TRACKING_OVERLAY_APPLIED_NO_EMISSION");
 }
}
