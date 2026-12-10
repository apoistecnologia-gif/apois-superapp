// BHO422: one foreground watch lease registry per JS realm. No GPS sample or identity persisted.
export function createWatchRegistry({now=Date.now,schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}){
 let active=null,slot=null,busy=false,serial=0,newest=0,retryAt=0,cleanupTimer=null,cleanupTries=0;
 const clearTimer=()=>{if(cleanupTimer!==null){cancel(cleanupTimer);cleanupTimer=null;}};
 const invalidate=l=>{l.generation++;if(l.config)l.config.onInvalid();};
 const cleanupLater=()=>{
  if(active||!slot||cleanupTimer!==null||cleanupTries>=3)return;
  cleanupTries++;
  cleanupTimer=schedule(()=>{cleanupTimer=null;void pump();},Math.max(0,retryAt-now()));
 };
 const pump=async()=>{
  if(busy||now()<retryAt)return;
  if(slot&&(!active||slot.lease!==active||slot.generation!==active.generation)){
   busy=true;
   try{await slot.close(slot.id);slot=null;retryAt=0;cleanupTries=0;clearTimer();}
   catch{retryAt=now()+60000;cleanupLater();return;}
   finally{busy=false;}
   if(active)await pump();
   return;
  }
  if(!active||slot)return;
  const lease=active,config=lease.config,token=lease.generation;
  if(!config)return;
  busy=true;lease.last=now();
  try{
   const id=await config.open(sample=>{
    if(active!==lease||lease.generation!==token||!lease.config)return;
    if(lease.config.onFix(sample)){lease.last=now();lease.cooldown=0;}
   });
   slot={id,close:config.close,lease,generation:token};retryAt=0;
  }catch{retryAt=now()+60000;}
  finally{busy=false;}
  if(slot&&(!active||slot.lease!==active||slot.generation!==active.generation))await pump();
 };
 return {lease(config){
   const l={serial:++serial,config,generation:0,last:0,cooldown:0,disposed:false};
   const stop=()=>{if(active!==l)return;active=null;invalidate(l);void pump();if(!busy&&slot&&retryAt>now())cleanupLater();};
   return {
    start(){
     if(l.disposed||l.serial<newest)return;
     if(active!==l){
      if(active)invalidate(active);
      active=l;newest=l.serial;l.generation++;l.last=now();l.cooldown=0;clearTimer();
      if(!slot&&!busy)retryAt=0;
     }
     void pump();
    },
    // Explicit confirmed one-shot recovery retains the new measured fix.
    restart(){
     if(l.disposed||l.serial<newest)return;
     if(active!==l){this.start();return;}
     l.generation++;l.last=now();l.cooldown=now()+90000;void pump();
    },
    stop,
    dispose(){if(l.disposed)return;stop();l.disposed=true;l.config=null;},
    tick(visible){
     if(!visible||l.disposed||active!==l||busy)return;
     if(l.config.enabled===false&&(!slot||slot.lease===l&&slot.generation===l.generation))return;
     if(l.config.enabled!==false&&slot&&slot.lease===l&&slot.generation===l.generation&&now()-l.last>=45000&&now()>=l.cooldown){
      l.cooldown=now()+90000;invalidate(l);
     }
     if(!slot||slot.lease!==l||slot.generation!==l.generation)void pump();
    },
    snapshot(){return {wanted:active===l,handle:slot?.lease===l?slot.id:null,busy,generation:l.generation,last:l.last,retryAt,cooldown:l.cooldown};}
   };
  }};
}
const shared=createWatchRegistry();
export const createSharedWatchdog=config=>shared.lease(config);
export const createWatchdog=config=>createWatchRegistry({now:config.now}).lease(config);
