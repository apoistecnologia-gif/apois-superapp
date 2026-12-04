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
 return {capture:()=>epoch,isCurrent:(value:number)=>value===epoch,invalidate:()=>{epoch+=1;}};
}
export const nativePushEpoch=createNativePushEpoch();
export function nativePushIntentMatches(intent:NativePushIntent|null,current:PushSessionScope|null,epoch:number):boolean{
 return Boolean(intent&&intent.epoch===epoch&&samePushScope(intent.scope,current));
}
