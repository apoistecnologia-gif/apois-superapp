// Read-model identity only; authorization remains with the backend.
export type ReadScope={owner:string|null;epoch:number};
export const initialReadScope:ReadScope={owner:null,epoch:0};
export function observeReadOwner(previous:ReadScope,owner:string|null):ReadScope{
 if(previous.owner===owner)return previous;
 return {owner,epoch:previous.epoch+1};
}
export function retryReadScope(previous:ReadScope):ReadScope{
 return previous.owner?{...previous,epoch:previous.epoch+1}:previous;
}
export function rideReadKey(scope:ReadScope,rideId:string):string{
 return JSON.stringify([scope.owner,scope.epoch,rideId]);
}

// One ticket per page; invalidation abandons all late results from the old filter.
export function createHistoryPageGate(){
 let sequence=0;
 let active:number|null=null;
 return {
  start(){if(active!==null)return null;active=++sequence;return active;},
  current(ticket:number){return active===ticket;},
  finish(ticket:number){if(active!==ticket)return false;active=null;return true;},
  invalidate(){sequence++;active=null;},
 };
}
