// Pure HML presence interpretation. ONLINE is never inferred from a start ACK.
export type PresenceStatus={generation:string|null;sequence:number;closed:boolean;owned:boolean;online:boolean};
export type PresenceView={online:boolean;pending:boolean;known:boolean;desired:boolean;failed:boolean};
export const UNKNOWN:PresenceView={online:false,pending:false,known:false,desired:false,failed:false};
export function confirmedOnline(s:PresenceStatus,generation:string|null):boolean{
 return generation!==null&&s.generation===generation&&s.owned&&!s.closed&&s.online;
}
export function confirmedOffline(s:PresenceStatus):boolean{
 return !s.online&&(s.closed||s.generation===null);
}
export function pendingPresence(desired:boolean):PresenceView{return {online:false,pending:true,known:false,desired,failed:false};}
export function finalPresence(online:boolean):PresenceView{return {online,pending:false,known:true,desired:online,failed:false};}
export function failedPresence():PresenceView{return {...UNKNOWN,failed:true};}
