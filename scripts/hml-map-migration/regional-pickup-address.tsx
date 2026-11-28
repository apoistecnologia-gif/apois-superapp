import React,{createContext,useContext,useState,useEffect,useCallback,useRef} from "react";
import {useLocation} from "@/hooks/use-location";
import {useAuth} from "@/hooks/use-auth";
import {geocodingService} from "@/services/geocoding/geocoding-service";
import {meters} from "@/lib/hml-regional-reverse-client";
import type {PickupAddress} from "@/types/geocoding";
interface PickupAddressContextType{
 address:string|null;pickupLabel:string|null;pickupShortLabel:string|null;pickupPlaceId:string|null;
 isLoading:boolean;status:string;error:string|null;refreshAddress:()=>Promise<void>;
}
const Context=createContext<PickupAddressContextType|undefined>(undefined);
type Point={lat:number;lng:number};
type Known={owner:string;point:Point;address:PickupAddress};
const maxMove=25;
export const PickupAddressProvider:React.FC<{children:React.ReactNode}>=({children})=>{
 const {location}=useLocation(),{user}=useAuth();
 const owner=user?.id??null,point=location&&Number.isFinite(location.latitude)&&Number.isFinite(location.longitude)?{lat:location.latitude,lng:location.longitude}:null;
 const latest=useRef({owner,point});latest.current={owner,point};
 const [known,setKnown]=useState<Known|null>(null),knownRef=useRef<Known|null>(null);
 const [status,setStatus]=useState("idle"),[error,setError]=useState<string|null>(null),[isLoading,setLoading]=useState(false);
 const epoch=useRef(0),active=useRef<{controller:AbortController;owner:string;point:Point}|null>(null);
 const last=useRef<{owner:string;point:Point;at:number}|null>(null);
 const refresh=useCallback(async(force=false)=>{
  const start=latest.current;
  if(!start.owner||!start.point)return;
  const prior=knownRef.current;
  if(!force&&prior?.owner===start.owner&&meters(prior.point,start.point)<maxMove&&Date.now()-prior.address.timestamp<120000)return;
  const busy=active.current;
  if(busy){if(busy.owner===start.owner&&meters(busy.point,start.point)<maxMove)return;busy.controller.abort();active.current=null;}
  const attempted=last.current,now=Date.now();
  if(!force&&attempted?.owner===start.owner&&(now-attempted.at<20000||meters(attempted.point,start.point)<maxMove&&now-attempted.at<60000))return;
  last.current={owner:start.owner,point:start.point,at:now};
  const controller=new AbortController(),id=++epoch.current;active.current={controller,owner:start.owner,point:start.point};
  const live=()=>!controller.signal.aborted&&id===epoch.current&&latest.current.owner===start.owner&&latest.current.point!==null&&meters(latest.current.point,start.point!)<maxMove;
  setLoading(true);setStatus("identifying");setError(null);
  try{
   const result=await geocodingService.resolvePickupAddress(start.point,controller.signal,start.owner);
   if(!live())return;
   const next={owner:start.owner,point:start.point,address:result};knownRef.current=next;setKnown(next);setStatus("approximate");
  }catch(e){if(!live())return;knownRef.current=null;setKnown(null);setStatus("error");setError(geocodingService.normalizeError(e instanceof Error?e.message:"geocode_unknown").message);}
  finally{if(id===epoch.current){active.current=null;setLoading(false);}}
 },[]);
 useEffect(()=>{epoch.current++;active.current?.controller.abort();active.current=null;knownRef.current=null;last.current=null;setKnown(null);setError(null);setStatus("idle");setLoading(false);void refresh();return()=>{epoch.current++;active.current?.controller.abort();active.current=null;};},[owner,refresh]);
 useEffect(()=>{if(!point){active.current?.controller.abort();return;}if(active.current&&meters(active.current.point,point)>=maxMove)active.current.controller.abort();void refresh();},[point?.lat,point?.lng,refresh]);
 useEffect(()=>{const timer=window.setInterval(()=>void refresh(),5000);return()=>window.clearInterval(timer);},[refresh]);
 const current=known&&point&&known.owner===owner&&meters(known.point,point)<maxMove&&Date.now()-known.address.timestamp<120000?known.address:null;
 return <Context.Provider value={{address:current?.address??null,pickupLabel:current?.label??null,pickupShortLabel:current?.shortLabel??null,pickupPlaceId:null,isLoading,status:current?"approximate":isLoading?"identifying":status==="approximate"?"idle":status,error,refreshAddress:()=>refresh(true)}}>{children}</Context.Provider>;
};
export const usePickupAddress=()=>{const c=useContext(Context);if(!c)throw Error("usePickupAddress must be used within PickupAddressProvider");return c;};
