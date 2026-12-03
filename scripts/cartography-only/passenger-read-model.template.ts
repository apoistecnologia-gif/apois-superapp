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
