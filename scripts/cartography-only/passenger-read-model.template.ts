// Passenger read-model helpers. Distinct server IDs are distinct events.
export function uniqueOwnedNotifications<T extends {id:string;user_id:string}>(rows:T[],owner:string):T[]{
 const seen=new Set<string>();
 return rows.filter(row=>{if(row.user_id!==owner||!row.id||seen.has(row.id))return false;seen.add(row.id);return true;});
}
export function passengerRating(average:unknown,count:unknown):number|null{
 return typeof count==="number"&&Number.isInteger(count)&&count>0&&typeof average==="number"&&Number.isFinite(average)&&average>=1&&average<=5?average:null;
}
export function pushAvailability(status:string,token:string|null,native:boolean,disabled:boolean):"disabled"|"registered"|"permission_only"|"denied"|"error"|"unavailable"|"pending"{
 if(disabled&&native)return "disabled";
 if(status==="granted")return token?"registered":"permission_only";
 if(status==="denied")return "denied";
 if(status==="error")return "error";
 if(status==="unsupported")return "unavailable";
 return "pending";
}

// Account and generation are both required: a result from an old subscription
// or an old request cannot be applied even if the same ride ID is reopened.
export function isCurrentScope(owner:string|null,generation:number,currentOwner:string|null,currentGeneration:number):boolean{
 return owner!==null&&owner===currentOwner&&generation===currentGeneration;
}

/** A reference distinguishes historic cancellation-fee notices. It never asserts payment. */
export function historicalFeeNoticeReference(data:unknown):string|null{
 if(!data||typeof data!=="object"||Array.isArray(data))return null;
 const row=data as Record<string,unknown>,id=row["fee_id"];
 return row["category"]==="payment"&&typeof id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)?id.slice(0,8).toUpperCase():null;
}

/** Only the known legacy cancellation-fee confirmation receives the cautious readout. Other payment notices remain intact. */
export function legacyFeePaymentNotice(row:{title:unknown;body:unknown;data:unknown}):string|null{
 return row.title==="Pagamento confirmado"&&row.body==="A multa foi paga e sua carteira foi atualizada."?historicalFeeNoticeReference(row.data):null;
}

/** Render and recovery fences are independent from server authorization. */
export function ownedPassengerRide<T extends {id:string;passenger_id:string}>(row:T|null,owner:string|null,rideId?:string):T|null{
 return row&&owner&&row.passenger_id===owner&&(!rideId||row.id===rideId)?row:null;
}

// Local UI scope only. The authenticated server RPC still owns authorization.
export function ratingSessionScope(session:{user?:{id?:string};access_token?:string}|null|undefined):string|null{
 try{
  const payload=session?.access_token?.split(".")[1];
  if(!payload||!session?.user?.id)return null;
  const claims=JSON.parse(atob(payload.replace(/-/g,"+").replace(/_/g,"/")));
  if(claims.sub!==session.user.id||typeof claims.session_id!=="string"||!claims.session_id)return null;
  return claims.sub+":"+claims.session_id;
 }catch{return null;}
}
