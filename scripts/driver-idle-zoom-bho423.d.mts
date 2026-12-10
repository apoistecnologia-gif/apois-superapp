type IdleZoomMemory={save:(scope:string|null,zoom:number,now:number)=>boolean;read:(scope:string|null,now:number)=>number;clear:()=>void};
export function createIdleZoomMemory():IdleZoomMemory;
export const idleZoomMemory:IdleZoomMemory;
