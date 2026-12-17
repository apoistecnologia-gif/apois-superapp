// BHO947 (recovery cycle): applied after BHO946 on the effective passenger composition.
// Preserves BHO456/BHO458/BHO459/BHO697/BHO923/BHO933/BHO936/BHO939/BHO943/BHO944/BHO946.
// Root cause fixed here: the ride row was read with the auth account id, while
// rides.passenger_id holds the domain user id, so the lookup raised "unauthorized"
// (a plain Error) and the cycle reported unknown_error and blocked the request
// forever. The row is now read and classified with the domain user id, in the
// recovery panel and in the submit verification.
// Replaces the automatic panel with a bounded cycle: no intermediate button, no
// technical codes, limited automatic attempts, no duplicate request.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,existsSync,copyFileSync,mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url));
const one=(s,a,b,label)=>{assert.equal(s.split(a).length,2,'BHO947_'+label);return s.replace(a,()=>b)};

export function applyTo(root){
 assert(root.endsWith('/.work/corridas'),'BHO947_BOUNDARY');
 const lib=join(root,'src/lib');
 const read=p=>readFileSync(join(root,p),'utf8');
 const write=(p,s)=>writeFileSync(join(root,p),s);
 const g=read('src/lib/passenger-pending-ride-bho456.mjs');
 const t=read('src/lib/passenger-quote-transport-bho458.mjs');
 const p=read('src/lib/passenger-pending-panel-bho459.tsx');
 const b=read('src/lib/passenger-quote-browser-bho459.ts');
 let h=read('src/hooks/rides/use-ride-request.tsx');
 // Homologations that must be present before anything is replaced.
 assert(existsSync(join(lib,'passenger-recovery-cycle-bho946.mjs')),'BHO947_REQUIRES_BHO946_CYCLE');
 assert(p.includes('passenger-recovery-cycle-bho946.mjs')&&p.includes('createRecoveryController'),'BHO947_REQUIRES_BHO946_PANEL');
 assert(g.includes('pendingMeta:')&&g.includes('notePendingSeen:'),'BHO947_REQUIRES_BHO946_GUARD');
 assert(t.includes("'request_blocked'")&&t.includes("'network_unavailable'"),'BHO947_REQUIRES_BHO946_TRANSPORT');
 assert(b.includes('"request-ride"')&&!b.includes('request-ride-quote-hml'),'BHO947_REQUIRES_BHO697');
 assert(h.includes('const receiptOwner=recoveryAccountRef.current;')&&h.includes('classifyReceipt'),'BHO947_REQUIRES_BHO923');
 assert(h.includes('submitCode === "request_blocked"'),'BHO947_REQUIRES_BHO946_HOOK');
 for(const f of ['passenger-recovery-cycle-bho947.mjs','passenger-recovery-cycle-bho947.d.mts'])assert(!existsSync(join(lib,f)),'BHO947_FILE_BOUNDARY');
 // Hook: the domain user id reads the ride row; the account id keeps identifying the attempt.
 h=one(h,'  const { user } = useAuth();','  const { user, profile } = useAuth();','HOOK_AUTH_ANCHOR');
 h=one(h,'  const recoveryAccountRef=useRef(user?.id??null);recoveryAccountRef.current=user?.id??null;','  const recoveryAccountRef=useRef(user?.id??null);recoveryAccountRef.current=user?.id??null;\n  const recoveryPassengerRef=useRef(profile?.id??null);recoveryPassengerRef.current=profile?.id??null;','HOOK_RECOVERY_REF');
 h=one(h,'          if(!receiptOwner)return null;','          const receiptPassengerId=recoveryPassengerRef.current;\n          if(!receiptOwner||!receiptPassengerId)return null;','HOOK_RECEIPT_OWNER');
 h=one(h,'const verifiedRide=await bho924ActiveRideService.getRideById(result.rideId,receiptOwner);','const verifiedRide=await bho924ActiveRideService.getRideById(result.rideId,receiptPassengerId);','HOOK_RECEIPT_READ');
 h=one(h,'const receiptDecision=classifyReceipt(result,verifiedRide,receiptOwner,payload.request_key);','const receiptDecision=classifyReceipt(result,verifiedRide,receiptPassengerId,payload.request_key);','HOOK_RECEIPT_CLASSIFY');
 // New decision module and panel.
 copyFileSync(join(here,'passenger-recovery-cycle-bho947.mjs'),join(lib,'passenger-recovery-cycle-bho947.mjs'));
 copyFileSync(join(here,'passenger-recovery-cycle-bho947.d.mts'),join(lib,'passenger-recovery-cycle-bho947.d.mts'));
 copyFileSync(join(here,'passenger-pending-panel-bho947.tsx'),join(lib,'passenger-pending-panel-bho459.tsx'));
 write('src/hooks/rides/use-ride-request.tsx',h);
 // Static verification of the applied composition.
 const panel=read('src/lib/passenger-pending-panel-bho459.tsx');
 const cycle=read('src/lib/passenger-recovery-cycle-bho947.mjs');
 assert(panel.includes('passenger-recovery-cycle-bho947.mjs')&&panel.includes('createRecoveryController'),'BHO947_PANEL_WIRING');
 assert(panel.includes('getPassengerId:()=>passenger.current')&&panel.includes('getRide:(rideId,passengerId)=>activeRideService.getRideById(rideId,passengerId)'),'BHO947_PANEL_DOMAIN_ID');
 assert(panel.includes('getOwner:()=>account.current'),'BHO947_PANEL_ACCOUNT_ID');
 for(const removed of ['Tentar novamente','Código:','recoveryMessage','controller.current?.retry','Encerrar tentativa','Consultar solicitação'])assert(!panel.includes(removed),'BHO947_PANEL_NO_MANUAL_UI '+removed);
 assert(panel.includes('fieldset disabled')&&panel.includes('data-apois-pending-recovery="auto"'),'BHO947_PANEL_BHO939_PRESERVED');
 assert(panel.includes('useRideRequest')&&panel.includes('reset.current()'),'BHO947_PANEL_KEY_RESET');
 assert(cycle.includes('RECOVERY_MAX_ATTEMPTS = 3')&&cycle.includes('attempts < maxAttempts'),'BHO947_CYCLE_BOUNDED');
 assert(cycle.includes('getPassengerId')&&cycle.includes('await getRide(result.rideId, passengerId)'),'BHO947_CYCLE_DOMAIN_ID');
 assert(g===read('src/lib/passenger-pending-ride-bho456.mjs')&&t===read('src/lib/passenger-quote-transport-bho458.mjs')&&b===read('src/lib/passenger-quote-browser-bho459.ts'),'BHO947_BOUNDARY_FILES_UNTOUCHED');
 assert(h.includes('getRideById(result.rideId,receiptPassengerId)')&&h.includes('classifyReceipt(result,verifiedRide,receiptPassengerId,payload.request_key)'),'BHO947_HOOK_DOMAIN_ID');
 assert(!h.includes('getRideById(result.rideId,receiptOwner)')&&!h.includes('classifyReceipt(result,verifiedRide,receiptOwner'),'BHO947_HOOK_NO_ACCOUNT_ID_READ');
 assert(h.includes('requestKey:freshRequestKey'),'BHO947_HOOK_KEY_ROTATION');
 return {panel,h};
}

function selfTest(){
 // Minimal effective composition with the real BHO946 files and the real anchors.
 const base=mkdtempSync(join(tmpdir(),'bho947-'));
 const root=join(base,'.work/corridas');
 const lib=join(root,'src/lib');
 mkdirSync(join(root,'src/hooks/rides'),{recursive:true});
 mkdirSync(lib,{recursive:true});
 for(const [from,to] of [['passenger-pending-ride-bho946.mjs','passenger-pending-ride-bho456.mjs'],['passenger-quote-transport-bho946.mjs','passenger-quote-transport-bho458.mjs'],['passenger-recovery-cycle-bho946.mjs','passenger-recovery-cycle-bho946.mjs'],['passenger-pending-panel-bho946.tsx','passenger-pending-panel-bho459.tsx']])copyFileSync(join(here,from),join(lib,to));
 writeFileSync(join(lib,'passenger-quote-browser-bho459.ts'),'import {supabase} from "@/integrations/supabase/client";\nexport function signedRecoveryEnabled(){return import.meta.env["VITE_APOIS_RIDE_QUOTE_HML"]==="true";}\nexport function passengerPendingGuard(identity:()=>string|null){return createPendingRideGuard({identity,invoke:async(body:unknown,token:string)=>supabase.functions.invoke("request-ride",{body:body as Record<string,unknown>,headers:{Authorization:"Bearer "+token}})});}\n');
 const hook=['import { useAuth } from "@/hooks/use-auth";','  const { user } = useAuth();','  const recoveryAccountRef=useRef(user?.id??null);recoveryAccountRef.current=user?.id??null;','          const receiptOwner=recoveryAccountRef.current;','          if(!receiptOwner)return null;','          const receiptGuard=passengerPendingGuard(()=>recoveryAccountRef.current);','          const result=await receiptGuard.submit({...payload,expected_price_cents:accepted.cents,quote_token:accepted.token});','          const verifiedRide=await bho924ActiveRideService.getRideById(result.rideId,receiptOwner);','          if(recoveryAccountRef.current!==receiptOwner)return null;','          const receiptDecision=classifyReceipt(result,verifiedRide,receiptOwner,payload.request_key);','          const submitCode = error && typeof error === "object" && "code" in error ? String(error.code) : "";','          : submitCode === "request_blocked" ? "x"','              setRequest(previous=>({...previous,requestKey:freshRequestKey}));'].join('\n');
 writeFileSync(join(root,'src/hooks/rides/use-ride-request.tsx'),hook);
 try{
  const out=applyTo(root.replaceAll('\\','/'));
  assert(out.h.includes('const { user, profile } = useAuth();')&&out.h.includes('recoveryPassengerRef=useRef(profile?.id??null)'),'BHO947_SELF_HOOK');
  assert(out.h.includes('if(!receiptOwner||!receiptPassengerId)return null;'),'BHO947_SELF_OWNER');
  assert(!out.panel.includes('Tentar novamente')&&!out.panel.includes('Código:'),'BHO947_SELF_PANEL');
  console.log('BHO947_RECOVERY_CYCLE_SELF_TEST_OK');
 }finally{rmSync(base,{recursive:true,force:true});}
}

if(process.argv[2]==='--self-test')selfTest();
else{
 const root=realpathSync(process.argv[2]);
 applyTo(root.replaceAll('\\','/'));
 console.log('BHO947_RECOVERY_CYCLE_APPLIED');
}
