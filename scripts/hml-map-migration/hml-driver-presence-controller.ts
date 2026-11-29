import {supabase} from "@/integrations/supabase/client";
import {createHmlMobileTransport,HML_ORIGIN,uuid,exact} from "./hml-mobile-transport";
import {parseDriverProfile,hmlPresenceBlock} from "./hml-driver-read-contract";
import {startNativeDriverLocation,stopNativeDriverLocation,readHmlNativeGeneration,updateHmlNativeToken,isNativeAndroidDriverLocation} from "./driverNativeLocation";
import {confirmedOnline,confirmedOffline,pendingPresence,finalPresence,failedPresence,UNKNOWN,type PresenceStatus,type PresenceView} from "./hml-presence-state";
export type {PresenceView};
let view:PresenceView=UNKNOWN;
const listeners=new Set<()=>void>();
export const getHmlPresence=()=>view;
export function subscribeHmlPresence(cb:()=>void){listeners.add(cb);return()=>{listeners.delete(cb)};}
function report(next:PresenceView){view=next;for(const cb of listeners)cb();}
type Identity={subject:string;sessionId:string};
export function tokenIdentity(token:string):Identity|null{
 try{const s=token.split(".")[1];if(!s)return null;const payload=JSON.parse(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")));
 return uuid(payload.sub)&&uuid(payload.session_id)?{subject:payload.sub,sessionId:payload.session_id}:null;}catch{return null;}
}
const same=(a:Identity|null,b:Identity|null)=>!!a&&!!b&&a.subject===b.subject&&a.sessionId===b.sessionId;
async function current(){const {data,error}=await supabase.auth.getSession();if(error||!data.session)return null;const i=tokenIdentity(data.session.access_token);return i?.subject===data.session.user.id?{identity:i,session:data.session}:null;}
async function status(expected:Identity):Promise<PresenceStatus>{
 const send=createHmlMobileTransport({origin:HML_ORIGIN,session:async()=>{const c=await current();return c&&same(c.identity,expected)?c.session:null;}});
 const {status,body:b}=await send("driver",{action:"presence_status"});
 if(status!==200||!exact(b,["ok","generation","sequence","closed","owned","online"])||b.ok!==true||!(b.generation===null||uuid(b.generation))||!Number.isSafeInteger(b.sequence)||Number(b.sequence)<0||typeof b.closed!=="boolean"||typeof b.owned!=="boolean"||typeof b.online!=="boolean"||(b.closed&&b.online)||(b.generation===null&&(b.sequence!==0||!b.closed||b.owned||b.online)))throw Error("presence_status_unavailable");
 return {generation:b.generation,sequence:Number(b.sequence),closed:b.closed,owned:b.owned,online:b.online};
}
let owner:((desired:boolean)=>Promise<boolean>)|null=null;
export async function requestHmlPresence(desired:boolean):Promise<boolean>{
 if(!owner||import.meta.env.VITE_SUPABASE_URL!==HML_ORIGIN)return false;
 return owner(desired);
}
export async function requireHmlOffline(){if(!await requestHmlPresence(false))throw Error("Não foi possível confirmar o modo offline.");}
export function mountHmlPresence(){
 if(owner)throw Error("duplicate_hml_presence_owner");
 let disposed=false,epoch=0,identity:Identity|null=null,pending:Promise<boolean>|null=null,desired=false,monitoring=false;
 let queue:Promise<unknown>=Promise.resolve();
 let failures=0;
 const sleep=(ms:number)=>new Promise<void>(r=>window.setTimeout(r,ms));
 const live=(v:number)=>!disposed&&v===epoch;
 const clearRole=()=>{try{localStorage.removeItem("apois:hml:driver:online");if(localStorage.getItem("apois-parceiro:operational-role")==="motorista")localStorage.removeItem("apois-parceiro:operational-role");}catch{}};
 const setRole=()=>{try{localStorage.setItem("apois:hml:driver:online","1");localStorage.setItem("apois-parceiro:operational-role","motorista");}catch{}};
 // The host's operational-role guard must remain set until a server-confirmed OFFLINE.
 const stopped=async(v:number,who:Identity|null)=>{
  try{await stopNativeDriverLocation();}catch{}
  if(!who)return false;
  const until=Date.now()+20000;
  while(live(v)&&Date.now()<until){
   try{if(confirmedOffline(await status(who))&&live(v)){clearRole();report(finalPresence(false));return true;}}catch{}
   if(live(v))await sleep(1000);
  }
  if(live(v))report(failedPresence());
  return false;
 };
 const change=(want:boolean):Promise<boolean>=>{
  if(disposed)return Promise.resolve(false);
  if(pending&&want===desired)return pending;
  desired=want;const v=++epoch;report(pendingPresence(want));
  const work=queue.catch(()=>{}).then(async()=>{
   if(!live(v))return false;
   const c=await current();
   if(!live(v))return false;
   if(!c){await stopNativeDriverLocation().catch(()=>{});if(live(v))report(failedPresence());return false;}
   if(identity&&!same(identity,c.identity)){
    // No mutation is sent with the next account's token by the old writer.
    await stopNativeDriverLocation().catch(()=>{});
    identity=null;if(live(v))report(failedPresence());return false;
   }
   identity=c.identity;
   if(!want){const ok=await stopped(v,c.identity);if(ok)identity=null;return ok;}
   try{
    if(!isNativeAndroidDriverLocation())throw Error("native_required");
    const request=createHmlMobileTransport({origin:HML_ORIGIN,session:async()=>{const x=await current();return x&&same(x.identity,c.identity)?x.session:null;}});
    const profile=await request("driver",{action:"profile"});
    if(!live(v)||hmlPresenceBlock(parseDriverProfile(profile.status,profile.body,c.identity.subject)))throw Error("hml_presence_not_authorized");
    const prior=await status(c.identity);
    if(!live(v))return false;
    if(!prior.closed&&prior.generation!==null&&!prior.owned)throw Error("foreign_presence");
    setRole(); // prevents a shell/account switch during unresolved start.
    if(!confirmedOnline(prior,await readHmlNativeGeneration())){
     if(!live(v)||!await startNativeDriverLocation(true,c.identity.subject,c.identity.sessionId))throw Error("native_start_unconfirmed");
    }
    const until=Date.now()+25000;
    while(live(v)&&Date.now()<until){
     try{const generation=await readHmlNativeGeneration(),s=await status(c.identity);
      if(!live(v))return false;
      if(confirmedOnline(s,generation)){failures=0;report(finalPresence(true));return true;}
     }catch{}
     if(live(v))await sleep(1000);
    }
    throw Error("presence_unconfirmed");
   }catch{
    if(live(v)){desired=false;await stopped(v,c.identity);if(live(v))report(failedPresence());}
    return false;
   }
  }).catch(()=>{if(live(v)){desired=false;report(failedPresence());}return false;});
  queue=work;pending=work;void work.finally(()=>{if(pending===work)pending=null;});return work;
 };
 owner=change;
 // Never start a writer from persisted availability. Stop an orphaned local service.
 queue=stopNativeDriverLocation().catch(()=>{});
 const invalidate=()=>{
  epoch++;desired=false;pending=null;identity=null;report(UNKNOWN);
  queue=queue.catch(()=>{}).then(()=>stopNativeDriverLocation()).catch(()=>{});
 };
 const {data:sub}=supabase.auth.onAuthStateChange((event,session)=>{
  // Auth callback is synchronous: do not call SDK methods under its lock.
  if(event==="SIGNED_OUT"||!session){invalidate();return;}
  const next=tokenIdentity(session.access_token);
  if(identity&&!same(identity,next)){invalidate();return;}
  if(event==="TOKEN_REFRESHED"&&desired&&identity&&same(identity,next)){
   const v=epoch;void queue.catch(()=>{}).then(async()=>{if(live(v)&&desired)await updateHmlNativeToken(session.access_token);}).catch(()=>{if(live(v))void change(false);});
  }
 });
 const poll=async()=>{
  if(disposed||monitoring||pending||!desired||!identity)return;
  const v=epoch,who=identity;monitoring=true;
  try{const s=await status(who),generation=await readHmlNativeGeneration();
   if(!live(v))return;
   if(confirmedOnline(s,generation)){failures=0;report(finalPresence(true));}
   else throw Error("presence_lost");
  }catch{if(live(v)){failures++;report(failedPresence());if(failures>=2)void change(false);}}
  finally{monitoring=false;}
 };
 const timer=window.setInterval(()=>void poll(),4000);
 return()=>{disposed=true;epoch++;owner=null;window.clearInterval(timer);sub.subscription.unsubscribe();report(UNKNOWN);void queue.catch(()=>{}).then(()=>stopNativeDriverLocation()).catch(()=>{});};
}
