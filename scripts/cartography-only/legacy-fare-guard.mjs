export function reviewedCents(amount){const cents=typeof amount==='number'?Math.round(amount*100):NaN;return Number.isSafeInteger(cents)&&cents>0?cents:null;}
export function decideLegacyFare({confirmedCents,previewTotal,quote,requestKey,signature}){
 if(!Number.isSafeInteger(confirmedCents)||confirmedCents<=0)return {ok:false,reason:'invalid'};
 if(quote&&(quote.requestKey!==requestKey||quote.signature!==signature))return {ok:false,reason:'stale'};
 const expected=quote?quote.cents:reviewedCents(previewTotal);
 if(!Number.isSafeInteger(expected)||expected<=0||expected!==confirmedCents)return {ok:false,reason:'changed'};
 return {ok:true,cents:expected};
}
export async function readLegacyCounterquote(data,error){
 try{
  let value=data;
  if(error){const response=error.context;if(!response||response.status!==409||typeof response.clone!=='function')return null;value=await response.clone().json();}
  if(!value||value.ok!==false||value.error_code!=='price_changed'||!Number.isSafeInteger(value.fare_amount_cents)||value.fare_amount_cents<=0||reviewedCents(value.estimated_price)!==value.fare_amount_cents)return null;
  return value.fare_amount_cents;
 }catch{return null;}
}

// Only the explicitly documented server denial is classified as a scope denial.
// Other 403 responses, network errors, or malformed responses keep their normal treatment.
export async function readLegacyScopeDenial(error){
 try{
  const response=error?.context;
  if(response?.status!==403||typeof response.clone!=='function')return false;
  const value=await response.clone().json();
  return value?.ok===false&&value.error_code==='ride_scope_denied';
 }catch{return false;}
}
export function scopeDenialMessage(code){
 if(code==='ride_scope_denied')return 'Esta conta não está autorizada a solicitar corridas por este fluxo. Procure o suporte APOIS para verificar seu acesso.';
 if(code==='pilot_denied'||code==='navigation_denied')return 'Esta conta não tem autorização ativa para este teste de corrida. Procure o suporte APOIS.';
 return null;
}


// Only UX validation: the server authenticates the token and all price inputs.
// No token is persisted or decoded by the mobile application.
export function readCurrentServerQuote(estimate,categoryId,total,now=Date.now()){
 if(!estimate||estimate.categoryId!==categoryId||estimate.available!==true||reviewedCents(estimate.estimatedPrice)!==reviewedCents(total)||!reviewedCents(total))return null;
 const token=estimate.quoteToken,expiresAt=estimate.quoteExpiresAt;
 if(typeof token!=='string'||token.length>1800000||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token)||!Number.isSafeInteger(expiresAt)||expiresAt<=now+3000||expiresAt>now+125000)return null;
 return {token,expiresAt,cents:reviewedCents(total)};
}
export async function readServerQuoteDenial(error){
 try{
  const res=error?.context;
  if(!res||![409,503].includes(res.status)||typeof res.clone!=='function')return false;
  const v=await res.clone().json();
  return v?.ok===false&&['quote_expired','quote_invalid','quote_unavailable'].includes(v.error_code);
 }catch{return false;}
}
