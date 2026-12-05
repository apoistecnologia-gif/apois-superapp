import {useLayoutEffect,useRef} from "react";
import {supabase} from "@/integrations/supabase/client";
// Defense in depth for owner-bound driver forms; backend authorization remains required.
export function useDriverFormFence(owner?:string){
 const mounted=useRef(false),sending=useRef(false);
 useLayoutEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 return {
  active:()=>mounted.current,
  begin:()=>{if(!mounted.current||sending.current)return false;sending.current=true;return true;},
  end:()=>{sending.current=false;},
  verify:async()=>{
   if(!mounted.current)return false;
   if(!owner)return true;
   const {data,error}=await supabase.auth.getUser();
   if(!mounted.current||error||data.user?.id!==owner)return false;
   const local=await supabase.auth.getSession();
   return mounted.current&&!local.error&&local.data.session?.user.id===owner;
  },
 };
}
