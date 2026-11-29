// Only the disposable generated driver. Completed proof is NOT route authority.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const root=realpathSync(process.argv[2]);
assert.equal(root,join(realpathSync(process.env.RUNNER_TEMP),'apois-qa290-web/.work/partner-motorista'));
const lib=join(root,'src/lib/apois-navigation-lab');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'rating handoff anchor: '+a);return s.replace(a,()=>b)};
const read=p=>readFileSync(p,'utf8'),write=(p,s)=>writeFileSync(p,s);
const proof=join(lib,'driver-proof-reader.mjs');let p=read(proof);
p=once(p,"BOARDING:['motorista_a_caminho','motorista_chegou']","BOARDING:['motorista_a_caminho','motorista_chegou'],COMPLETED:['finalizada']");
p=once(p,'   if(!authority.bind(identity)||!authority.accept(row,{epoch:authority.epoch,authUserId:identity.authUserId,driverId:identity.driverId,revision:0}))return null',`   // A terminal read is a separate post-trip proof. Do not extend the
   // navigation authority, native route lease or existing target RPC.
   if(phase==='COMPLETED'){
     if(row.driver_id!==identity.driverId||row.accepted_driver_id!==identity.driverId||row.category!=='carros')return null
   }else if(!authority.bind(identity)||!authority.accept(row,{epoch:authority.epoch,authUserId:identity.authUserId,driverId:identity.driverId,revision:0}))return null`);
write(proof,p);
const policy=join(lib,'confirmed-navigation-launch.mjs');let s=read(policy);
s=once(s,'    return n.dispatcher.receive(event);',`    const result=await n.dispatcher.receive(event);
    if(result!=="handled"||this.#native!==n)return result;
    // The original completion callback opened the original rating UI.
    // Fresh terminal confirmation permits immediate close of the native
    // navigation surface. Never reopen it or grant a terminal route.
    try{
      const terminal=await this.verify({rideId:n.rideId,phase:"COMPLETED"});
      if(this.#native!==n)return "stale";
      if(!terminal||terminal.row?.id!==n.rideId||terminal.row.status!=="finalizada"||
         terminal.row.category!=="carros"||terminal.row.driver_id!==n.identity.driverId||
         terminal.row.accepted_driver_id!==n.identity.driverId||
         !["authUserId","profileUserId","driverId"].every(k=>terminal.identity?.[k]===n.identity[k]))
        return "reconcile";
      return await this.invalidate()?"handled":"uncertain";
    }catch{return "reconcile";}`);
s=once(s,'      if(this.#finishAttempts.get(key)?.pending)throw Error("Aguarde a confirmação da finalização anterior.");','      if(this.#finishAttempts.get(key)?.pending||this.#finishAttempts.get(key)?.confirmed)throw Error("Confira a confirmação da finalização anterior.");');
s=once(s,'        if(result!==true)throw Error("Finalização não confirmada. Confira a corrida.");','        if(result!==true)throw Error("Finalização não confirmada. Confira a corrida.");\n        attempt.confirmed=true;');
s=once(s,'              try{return await this.handleFinish(t.rideId,currentNative);}finally{attempt.pending=false;}','              try{const result=await this.handleFinish(t.rideId,currentNative);attempt.confirmed=result===true;return result;}finally{attempt.pending=false;}');
write(policy,s);
const proofTypes=join(lib,'driver-proof-reader.d.mts');
write(proofTypes,once(read(proofTypes),'phase:ConfirmedPhase|"BOARDING"','phase:ConfirmedPhase|"BOARDING"|"COMPLETED"'));
const types=join(lib,'confirmed-navigation-launch.d.mts');
write(types,once(read(types),'phase:"BOARDING"','phase:"BOARDING"|"COMPLETED"'));
const appPath=join(root,'src/routes/motorista.app.tsx');let app=read(appPath);
// A native handoff marker is cosmetic only and ride-scoped. No new route,
// rating transport, GPS/voice lease or mutation is introduced.
app=once(app,'const [ratingRide, setRatingRide] = useState<RideRow | null>(null);','const [ratingRide, setRatingRide] = useState<RideRow | null>(null);\n  const [navigationRatingRideId,setNavigationRatingRideId]=useState<string|null>(null);');
app=once(app,'completeConfirmedActiveRide(active: RideRow, nativeCurrent?:()=>boolean):Promise<boolean|void>', 'completeConfirmedActiveRide(active: RideRow, nativeCurrent?:()=>boolean, navigationHandoff=false):Promise<boolean|void>');
const begin=app.indexOf('async function completeConfirmedActiveRide('),end=app.indexOf('useEffect(() => bindConfirmedFinishHandler',begin);
assert.ok(begin>=0&&end>begin);
const body=once(app.slice(begin,end),'ratingRef.current = completedRide;', 'setNavigationRatingRideId(navigationHandoff?completedRide.id:null);\n            ratingRef.current = completedRide;');
app=app.slice(0,begin)+body+app.slice(end);
app=once(app,'completeConfirmedActiveRide(ride,current))===true','completeConfirmedActiveRide(ride,current,true))===true');
app=once(app,'function dismissRating() {','function dismissRating() {\n    setNavigationRatingRideId(null);');
app=once(app,'<RatingScreen\n          ride={ratingRide}','<RatingScreen\n          navigationHandoff={navigationRatingRideId===ratingRide.id}\n          ride={ratingRide}');
const rs=app.indexOf('function RatingScreen('),re=app.indexOf('function SummaryRow(',rs);
assert.ok(rs>=0&&re>rs);
let panel=app.slice(rs,re);
panel=once(panel,'errorMessage, onSubmit, onDismiss, onSkip,','errorMessage, onSubmit, onDismiss, onSkip, navigationHandoff=false,');
panel=once(panel,'errorMessage: string | null;','errorMessage: string | null;\n  navigationHandoff?:boolean;');
panel=once(panel,'{/* ===== SUCCESS HEADER — premium animated checkmark ===== */}',`{navigationHandoff&&<div data-apois-navigation-operation="rating" className="mb-3 rounded-xl border border-[#E2E4E8] bg-[#F8FAFC] px-3 py-2 text-center">
          <p className="text-xs font-bold uppercase tracking-wide text-[#C91429]">Navegação APOIS · Viagem encerrada</p>
          <p className="mt-1 text-xs text-[#344054]">A corrida foi concluída. Avalie o passageiro ou pule esta etapa.</p>
        </div>}
        {/* ===== SUCCESS HEADER — premium animated checkmark ===== */}`);
for(const token of ['onClick={onSubmit}','onClick={onSkip}','onClick={onDismiss}','value={comment}'])assert.ok(panel.includes(token),token);
app=app.slice(0,rs)+panel+app.slice(re);
write(appPath,app);
for(const token of ['ratingRef.current = completedRide;','setRatingRide(completedRide)','event: "ride.completed"','const ratedRideId = ratingRide.id;','ratedRidesRef.current.add(ratedRideId);','event: "rating.closed"','onSubmit={submitRating}','onSkip={skipRating}'])assert.ok(app.includes(token),token);
execFileSync(process.execPath,['--test',join(process.env.GITHUB_WORKSPACE,'hml-scripts/scripts/hml/confirmed-rating-handoff.test.mjs')],{stdio:'inherit',env:{...process.env,APOIS_RATING_POLICY:policy,APOIS_RATING_PROOF:proof}});
console.log('HML_FINISH_TO_ORIGINAL_RATING_TERMINAL_PROOF_NO_NEW_RATING_RPC');
