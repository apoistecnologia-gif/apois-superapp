// BHO421: serialized GPS watch ownership; no presence, network or financial operation.
export function createWatchdog({now,close,open,onFix,onInvalid,enabled=true}){
 let wanted=false,handle=null,busy=false,generation=0,owner=-1,last=0,retryAt=0,cooldown=0;
 const invalidate=()=>{generation++;onInvalid();};
 const pump=async()=>{
  if(busy||now()<retryAt)return;
  if(handle!==null&&(!wanted||owner!==generation)){
   busy=true;
   try{await close(handle);handle=null;owner=-1;retryAt=0;}
   catch{retryAt=now()+60000;return;}
   finally{busy=false;}
   if(wanted)await pump();
   return;
  }
  if(!wanted||handle!==null)return;
  const token=generation;busy=true;last=now();
  try{
   handle=await open((sample)=>{
    if(!wanted||generation!==token)return;
    if(onFix(sample)){last=now();cooldown=0;}
   });
   owner=token;retryAt=0;
  }catch{retryAt=now()+60000;}
  finally{busy=false;}
  if(handle!==null&&(!wanted||owner!==generation))await pump();
 };
 return {
  start(){wanted=true;void pump();},
  stop(){wanted=false;invalidate();retryAt=0;void pump();},
  tick(visible){
   if(!enabled||!visible||busy)return;
   if(handle!==null&&wanted&&owner===generation&&now()-last>=45000&&now()>=cooldown){
    cooldown=now()+90000;invalidate();
   }
   if((wanted&&(handle===null||owner!==generation))||(!wanted&&handle!==null))void pump();
  },
  snapshot(){return {wanted,handle,busy,generation,owner,last,retryAt,cooldown};}
 };
}
