// BHO456: client recovery boundary, requires real authenticated transport and cross-tab lock.
// BHO944: server fare accepted within tolerance; pix/dinheiro accepted as payment methods.
// BHO946: failures keep their code instead of being reported as "unresolved"; the
// attempt metadata records whether the last create ended with a definitive
// server answer, so an attempt is never closed while a create may still run.
// The pending key is released when the server confirms the attempt ended (closed).
// No token or location persisted; no automatic retry or new create while pending.
export function createPendingRideGuard({storage,withLock,send,lookup,close,identity}) {
 const keyPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 const goodCents=x=>Number.isSafeInteger(x)&&x>0;
 const fail=code=>{const e=Error(code);e.code=code;throw e};
 if(!storage||![withLock,send,lookup,close,identity].every(x=>typeof x==='function'))fail('invalid_dependencies');
 const owner=()=>{const v=identity();if(typeof v!=='string'||!keyPattern.test(v))fail('identity_unavailable');return v.toLowerCase()};
 const name=a=>'apois.ride.pending.v1.'+a;
 const metaName=a=>'apois.ride.pending.meta.v1.'+a;
 const check=(a)=>{if(owner()!==a)fail('identity_changed')};
 const read=a=>{const s=storage.getItem(name(a));if(s===null)return null;let p;try{p=JSON.parse(s)}catch{fail('pending_corrupt')}if(!p||Object.keys(p).sort().join(',')!=='cents,requestKey'||!keyPattern.test(p.requestKey)||!goodCents(p.cents))fail('pending_corrupt');return p};
 const save=(a,p)=>{storage.setItem(name(a),JSON.stringify(p));const r=read(a);if(!r||r.requestKey!==p.requestKey||r.cents!==p.cents)fail('pending_storage')};
 const receipt=(r,p)=>{if(r?.state!=='committed'||!keyPattern.test(r.rideId)||!goodCents(r.cents)||Math.abs(r.cents-p.cents)>Math.max(500,Math.round(p.cents*0.2)))fail('receipt_unverified');return {state:'committed',rideId:r.rideId,cents:r.cents,requestKey:p.requestKey}};
 // Best-effort metadata: a storage failure here never blocks the pending key.
 const readMeta=a=>{try{const s=storage.getItem(metaName(a));if(s===null)return null;const m=JSON.parse(s);return m&&Number.isFinite(m.at)?{at:m.at,settled:m.settled===true}:null}catch{return null}};
 const writeMeta=(a,m)=>{try{if(m===null)storage.removeItem(metaName(a));else storage.setItem(metaName(a),JSON.stringify(m))}catch{/* best effort */}};
 const clear=a=>{storage.removeItem(name(a));if(read(a)!==null)fail('pending_storage');writeMeta(a,null)};
 async function recover(a,p){let r;try{r=await lookup(p.requestKey)}catch(e){check(a);throw e}check(a);if(r?.state==='unresolved')return {state:'unresolved'};if(r?.state==='closed'){clear(a);return {state:'closed'}}return receipt(r,p)}
 const run=fn=>{const a=owner();return withLock(name(a),async()=>{check(a);return fn(a)})};
 return Object.freeze({
  recover:()=>run(async a=>{const p=read(a);return p?recover(a,p):{state:'none'}}),
  submit:body=>run(async a=>{
   const previous=read(a);
   if(previous)return recover(a,previous);
   if(!body||body.action!=='create'||(body.payment_method!=='cash'&&body.payment_method!=='pix'&&body.payment_method!=='dinheiro')||!keyPattern.test(body.request_key)||!goodCents(body.expected_price_cents)||typeof body.quote_token!=='string'||!/^[A-Za-z0-9_-]{1,256}\.[A-Za-z0-9_-]{43}$/.test(body.quote_token))fail('invalid_submission');
   const payload=JSON.parse(JSON.stringify(body));
   const p={requestKey:payload.request_key.toLowerCase(),cents:payload.expected_price_cents};
   const startedAt=Date.now();
   save(a,p);writeMeta(a,{at:startedAt,settled:false});check(a);
   let r;try{r=await send(payload)}catch(e){check(a);writeMeta(a,{at:startedAt,settled:e?.definitive===true});try{return await recover(a,p)}catch{throw e}}check(a);
   if(r?.state==='committed'){writeMeta(a,null);return receipt(r,p)}
   // A non-committed answer is a definitive server answer; the pending key stays
   // until the server confirms the state of this key.
   writeMeta(a,{at:startedAt,settled:true});
   return recover(a,p);
  }),
  // Explicit or cycle-driven action; closing a pending request never cancels a committed ride.
  abandon:()=>run(async a=>{
   const p=read(a);if(!p)return {state:'none'};
   let r;try{r=await close(p.requestKey)}catch(e){check(a);throw e}check(a);
   if(r?.state==='unresolved')return {state:'unresolved'};
   if(r?.state==='closed'){clear(a);return {state:'closed'}}
   return receipt(r,p);
  }),
  // Clear only after the app has actually opened the authoritative ride and
  // verified its identity/price. Never clear on dismiss, timeout, signout or quote refresh.
  acknowledge:verified=>run(async a=>{
   const p=read(a);if(!p||verified?.requestKey!==p.requestKey)fail('receipt_unverified');
   const r=await recover(a,p);
   if(r.state!=='committed'||verified.rideId!==r.rideId||verified.cents!==r.cents)fail('receipt_unverified');
   clear(a);return r;
  }),
  // BHO946: when the pending key was created and whether its last create attempt
  // ended with a definitive server answer.
  pendingMeta:()=>run(async a=>readMeta(a)),
  notePendingSeen:()=>run(async a=>{const m=readMeta(a);if(m)return m.at;const at=Date.now();writeMeta(a,{at,settled:false});return at})
 });
}
