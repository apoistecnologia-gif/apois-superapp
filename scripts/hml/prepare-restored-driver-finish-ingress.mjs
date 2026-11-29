// HML-only overlay, applied to the already generated disposable Motorista.
// Reuse the reviewed dispatcher and the exact original completion callback.
// Native emitter is compiled in HML; activation remains disabled pending physical QA.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const root=realpathSync(process.argv[2]),lab=realpathSync(process.argv[3]);
assert.equal(root,join(realpathSync(process.env.RUNNER_TEMP),'apois-qa290-web/.work/partner-motorista'));
const lib=join(root,'src/lib/apois-navigation-lab');
const read=p=>readFileSync(p,'utf8'),write=(p,s)=>writeFileSync(p,s);
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'finish ingress anchor: '+a);return s.replace(a,()=>b);};
copyFileSync(join(lab,'labs/apois-navigation/host-compat/motorista-intent-dispatcher.mjs'),join(lib,'motorista-intent-dispatcher.mjs'));
const policy=join(lib,'confirmed-navigation-launch.mjs');
let s=read(policy);
s='import {MotoristaIntentDispatcher} from "./motorista-intent-dispatcher.mjs";\n'+s;
s=once(s,'#closing=null; #external=null;','#closing=null; #external=null; #finishAttempts=new Map(); #manualFinish=null;');
s=once(s,'prepareAudio,cancelNativePreparation,canOpenNative})','prepareAudio,cancelNativePreparation,canOpenNative,handleFinish})');
s=once(s,'this.canOpenNative=canOpenNative;','this.canOpenNative=canOpenNative;this.handleFinish=handleFinish;');
s=once(s,'      this.#native=null;\n      ++this.#epoch;','      n.dispatcher?.close();\n      this.#native=null;\n      ++this.#epoch;');
s=once(s,'    this.#native=null;\n    if(pending?.opening','    native?.dispatcher?.close();\n    this.#native=null;\n    if(pending?.opening');
s=once(s,'  async recheck(){',`  // Accept only the exact native FINISH reference; no PIN, price or identity
  // from a bridge payload. The existing dispatcher owns verification and
  // ambiguity. Never replay a finish on a newly opened native session.
  async receiveNativeIntent(event){
    const n=this.#native;
    if(!this.#enabled||!n||!n.dispatcher||event?.action!=="FINISH"||
       Object.keys(event).length!==4||event.sessionId!==n.id||
       event.rideId!==n.rideId||event.revision!==n.revision)return "ignored";
    return n.dispatcher.receive(event);
  }
  // Existing web UI and native FINISH share the same in-process admission.
  // A manual retry is an explicit gesture, never a timer/automatic replay.
  // Fresh server state must still authorize the exact ride before a retry.
  async runManualFinish(rideId,work){
    if(typeof work!=="function")throw Error("Invalid completion handler");
    if(!this.#enabled)return work();
    if(!uuid(rideId)||this.#busy||this.#native||this.#closing||this.#blocked||this.#external||this.#manualFinish)
      throw Error("Aguarde a confirmação da navegação e confira a corrida.");
    const ticket={epoch:this.#epoch};this.#manualFinish=ticket;
    const current=()=>this.#manualFinish===ticket&&this.#epoch===ticket.epoch&&!this.#native&&!this.#closing&&!this.#blocked;
    try{
      const p=await this.verify({rideId,phase:"TRIP"});
      if(!current()||!p||!uuid(p.identity?.authUserId)||!uuid(p.identity?.profileUserId)||!uuid(p.identity?.driverId)||
        p.row?.id!==rideId||p.row.status!=="em_viagem"||p.row.driver_id!==p.identity.driverId||p.row.accepted_driver_id!==p.identity.driverId)
        throw Error("Confira a corrida antes de tentar finalizar novamente.");
      const key=p.identity.authUserId+":"+p.identity.driverId+":"+rideId;
      if(this.#finishAttempts.get(key)?.pending)throw Error("Aguarde a confirmação da finalização anterior.");
      const attempt={pending:true};this.#finishAttempts.set(key,attempt);
      try{
        const result=await work(current);
        if(result!==true)throw Error("Finalização não confirmada. Confira a corrida.");
        return result;
      }finally{attempt.pending=false;}
    }finally{if(this.#manualFinish===ticket)this.#manualFinish=null;}
  }
  async recheck(){`);
s=once(s,'if(this.#busy||this.#native||this.#blocked||this.#closing||this.#external)','if(this.#busy||this.#native||this.#blocked||this.#closing||this.#external||this.#manualFinish)');
s=once(s,'if(this.#busy||this.#native||this.#external)return "busy";','if(this.#busy||this.#native||this.#external||this.#manualFinish)return "busy";');

s=once(s,'        this.#native=Object.freeze({id:result.sessionId,rideId,phase,revision:0,identity:Object.freeze({...proof.identity}),releaseAudio});',`        const identity=Object.freeze({...proof.identity});
        const id=result.sessionId;
        const currentNative=()=>this.#native?.id===id&&this.#native.rideId===rideId&&this.#epoch===ticket.epoch;
        const key=identity.authUserId+":"+identity.driverId+":"+rideId;
        let dispatcher=null;
        if(phase==="TRIP"&&typeof this.handleFinish==="function"){
          dispatcher=new MotoristaIntentDispatcher(authority,{
            verify:async()=>{
              if(!currentNative()||this.#finishAttempts.has(key))return false;
              const again=await this.verify({rideId,phase:"TRIP"});
              return currentNative()&&!this.#finishAttempts.has(key)&&
                again?.row?.id===rideId&&again.row.status==="em_viagem"&&again.row.category==="carros"&&
                again.row.driver_id===identity.driverId&&again.row.accepted_driver_id===identity.driverId&&
                ["authUserId","driverId","profileUserId"].every(k=>again.identity?.[k]===identity[k]);
            },
            handlers:{FINISH:async t=>{
              if(!currentNative()||this.#finishAttempts.has(key))return false;
              const attempt={pending:true};this.#finishAttempts.set(key,attempt);
              try{return await this.handleFinish(t.rideId,currentNative);}finally{attempt.pending=false;}
            }}
          });
          if(!dispatcher.attach(id))dispatcher=null;
        }
        this.#native=Object.freeze({id,rideId,phase,revision:0,identity,releaseAudio,dispatcher});`);
write(policy,s);
const declaration=join(lib,'confirmed-navigation-launch.d.mts');
let d=read(declaration);
d=once(d,'canOpenNative?:()=>Promise<boolean>});','canOpenNative?:()=>Promise<boolean>;handleFinish?:(rideId:string,current:()=>boolean)=>Promise<boolean>});');
d=once(d,'  onNativeClosed(event:unknown):boolean;','  onNativeClosed(event:unknown):boolean;\n  receiveNativeIntent(event:unknown):Promise<string>;\n  runManualFinish(rideId:string,work:(current?:()=>boolean)=>Promise<boolean|void>):Promise<boolean|void>;');
write(declaration,d);
const host=join(lib,'host.ts');
let h=read(host);
h=once(h,'let lifecycleOwner:object|null=null;',`let lifecycleOwner:object|null=null;
type ConfirmedFinishHandler=(rideId:string,current:()=>boolean)=>Promise<boolean>;
let finishHandler:ConfirmedFinishHandler|null=null;
export function bindConfirmedFinishHandler(handler:ConfirmedFinishHandler):()=>void {
  if(!EXPERIMENTAL_INTERNAL_NAVIGATION)return ()=>{};
  finishHandler=handler;
  return ()=>{if(finishHandler===handler)finishHandler=null;};
}`);
h=once(h,'if(epoch===listenerEpoch){launch.onNativeClosed(event);releaseIdleListener();}',`if(epoch===listenerEpoch){
      if(!launch.onNativeClosed(event))void launch.receiveNativeIntent(event);
      releaseIdleListener();
    }`);
h=once(h,'  enabled:EXPERIMENTAL_INTERNAL_NAVIGATION,verify,','  enabled:EXPERIMENTAL_INTERNAL_NAVIGATION,verify,\n  handleFinish:async(rideId,current)=>finishHandler?finishHandler(rideId,current):false,');
h=once(h,'export function confirmedNavigationEnabled():boolean {',`export function runConfirmedManualFinish(rideId:string,work:(current?:()=>boolean)=>Promise<boolean|void>):Promise<boolean|void>{\n  return launch.runManualFinish(rideId,work);\n}\nexport function confirmedNavigationEnabled():boolean {`);
write(host,h);
const app=join(root,'src/routes/motorista.app.tsx');
let a=read(app);
a=once(a,'import {launchConfirmedApoisNavigation,bindConfirmedNavigationLifecycle,observeConfirmedNavigationRide}', 'import {launchConfirmedApoisNavigation,bindConfirmedNavigationLifecycle,observeConfirmedNavigationRide,bindConfirmedFinishHandler,runConfirmedManualFinish}');
const begin=a.indexOf('<ActiveTripNavOverlay'),end=a.indexOf('        />',begin);
assert.ok(begin>=0&&end>begin);
let section=a.slice(begin,end);
const start='onComplete={async () => {';
const pos=section.indexOf(start),tail=section.lastIndexOf('\n          }}');
assert.ok(pos>=0&&tail>pos&&section.split(start).length===2);
const body=section.slice(pos+start.length,tail);
assert.equal((body.match(/callComplete\s*\(/g)||[]).length,1);
assert.match(body,/const completedRide = await callComplete\s*\(\s*\{\s*data\s*:\s*\{\s*rideId:\s*active\.id,?\s*\}\s*\}\s*\) as RideRow;/);
for(const marker of ['ratingRef.current = completedRide;','setRatingRide(completedRide)','event: "ride.completed"'])assert.ok(body.includes(marker),marker);
assert.ok(!/final_price\s*:|estimated_price\s*:/.test(body));
// Preserve the original body for the existing UI and reuse it from the
// native path. Only the native path adds an exact post-response UI guard.
const guarded=once(body,'as RideRow;',`as RideRow;
            if (nativeCurrent && (completedRide?.id !== active.id || completedRide.status !== "finalizada")) {
              throw Error("Finalização não confirmada pelo servidor.");
            }
            if (nativeCurrent && (!nativeCurrent() || activeRef.current?.id !== active.id || activeRef.current.status !== "em_viagem")) return true;`);
section=section.slice(0,pos)+start+'\n            await runConfirmedManualFinish(active.id,current=>completeConfirmedActiveRide(active,current));'+section.slice(tail);
a=a.slice(0,begin)+section+a.slice(end);
const hookAnchor='  async function submitRating() {';
const shared=`  // APOIS_HML_CONFIRMED_FINISH_INGRESS_V1 (disabled by host gate).
  async function completeConfirmedActiveRide(active: RideRow, nativeCurrent?:()=>boolean):Promise<boolean|void> {
    if(nativeCurrent&&(!nativeCurrent()||activeRef.current?.id!==active.id||activeRef.current.status!=="em_viagem"))return false;${guarded}
    return true;
  }
  useEffect(() => bindConfirmedFinishHandler(async(rideId,current)=>{
    const ride=activeRef.current;
    if(!current()||!ride||ride.id!==rideId||ride.status!=="em_viagem")return false;
    return (await completeConfirmedActiveRide(ride,current))===true;
  }));
`;
a=once(a,hookAnchor,shared+'\n'+hookAnchor);
write(app,a);
execFileSync(process.execPath,['--test',join(process.env.GITHUB_WORKSPACE,'hml-scripts/scripts/hml/confirmed-finish-ingress.test.mjs')],{stdio:'inherit',env:{...process.env,APOIS_FINISH_POLICY:policy}});
console.log('HML_CONFIRMED_FINISH_INGRESS_STAGED_ORIGINAL_CALLBACK_REUSED_ACTIVATION_DISABLED');
