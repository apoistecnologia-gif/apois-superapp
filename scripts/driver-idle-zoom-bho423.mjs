// BHO423: volatile idle zoom preference only; no coordinates, persistence or network.
export function createIdleZoomMemory(){
 let saved=null;
 return {
  save(scope,zoom,now){
   if(typeof scope!=="string"||!scope||!Number.isFinite(zoom)||zoom<6||zoom>17||!Number.isFinite(now))return false;
   saved={scope,zoom,at:now};return true;
  },
  read(scope,now){
   if(!saved)return 16;
   if(!scope)return 16;
   if(scope!==saved.scope||!Number.isFinite(now)||now<saved.at||now-saved.at>600000){saved=null;return 16;}
   return saved.zoom;
  },
  clear(){saved=null;}
 };
}
export const idleZoomMemory=createIdleZoomMemory();
