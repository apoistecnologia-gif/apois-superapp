export type WatchId=number|string;
export function createWatchdog<T>(config:{now:()=>number;open:(emit:(sample:T|null)=>void)=>Promise<WatchId>;close:(id:WatchId)=>Promise<void>;onFix:(sample:T|null)=>boolean;onInvalid:()=>void;enabled?:boolean}):{start:()=>void;stop:()=>void;tick:(visible:boolean)=>void;snapshot:()=>unknown};
