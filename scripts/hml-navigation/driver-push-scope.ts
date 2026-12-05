// Local token ownership is an additional client guard, not backend authorization.
export type PushSessionScope={userId:string;accessToken:string};
export function pushScope(session:{user?:{id?:string};access_token?:string}|null|undefined):PushSessionScope|null{
 return session?.user?.id&&session.access_token?{userId:session.user.id,accessToken:session.access_token}:null;
}
export function samePushScope(a:PushSessionScope|null,b:PushSessionScope|null):boolean{
 return Boolean(a&&b&&a.userId===b.userId&&a.accessToken===b.accessToken);
}
export function mayTouchToken(owner:unknown,scope:PushSessionScope|null):boolean{
 return typeof owner==="string"&&owner.length>0&&owner===scope?.userId;
}

export type RememberedPushToken={token:string;owner:string|null;platform:string};
export function sameRememberedToken(a:RememberedPushToken|null,b:RememberedPushToken|null):boolean{
 return Boolean(a&&b&&a.token===b.token&&a.owner===b.owner&&a.platform===b.platform);
}
export function deniedOwnedToken(cached:RememberedPushToken|null,scope:PushSessionScope|null,platform:string,explicitToken:string):string{
 if(!cached||!mayTouchToken(cached.owner,scope)||cached.platform!==platform)return "";
 return !explicitToken||explicitToken===cached.token?cached.token:"";
}

export type NativePushIntent={scope:PushSessionScope;epoch:number};
export function createNativePushEpoch(){
 let epoch=0;
 let suspended=false;
 return {capture:()=>epoch,isCurrent:(value:number)=>!suspended&&value===epoch,invalidate:()=>{epoch+=1;},suspend:()=>{suspended=true;epoch+=1;},resume:()=>{suspended=false;epoch+=1;}};

}
export const nativePushEpoch=createNativePushEpoch();
export function nativePushIntentMatches(intent:NativePushIntent|null,current:PushSessionScope|null,epoch:number):boolean{
 return Boolean(intent&&intent.epoch===epoch&&samePushScope(intent.scope,current));
}

type ActiveTokenRow={id:string;token:string};
type ActiveTokenPage={rows:ActiveTokenRow[];count:number|null};
// Collect a complete, stable-count snapshot before making any revocation RPC.
export async function collectActiveTokens(read:(from:number,to:number)=>Promise<ActiveTokenPage>,pageSize=100,maxRows=10000):Promise<string[]>{
 if(!Number.isInteger(pageSize)||pageSize<=0||pageSize>1000||!Number.isInteger(maxRows)||maxRows<0)throw Error("notification_tokens_invalid_limit");
 const ids=new Set<string>(),tokens=new Set<string>();let expected:number|null=null;
 for(let offset=0;;offset+=pageSize){
  const {rows,count}=await read(offset,offset+pageSize-1);
  if(count===null||!Number.isInteger(count)||count<0||count>maxRows||(expected!==null&&count!==expected))throw Error("notification_tokens_incomplete");
  expected=count;
  const wanted=Math.min(pageSize,count-offset);
  if(wanted<0||rows.length!==wanted)throw Error("notification_tokens_incomplete");
  for(const row of rows){
   if(!row.id||!row.token||ids.has(row.id)||tokens.has(row.token))throw Error("notification_tokens_incomplete");
   ids.add(row.id);tokens.add(row.token);
  }
  if(ids.size===count)return [...tokens];
 }
}
export async function boundedRevocation(revoke:(signal:AbortSignal)=>Promise<void>,ms=3000):Promise<"confirmed"|"unconfirmed">{
 let timer:ReturnType<typeof setTimeout>|undefined;
 const controller=new AbortController();
 try{
  return await Promise.race([
   Promise.resolve().then(()=>revoke(controller.signal)).then(()=>"confirmed" as const,()=>"unconfirmed" as const),
   new Promise<"unconfirmed">(resolve=>{timer=setTimeout(()=>{controller.abort();resolve("unconfirmed");},ms);})
  ]);
 }finally{if(timer!==undefined)clearTimeout(timer);}
}

export function ownedDeviceRevocationPlan(cached:RememberedPushToken|null,scope:PushSessionScope|null,platform:string,deviceId:string){
 return {deviceId:scope&&deviceId?deviceId:null,cachedToken:cached&&cached.platform===platform&&mayTouchToken(cached.owner,scope)?cached.token:null};
}
