// Driver only: preserve existing Supabase storage key and security boundaries.
// Never restore a missing record (explicit logout, cleared data, account removal).
type Claims={sub:string;session_id:string;iss:string;exp:number};
function claims(token:unknown):Claims|null{
 if(typeof token!=="string"||token.length>8192)return null;
 try{
  const p=token.split(".");if(p.length!==3)return null;
  const raw=p[1]!.replace(/-/g,"+").replace(/_/g,"/");
  const x=JSON.parse(atob(raw.padEnd(Math.ceil(raw.length/4)*4,"=")));
  if(typeof x.sub!=="string"||typeof x.session_id!=="string"||typeof x.iss!=="string"||!Number.isSafeInteger(x.exp))return null;
  return x;
 }catch{return null;}
}
type NativePair={accessToken?:string;refreshToken?:string};
export function reconcileDriverSession(raw:string|null,native:NativePair|null,issuer:string,now=Date.now()):string|null{
 if(!raw||!native?.accessToken||!native.refreshToken||native.refreshToken.length>8192)return raw;
 try{
  const local=JSON.parse(raw),a=claims(local.access_token),b=claims(native.accessToken);
  if(!a||!b||local.user?.id!==a.sub||a.sub!==b.sub||a.session_id!==b.session_id||a.iss!==issuer||b.iss!==issuer||b.exp<=a.exp||b.exp*1000<=now+30000)return raw;
  // The SDK will use the same existing session identity; the server still validates the token.
  return JSON.stringify({...local,access_token:native.accessToken,refresh_token:native.refreshToken,expires_at:b.exp,expires_in:Math.floor((b.exp*1000-now)/1000)});
 }catch{return raw;}
}
type StoragePort={getItem:(key:string)=>string|null;setItem:(key:string,value:string)=>void;removeItem:(key:string)=>void};
export function driverSessionStorage(storage:StoragePort,key:string,issuer:string,readNative:()=>Promise<NativePair|null>){
 let pending:Promise<string|null>|null=null;
 return {
  async getItem(name:string){
   const raw=storage.getItem(name);
   if(name!==key||!raw)return raw;
   if(!pending){
    const task=(async()=>{
     let timer:ReturnType<typeof setTimeout>|undefined;
     try{
      const native=await Promise.race([readNative().catch(()=>null),new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),900);})]);
      // A logout/account change during the asynchronous read wins.
      const current=storage.getItem(name);
      if(current!==raw)return current;
      const next=reconcileDriverSession(current,native,issuer);
      if(next!==current&&next!==null)storage.setItem(name,next);
      return next;
     }finally{if(timer)clearTimeout(timer);}
    })();
    pending=task;
    void task.then(()=>{if(pending===task)pending=null;},()=>{if(pending===task)pending=null;});
   }
   return pending;
  },
  setItem:(name:string,value:string)=>storage.setItem(name,value),
  removeItem:(name:string)=>storage.removeItem(name)
 };
}
export async function resolveDriverUser<T>(auth:{getUser:()=>Promise<{data:{user:T|null};error:unknown}>;getSession:()=>Promise<{data:{session:unknown};error:unknown}>},wait=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms))){
 for(let i=0;i<3;i++){
  try{
   const result=await auth.getUser();
   if(!result.error&&result.data.user)return {state:"authenticated" as const,user:result.data.user};
   const session=await auth.getSession();
   if(!session.error&&!session.data.session)return {state:"signed_out" as const};
  }catch{/* transport failure is not logout */}
  if(i<2)await wait(500*(i+1));
 }
 return {state:"unavailable" as const};
}

// A temporary bootstrap failure may be retried on reconnect/foreground.
// Successful or disposed bootstraps never run again; no overlapping calls.
export function createDriverRecoveryLoop(attempt:(isCurrent:()=>boolean)=>Promise<boolean>){
 let disposed=false,inFlight=false,completed=false;
 return {
  async retry(){
   if(disposed||inFlight||completed)return;
   inFlight=true;
   try{const done=await attempt(()=>!disposed);if(!disposed)completed=done;}
   catch{/* Leave incomplete so the next foreground/reconnect can retry. */}
   finally{inFlight=false;}
  },
  dispose(){disposed=true;}
 };
}
