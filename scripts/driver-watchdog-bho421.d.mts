export type WatchId=number|string;
export type WatchConfig<T>={now:()=>number;open:(emit:(sample:T|null)=>void)=>Promise<WatchId>;close:(id:WatchId)=>Promise<void>;onFix:(sample:T|null)=>boolean;onInvalid:()=>void;enabled?:boolean};
export type WatchLease={start:()=>void;restart:()=>void;stop:()=>void;dispose:()=>void;tick:(visible:boolean)=>void;snapshot:()=>unknown};
export function createWatchdog<T>(config:WatchConfig<T>):WatchLease;
export function createSharedWatchdog<T>(config:WatchConfig<T>):WatchLease;
