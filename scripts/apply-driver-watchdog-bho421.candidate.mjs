// BHO421 source candidate; apply only after BHO414 tracking; not yet integrated.
import {readFileSync,writeFileSync,realpathSync,lstatSync,existsSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
export function patchWatchdog(s){
 const guard=(v,k)=>{if(!v)throw Error("BHO421_"+k)};
 guard(s.includes("APOIS_BHO401_TRACKING")&&s.includes("APOIS_DRIVER_QA219_NATIVE_WATCH_RESTART_V1"),"BASE");
 guard(!s.includes("APOIS_BHO421_WATCHDOG"),"REPEATED");
 const a=s.indexOf("  const stopDriverWatch = useCallback(() => {"),b=s.indexOf("  const startWatch = useCallback(() => {",a),e=s.indexOf("  }, []);",b);
 guard(a>=0&&b>a&&e>b,"BOUNDS");
 const end=e+"  }, []);".length, region=s.slice(a,end);
 for(const token of ["Geolocation.clearWatch({ id })","Geolocation.watchPosition(","navigator.geolocation.watchPosition(","acceptWatchFix(nativePosition)","acceptWatchFix(webPosition)","p.timestamp<=Math.max(lastWatchFixAt,roadFixRef.current?.at??0)","recordRoadFix(null)","const applyCoords = (coords:"])guard(region.includes(token),"CONTRACT");
 const refNames=["watchIdRef","watchStartingRef","watchStopRequestedRef","watchRestartRequestedRef"];
 let outside=s.slice(0,a)+s.slice(end);
 for(const name of refNames){
  const re=new RegExp("^  const "+name+" = useRef[^\\n]+;\\n","m");
  guard(re.test(outside),"REF_DECL");
  outside=outside.replace(re,"");
  guard(!new RegExp("\\b"+name+"\\b").test(outside),"REF_EXTERNAL");
 }
 const refs=refNames.map(name=>s.match(new RegExp("^  const "+name+" = useRef[^\\n]+;\\n","m"))[0]);
 const applyStart=region.indexOf("    const applyCoords = (coords:");
 const applyEnd=region.indexOf("    if (isNativeDriverAndroid()) {",applyStart);
 guard(applyEnd>applyStart,"APPLY_COORDS");
 let apply=region.slice(applyStart,applyEnd);
 guard(apply.includes("setPosition("),"POSITION");
 apply=apply.replace("      if (watchStopRequestedRef.current) return;\n","");
 guard(!/watchStopRequestedRef|watchStartingRef|watchIdRef/.test(apply),"APPLY_SCOPE");
 const replacement=`  // APOIS_BHO421_WATCHDOG — preserve measured fixes, serialize close/open.
  type BHO421Sample={timestamp:number;coords:{latitude:number;longitude:number;accuracy:number;heading?:number|null;speed?:number|null}};
  const bho421Controller=useRef<ReturnType<typeof createWatchdog<BHO421Sample>>|null>(null);
  const stopDriverWatch=useCallback(()=>{bho421Controller.current?.stop();},[]);
  const startWatch=useCallback(()=>{
    if(!bho421Controller.current){
      let lastWatchFixAt=0;
${apply}
      bho421Controller.current=createWatchdog<BHO421Sample>({
        now:Date.now,
        enabled:isNativeDriverAndroid(),
        open:async emit=>{
          if(isNativeDriverAndroid())return Geolocation.watchPosition({enableHighAccuracy:true,maximumAge:0,timeout:30000,interval:1000,minimumUpdateInterval:1000,enableLocationFallback:true},(p,error)=>emit(error||!p?.coords?null:p));
          return navigator.geolocation.watchPosition(p=>emit(p),()=>emit(null),{enableHighAccuracy:true,maximumAge:4000,timeout:15000});
        },
        close:async id=>{if(typeof id==="string")await Geolocation.clearWatch({id});else navigator.geolocation.clearWatch(id);},
        onInvalid:()=>recordRoadFix(null),
        onFix:p=>{
          if(!p){recordRoadFix(null);return false;}
          if(!Number.isFinite(p.timestamp)||p.timestamp<=Math.max(lastWatchFixAt,roadFixRef.current?.at??0)||p.timestamp>Date.now()||Date.now()-p.timestamp>=15000||!isBrazilCoordinate(p.coords.latitude,p.coords.longitude))return false;
          lastWatchFixAt=p.timestamp;recordRoadFix(p);applyCoords(p.coords);return true;
        }
      });
    }
    bho421Controller.current.start();
  },[recordRoadFix]);
  useEffect(()=>{
    const tick=()=>bho421Controller.current?.tick(document.visibilityState==="visible");
    const timer=window.setInterval(tick,10000);
    document.addEventListener("visibilitychange",tick);
    return()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",tick);bho421Controller.current?.stop();};
  },[]);
`;
 let result=s.slice(0,a)+replacement+s.slice(end);
 for(const ref of refs)result=result.replace(ref,"");
 return 'import {createWatchdog} from "@/lib/driver-watchdog-bho421.mjs";\n'+result;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
 if(!root.replaceAll('\\','/').endsWith('/.work/partner-motorista'))throw Error('BHO421_WORKSPACE');
 const route=join(root,'src/routes/motorista.app.tsx'),st=lstatSync(route);
 if(!st.isFile()||st.isSymbolicLink()||!realpathSync(route).startsWith(root+'/')||st.size>4*1024*1024)throw Error('BHO421_INPUT');
 const names=['driver-watchdog-bho421.mjs','driver-watchdog-bho421.d.mts'];
 const targets=names.map(n=>join(root,'src/lib',n));
 if(targets.some(p=>existsSync(p)))throw Error('BHO421_DUPLICATE');
 const result=patchWatchdog(readFileSync(route,'utf8'));
 for(let i=0;i<names.length;i++)writeFileSync(targets[i],readFileSync(join(here,names[i]),'utf8'),{flag:'wx'});
 writeFileSync(route,result);console.log('BHO421_WATCHDOG_CANDIDATE_APPLIED_NO_APK');
}
