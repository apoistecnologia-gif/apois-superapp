export const pendingMessage:string;
export const storageMessage:string;
export function registrationJournal(storage:Pick<Storage,"getItem"|"setItem"|"removeItem">,accountId:string):{
 assertClear():void;
 begin(attempt:string):void;
 assertOwned(attempt:string):void;
 finish(attempt:string):boolean;
};
