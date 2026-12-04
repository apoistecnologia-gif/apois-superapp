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
