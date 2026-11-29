// Disposable original Motorista HML; never forward PIN to native or add RPC.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const root=realpathSync(process.argv[2]);
assert.equal(root,join(realpathSync(process.env.RUNNER_TEMP),'apois-qa290-web/.work/partner-motorista'));
const lib=join(root,'src/lib/apois-navigation-lab');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'boarding guard anchor: '+a);return s.replace(a,()=>b)};
const read=p=>readFileSync(p,'utf8'),write=(p,s)=>writeFileSync(p,s);
const policy=join(lib,'confirmed-navigation-launch.mjs');let s=read(policy);
s=once(s,'#manualFinish=null; #pinHandoff=null;','#manualFinish=null; #pinHandoff=null; #boarding=null;');
s=once(s,'  async runManualFinish(rideId,work){',`  // Preserve the original PIN callbacks, but do not let delayed GPS or
  // arrival results authorize a start after account/ride changes.
  // This guard has no PIN, position, price, credentials or mutation API.
  async runBoarding(rideId,work){
    if(typeof work!=="function")throw Error("Invalid boarding callback");
    if(!this.#enabled)return work(async()=>{},undefined);
    if(!uuid(rideId)||this.#boarding||this.#busy||this.#native||this.#closing||
       this.#blocked||this.#external||this.#pinHandoff||this.#manualFinish)
      throw Error("Aguarde a confirmação da navegação antes de iniciar.");
    const ticket={epoch:this.#epoch};this.#boarding=ticket;
    let identity=null;
    const current=()=>this.#boarding===ticket&&this.#epoch===ticket.epoch&&
      !this.#native&&!this.#closing&&!this.#blocked;
    const check=async(stage)=>{
      if(!current()||!["BOARDING","ARRIVED","TRIP"].includes(stage))throw Error("Confira a corrida atual.");
      const p=await this.verify({rideId,phase:stage==="TRIP"?"TRIP":"BOARDING"});
      const allowed=stage==="TRIP"?["em_viagem"]:stage==="ARRIVED"?["motorista_chegou"]:["motorista_a_caminho","motorista_chegou"];
      if(!current()||p?.row?.id!==rideId||!allowed.includes(p.row.status)||
         p.row.category!=="carros"||!uuid(p.identity?.authUserId)||!uuid(p.identity?.profileUserId)||!uuid(p.identity?.driverId)||
         p.row.driver_id!==p.identity.driverId||p.row.accepted_driver_id!==p.identity.driverId||
         identity&&["authUserId","profileUserId","driverId"].some(k=>identity[k]!==p.identity[k]))
        throw Error("Confira a corrida atual. Não repita a operação sem confirmação.");
      identity??=Object.freeze({...p.identity});
    };
    try{
      await check("BOARDING");
      if(!current())throw Error("Confira a corrida atual.");
      return await work(check,current);
    }finally{if(this.#boarding===ticket)this.#boarding=null;}
  }
  async runManualFinish(rideId,work){`);
s=once(s,'this.#blocked||this.#external||this.#manualFinish||this.#pinHandoff)','this.#blocked||this.#external||this.#manualFinish||this.#pinHandoff||this.#boarding)');
s=once(s,'this.#closing||this.#external||this.#manualFinish||this.#pinHandoff)','this.#closing||this.#external||this.#manualFinish||this.#pinHandoff||this.#boarding)');
s=once(s,'this.#external||this.#manualFinish||this.#pinHandoff)return "busy";','this.#external||this.#manualFinish||this.#pinHandoff||this.#boarding)return "busy";');
write(policy,s);
const types=join(lib,'confirmed-navigation-launch.d.mts');
write(types,once(read(types),'  runManualFinish(rideId:string,','  runBoarding(rideId:string,work:(check:(stage:"BOARDING"|"ARRIVED"|"TRIP")=>Promise<void>,current?:()=>boolean)=>Promise<void>):Promise<void>;\n  runManualFinish(rideId:string,'));
const host=join(lib,'host.ts');
write(host,once(read(host),'export function runConfirmedManualFinish(', `export function runConfirmedBoarding(rideId:string,category:string|null|undefined,work:(check:(stage:"BOARDING"|"ARRIVED"|"TRIP")=>Promise<void>,current?:()=>boolean)=>Promise<void>):Promise<void>{
  if(!confirmedNavigationEnabled()||category!=="carros")return work(async()=>{},undefined);
  return launch.runBoarding(rideId,work);
}
export function runConfirmedManualFinish(`));
const app=join(root,'src/routes/motorista.app.tsx');let a=read(app);
a=once(a,'runConfirmedManualFinish,bindConfirmedPinHandler}','runConfirmedManualFinish,bindConfirmedPinHandler,runConfirmedBoarding}');
const begin=a.indexOf('<ApoisPickupPin key={active.id}');
const end=a.indexOf('        }}/> ',begin)>=0?a.indexOf('        }}/> ',begin):a.indexOf('        }}/>',begin);
assert.ok(begin>=0&&end>begin);
let pin=a.slice(begin,end);
assert.ok(a.includes('const onDriverPush = () => { void resyncDriverRides(); };'),'original ride resync must exist');
pin=once(pin,'          if(ride.status==="motorista_a_caminho"){','          let attemptedConfirmedStart=false;\n          try { await runConfirmedBoarding(ride.id,ride.category,async(check,current)=>{\n          if(ride.status==="motorista_a_caminho"){');
pin=once(pin,'            try{await callArrive({data:{rideId:ride.id}});}','            await check("BOARDING");\n            if(current&&(!current()||activeRef.current?.id!==ride.id))throw Error("Confira a corrida atual.");\n            try{await callArrive({data:{rideId:ride.id}});}');
pin=once(pin,'          await callStart({data:{rideId:ride.id,safety_code:code}});','          await check("ARRIVED");\n          if(current&&(!current()||activeRef.current?.id!==ride.id))throw Error("Confira a corrida atual.");\n          attemptedConfirmedStart=Boolean(current);\n          await callStart({data:{rideId:ride.id,safety_code:code}});\n          await check("TRIP");\n          if(current&&(!current()||activeRef.current?.id!==ride.id))throw Error("Confira a corrida atual.");\n          }); } catch(error) {\n            if(attemptedConfirmedStart){\n              // Existing resync is a read; never send a second PIN or launch from ambiguity.\n              window.dispatchEvent(new CustomEvent("apois:driver-push",{detail:{ride_id:ride.id,event:"ride.start.reconcile"}}));\n            }\n            throw error;\n          }');
a=a.slice(0,begin)+pin+a.slice(end);
write(app,a);
execFileSync(process.execPath,['--test',join(process.env.GITHUB_WORKSPACE,'hml-scripts/scripts/hml/confirmed-boarding-guard.test.mjs')],{stdio:'inherit',env:{...process.env,APOIS_BOARDING_POLICY:policy}});
console.log('HML_BOARDING_GUARD_ORIGINAL_GPS_PIN_AND_SERVER_CALLBACKS');
