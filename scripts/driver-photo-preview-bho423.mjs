// BHO423: bounded image-readiness probe, same private URL, no persistence or logging.
export function probeProfileImage(url,{makeImage,schedule,cancel}){
 return new Promise(resolve=>{
  let img,timer,done=false;
  const finish=ok=>{if(done)return;done=true;if(timer!==undefined)cancel(timer);if(img){img.onload=null;img.onerror=null;}resolve(ok);};
  try{
   img=makeImage();
   img.onload=()=>finish(img.naturalWidth>0&&img.naturalHeight>0);
   img.onerror=()=>finish(false);
   timer=schedule(()=>finish(false),8000);
   img.src=url;
  }catch{finish(false);}
 });
}
