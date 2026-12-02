import {useEffect,useState} from "react";
import {Capacitor,registerPlugin} from "@capacitor/core";
const native=registerPlugin<{onlineClock(options:{userId:string}):Promise<{elapsedMs:number|null}>}>("DriverLocation");
export function useDriverOnlineClock(userId:string|null,online:boolean):string{
 const [sample,setSample]=useState<{owner:string;elapsedMs:number}|null>(null);
 useEffect(()=>{
  setSample(null);
  if(!userId||!online||!Capacitor.isNativePlatform()||Capacitor.getPlatform()!=="android")return;
  let alive=true,busy=false,timer:number|undefined;
  const tick=async()=>{
   if(!alive||busy)return;
   busy=true;
   try{
    const result=await native.onlineClock({userId});
    if(alive)setSample(typeof result.elapsedMs==="number"&&Number.isFinite(result.elapsedMs)&&result.elapsedMs>=0?{owner:userId,elapsedMs:result.elapsedMs}:null);
   }catch{if(alive)setSample(null);}
   finally{busy=false;if(alive)timer=window.setTimeout(tick,1000);}
  };
  const resume=()=>{if(document.visibilityState==="visible"){if(timer!==undefined)window.clearTimeout(timer);void tick();}};
  void tick();document.addEventListener("visibilitychange",resume);window.addEventListener("focus",resume);
  return()=>{alive=false;if(timer!==undefined)window.clearTimeout(timer);document.removeEventListener("visibilitychange",resume);window.removeEventListener("focus",resume);};
 },[userId,online]);
 if(!online)return "Offline";
 if(!sample||sample.owner!==userId)return "Aguardando";
 const seconds=Math.floor(sample.elapsedMs/1000);
 const pad=(n:number)=>String(n).padStart(2,"0");
 return pad(Math.floor(seconds/3600))+":"+pad(Math.floor(seconds/60)%60)+":"+pad(seconds%60);
}
