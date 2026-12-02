// HML post-QA290: use the deployed dispatcher v14 offer contract; no backend writes.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,copyFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
assert.ok(root.replaceAll('\\','/').endsWith('/.work/partner-motorista'));
const f=resolve(root,'src/routes/motorista.app.tsx');
let s=readFileSync(f,'utf8');
assert.ok(s.includes('APOIS_PARTNER_QA289_DRIVER_OFFER_VISIBLE_FALLBACK_V1'));
s='import {OFFER_SECONDS,countdownSeconds,isOffered} from "@/lib/offer-deadline.mjs";\n'+s;
for(const [a,b] of [
  [
    "const RIDE_OFFER_TIMEOUT_SECONDS = 60;",
    "const RIDE_OFFER_TIMEOUT_SECONDS = OFFER_SECONDS;"
  ],
  [
    "function getRequestExpiresAtMs(ride: RideRow): number | null {\n  const value = (ride as { request_expires_at?: string | null }).request_expires_at;\n  if (!value) return null;\n  const ms = new Date(value).getTime();\n  return Number.isFinite(ms) ? ms : null;\n}\n\nfunction computeOfferCountdown(ride: RideRow): number {\n  const expiresAtMs = getRequestExpiresAtMs(ride);\n  if (!expiresAtMs) return RIDE_OFFER_TIMEOUT_SECONDS;\n  return Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000));\n}",
    "function computeOfferCountdown(ride: RideRow): number { return countdownSeconds(ride); }"
  ],
  [
    "const isCandidate = candidates.includes(userId as string);",
    "const isCandidate = isOffered(r,userId);"
  ],
  [
    "removeIncomingRequest(r, \"no_longer_candidate\");",
    "removeIncomingRequest(r, \"expired\"); // A later genuine offer for this ride may still arrive."
  ],
  [
    "  // countdown da oferta\n  useEffect(() => {\n    if (!incoming) return;\n    if (countdown <= 0) {\n      removeIncomingRequest(incoming, \"expired\");\n      void callReject({ data: { rideId: incoming.id } }).catch((e) => console.error(\"[APOIS MOTORISTA] erro ao expirar oferta:\", e));\n      return;\n    }\n    const t = window.setTimeout(() => setCountdown(computeOfferCountdown(incoming)), 1000);\n    return () => window.clearTimeout(t);\n  }, [incoming, countdown, callReject, removeIncomingRequest]);",
    "  // HML: one absolute deadline, never decrement stale React state or reject on client expiry.\n  useEffect(() => {\n    if (!incoming) return;\n    const id=incoming.id;\n    let stopped=false;\n    const tick=()=>{\n      if(stopped)return;\n      const current=incomingRef.current;\n      if(!current||current.id!==id)return;\n      const seconds=computeOfferCountdown(current);\n      setCountdown(seconds);\n      if(seconds===0){\n        stopped=true;\n        removeIncomingRequest(current,\"expired\");\n        // The server dispatcher owns expiry/redispatch. No automatic driver rejection.\n      }\n    };\n    const timer=window.setInterval(tick,250);\n    const visible=()=>{if(document.visibilityState===\"visible\")tick();};\n    document.addEventListener(\"visibilitychange\",visible);\n    window.addEventListener(\"focus\",tick);\n    tick();\n    return()=>{stopped=true;window.clearInterval(timer);document.removeEventListener(\"visibilitychange\",visible);window.removeEventListener(\"focus\",tick);};\n  }, [incoming?.id, incoming?.request_expires_at, incoming?.search_expires_at, removeIncomingRequest]);"
  ]
]){
 assert.equal(s.split(a).length,2,'offer anchor drift '+a.slice(0,90));s=s.replace(a,()=>b);
}
const old='.contains("candidate_driver_ids", [userId as string])';
assert.ok(s.split(old).length>=3,'expected resync and QA289 query');
s=s.replaceAll(old,'.contains("offered_driver_ids", [userId as string])');
// QA289 must search for the full server search window, not just its first 90 s.
assert.equal(s.split('Date.now() - 90000').length,2);
s=s.replace('Date.now() - 90000','Date.now() - 180000');
for(const name of ['offer-deadline.mjs','offer-deadline.d.mts']){
 const dest=resolve(root,'src/lib',name);assert.ok(!existsSync(dest));copyFileSync(resolve(here,name),dest);
}
assert.ok(s.includes('await callAccept')&&s.includes('startRideRingtone()')&&s.includes('stopRideRingtone()'));
writeFileSync(f,s);
console.log('DRIVER_OFFER_SERVER_DEADLINE_30S_ACTUAL_OFFERED_IDS_NO_CLIENT_AUTO_REJECT');
