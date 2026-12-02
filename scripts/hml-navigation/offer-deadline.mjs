export const OFFER_SECONDS=30;
export function deadlineMs(ride){
 const offer=typeof ride?.request_expires_at==='string'?Date.parse(ride.request_expires_at):NaN;
 if(!Number.isFinite(offer)||offer<=0)return null;
 const search=typeof ride.search_expires_at==='string'?Date.parse(ride.search_expires_at):NaN;
 return Number.isFinite(search)&&search>0?Math.min(offer,search):offer;
}
export function countdownSeconds(ride,now=Date.now()){
 const end=deadlineMs(ride);
 return end===null||!Number.isFinite(now)?0:Math.min(OFFER_SECONDS,Math.max(0,Math.ceil((end-now)/1000)));
}
export function isOffered(ride,userId){
 return typeof userId==='string'&&userId.length>0&&Array.isArray(ride?.offered_driver_ids)&&ride.offered_driver_ids.includes(userId);
}
