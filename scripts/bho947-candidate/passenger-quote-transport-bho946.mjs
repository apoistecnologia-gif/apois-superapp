// BHO458: adapter for the actual Supabase functions.invoke-shaped transport.
// BHO944: server fare accepted within tolerance (fare_diverged outside it).
// BHO946: every failure keeps its own code (authentication, transport, identity,
// contract) and says whether the server answered definitively. A request the
// browser blocked while the server is reachable is request_blocked, never "no
// internet". No endpoint is deployed by this module. Invoke must target the
// official request-ride endpoint only.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tagged=(code,definitive,status)=>{const e=Error(code);e.code=code;e.definitive=definitive===true;if(Number.isInteger(status))e.status=status;return e};
const statusOf=error=>{const s=error?.context?.status??error?.status;return Number.isInteger(s)?s:null};
export function createQuoteClientTransport({invoke,getSession,identity,probe}){
 if(![invoke,getSession,identity].every(x=>typeof x==='function'))throw tagged('invalid_dependencies',true);
 const call=async body=>{
  const account=identity();
  if(typeof account!=='string'||!uuid.test(account))throw tagged('identity_changed',true);
  const session=await getSession();
  if(!session||typeof session.access_token!=='string'||!session.access_token)throw tagged('auth_expired',true);
  if(session.user?.id!==account||identity()!==account)throw tagged('identity_changed',true);
  const {data,error}=await invoke(body,session.access_token);
  if(identity()!==account)throw tagged('identity_changed',true);
  if(error){
   const status=statusOf(error);
   if(status===null){
    const name=typeof error.name==='string'?error.name:'';
    const message=typeof error.message==='string'?error.message:'';
    if(name==='AbortError'||/abort/i.test(message))throw tagged('timeout',false);
    // No HTTP answer. The host may still be reachable while the browser blocked
    // the request (preflight without permission): the probe separates a blocked
    // request from a real lack of connection.
    let reachable=false;
    if(typeof probe==='function'){try{reachable=(await probe())===true}catch{reachable=false}}
    if(reachable)throw tagged('request_blocked',false);
    // Fetch failure, DNS, offline, connection reset, relay unreachable.
    throw tagged('network_unavailable',false);
   }
   if(status===401)throw tagged('auth_expired',true,status);
   if(status===403)throw tagged('access_denied',true,status);
   if(status>=500)throw tagged('server_error',true,status);
   throw tagged('server_rejected',true,status);
  }
  if(data?.ok!==true||data.request_key!==body.request_key.toLowerCase())throw tagged('contract_mismatch',true,200);
  return data;
 };
 const read=async(action,key)=>{
  if(typeof key!=='string'||!uuid.test(key))throw tagged('invalid_request',true);
  const d=await call({action,request_key:key});
  if(d.state==='closed'||d.state==='unresolved')return {state:d.state};
  if(d.state!=='committed'||!uuid.test(d.rideId)||!Number.isSafeInteger(d.cents)||d.cents<=0)throw tagged('contract_mismatch',true,200);
  return {state:'committed',rideId:d.rideId,cents:d.cents};
 };
 return Object.freeze({
  async send(body){
   if(body?.action!=='create'||typeof body.request_key!=='string'||!uuid.test(body.request_key))throw tagged('invalid_request',true);
   const d=await call(body);
   if(!uuid.test(d.rideId)||!Number.isSafeInteger(d.fare_amount_cents)||d.fare_amount_cents<=0||Math.abs(d.fare_amount_cents-body.expected_price_cents)>Math.max(500,Math.round(body.expected_price_cents*0.2))||d.estimated_price!==d.fare_amount_cents/100||typeof d.status!=='string'||!d.status)throw tagged('fare_diverged',true,200);
   return {state:'committed',rideId:d.rideId,cents:d.fare_amount_cents};
  },
  lookup:key=>read('recover',key),
  close:key=>read('close_pending',key)
 });
}
