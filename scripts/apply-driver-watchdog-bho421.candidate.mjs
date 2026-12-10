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
  const bho421Controller=useRef<{scope:string;watch:ReturnType<typeof createSharedWatchdog<BHO421Sample>>}|null>(null);
  const bho422Scope=useRef<string|null>(userId);bho422Scope.current=userId;
  const bho422Mounted=useRef(true);
  const bho422AuthRevoked=useRef(false);
  const bho422Online=useRef(online);bho422Online.current=online;
  const stopDriverWatch=useCallback(()=>{bho421Controller.current?.watch.stop();},[]);
  bho422StopRef.current=stopDriverWatch;
  const startWatch=useCallback((forceRestart=false)=>{
    if(!bho422Mounted.current||bho422AuthRevoked.current||!userId||bho422Scope.current!==userId)return;
    if(bho421Controller.current?.scope!==userId){
      bho421Controller.current?.watch.dispose();bho421Controller.current=null;
      let lastWatchFixAt=0;
${apply}
      const watch=createSharedWatchdog<BHO421Sample>({
        now:Date.now,
        enabled:isNativeDriverAndroid(),
        open:async emit=>{
          if(isNativeDriverAndroid())return Geolocation.watchPosition({enableHighAccuracy:true,maximumAge:0,timeout:30000,interval:1000,minimumUpdateInterval:1000,enableLocationFallback:true},(p,error)=>emit(error||!p?.coords?null:p));
          return navigator.geolocation.watchPosition(p=>emit(p),()=>emit(null),{enableHighAccuracy:true,maximumAge:4000,timeout:15000});
        },
        close:async id=>{if(typeof id==="string")await Geolocation.clearWatch({id});else navigator.geolocation.clearWatch(id);},
        onInvalid:()=>{if(bho422Mounted.current&&bho422Scope.current===userId)recordRoadFix(null);},
        onFix:nativePosition=>{
          if(!bho422Mounted.current||bho422AuthRevoked.current||bho422Scope.current!==userId)return false;
          if(!nativePosition){recordRoadFix(null);return false;}
          const acceptWatchFix=(p:BHO421Sample)=>{
            if(!Number.isFinite(p.timestamp)||p.timestamp<=Math.max(lastWatchFixAt,roadFixRef.current?.at??0)||p.timestamp>Date.now()||Date.now()-p.timestamp>=15000||!isBrazilCoordinate(p.coords.latitude,p.coords.longitude))return false;
            lastWatchFixAt=p.timestamp;return true;
          };
          if(!acceptWatchFix(nativePosition))return false;
          recordRoadFix(nativePosition);applyCoords(nativePosition.coords);return true;
        }
      });
      bho421Controller.current={scope:userId,watch};
    }
    const current=bho421Controller.current?.watch;
    if(forceRestart)current?.restart();else current?.start();
  },[recordRoadFix,userId]);
  useEffect(()=>{
    bho422Mounted.current=true;bho422StopRef.current=stopDriverWatch;
    let authId:string|null=null;
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      if(!bho422Mounted.current)return;
      const next=session?.user.id??null;
      if(event==="SIGNED_OUT"||(authId!==null&&next!==authId&&next!==null)){
        bho422AuthRevoked.current=true;
        bho421Controller.current?.watch.dispose();bho421Controller.current=null;
        recordRoadFix(null);
      }
      if(next)authId=next;
    });
    const tick=()=>bho421Controller.current?.watch.tick(bho422Online.current&&!bho422AuthRevoked.current&&document.visibilityState==="visible");
    const timer=window.setInterval(tick,10000);
    document.addEventListener("visibilitychange",tick);
    return()=>{bho422Mounted.current=false;subscription.unsubscribe();window.clearInterval(timer);document.removeEventListener("visibilitychange",tick);bho421Controller.current?.watch.dispose();bho421Controller.current=null;bho422StopRef.current=null;};
  },[recordRoadFix,stopDriverWatch]);
  useEffect(()=>()=>{const current=bho421Controller.current;if(current?.scope===userId){current.watch.dispose();bho421Controller.current=null;}},[userId]);
`;
 let result=s.slice(0,a)+replacement+s.slice(end);
 for(const ref of refs)result=result.replace(ref,"");
 const once=(from,to,key)=>{guard(result.split(from).length===2,key);result=result.replace(from,()=>to);};
 const presence='  const setDesiredOnline = useCallback((value: boolean) => {';
 once(presence,'  const bho422StopRef=useRef<(()=>void)|null>(null);\n'+presence+'\n    if(!value)bho422StopRef.current?.();',"PRESENCE_STOP");
 const recoverStart=result.indexOf("  const recoverActiveRideGps = useCallback(async () => {");
 const recoverEnd=result.indexOf("  }, [userId,online,qa280Recovering,setDesiredOnline,startWatch]);",recoverStart);
 guard(recoverStart>=0&&recoverEnd>recoverStart,"MANUAL_RECOVERY_BOUNDS");
 const manual=result.slice(recoverStart,recoverEnd);
 guard(manual.includes("recordRoadFix(fix);")&&manual.includes("if (data?.is_online !== true)")&&manual.split("startWatch();").length===2,"MANUAL_RECOVERY_CONTRACT");
 result=result.slice(0,recoverStart)+manual.replace("startWatch();","startWatch(true);")+result.slice(recoverEnd);
 return 'import {createSharedWatchdog} from "@/lib/driver-watchdog-bho421.mjs";\n'+result;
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
