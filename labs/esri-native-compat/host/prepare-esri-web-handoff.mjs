// Applied only to the disposable, original Motorista controller after all
// existing boarding/finish/rating guards. No new RPC or enabled feature.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=realpathSync(process.argv[2]);
assert.equal(root,join(realpathSync(process.env.RUNNER_TEMP),'apois-qa290-web/.work/partner-motorista'));
const lib=join(root,'src/lib/apois-navigation-lab');
const read=p=>readFileSync(p,'utf8'),write=(p,s)=>writeFileSync(p,s);
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Esri original UI anchor: '+a);return s.replace(a,()=>b)};
const policy=join(lib,'confirmed-navigation-launch.mjs');
let s=read(policy);
s=once(s,'canOpenNative,handleFinish,handlePin})','canOpenNative,handleFinish,handlePin,handleEsriReturn})');
s=once(s,'this.handlePin=handlePin;','this.handlePin=handlePin;this.handleEsriReturn=handleEsriReturn;');
s=once(s,'    if(event?.action==="OPEN_PIN")return this.#openOriginalPin(event,n);',`    if(event?.action==="OPEN_PIN")return this.#openOriginalPin(event,n);
    if(["ESRI_OPEN_FINISH","ESRI_OPEN_RATING","ESRI_RETURN_EXTERNAL"].includes(event?.action))
      return this.#returnFromEsri(event,n);`);
s=once(s,'  // Existing web UI and native FINISH share the same in-process admission.',`  // Esri requests reveal the original UI only, never the legacy FINISH
  // dispatcher. An actual finalization requires the existing user action.
  async #returnFromEsri(event,n){
    if(!this.#enabled||!n||this.#pinHandoff||this.#busy||this.#closing||this.#blocked||
       this.#external||this.#manualFinish||this.#boarding||typeof this.handleEsriReturn!=="function"||
       Object.keys(event).length!==4||event.sessionId!==n.id||event.rideId!==n.rideId||event.revision!==n.revision)return "ignored";
    const action=event.action;
    if(action!=="ESRI_RETURN_EXTERNAL"&&n.phase!=="TRIP")return "ignored";
    const phase=action==="ESRI_OPEN_RATING"?"COMPLETED":n.phase==="PICKUP"?"BOARDING":"TRIP";
    const states=phase==="COMPLETED"?["finalizada"]:phase==="BOARDING"?["motorista_a_caminho","motorista_chegou"]:["em_viagem"];
    const matches=p=>p?.row?.id===n.rideId&&states.includes(p.row.status)&&p.row.category==="carros"&&
      p.row.driver_id===n.identity.driverId&&p.row.accepted_driver_id===n.identity.driverId&&
      ["authUserId","profileUserId","driverId"].every(k=>p.identity?.[k]===n.identity[k]);
    const ticket={epoch:this.#epoch};this.#pinHandoff=ticket;
    try{
      const before=await this.verify({rideId:n.rideId,phase});
      if(!matches(before)||this.#pinHandoff!==ticket||this.#native!==n||this.#epoch!==ticket.epoch)return "stale";
      const closed=await this.invalidate();
      const current=()=>this.#pinHandoff===ticket&&this.#epoch===ticket.epoch+1&&
        !this.#native&&!this.#closing&&!this.#blocked&&!this.#busy&&!this.#external&&!this.#manualFinish&&!this.#boarding;
      if(!closed||!current())return "uncertain";
      const after=await this.verify({rideId:n.rideId,phase});
      if(!current()||!matches(after))return "stale";
      return this.handleEsriReturn(action,n.rideId,n.phase,current)===true?"handled":"rejected";
    }catch{return "failed";}
    finally{if(this.#pinHandoff===ticket)this.#pinHandoff=null;}
  }
  // Existing web UI and native FINISH share the same in-process admission.`);
write(policy,s);
const types=join(lib,'confirmed-navigation-launch.d.mts');
write(types,once(read(types),'handlePin?:(rideId:string,current:()=>boolean)=>boolean','handlePin?:(rideId:string,current:()=>boolean)=>boolean;handleEsriReturn?:(action:"ESRI_OPEN_FINISH"|"ESRI_OPEN_RATING"|"ESRI_RETURN_EXTERNAL",rideId:string,phase:ConfirmedPhase,current:()=>boolean)=>boolean'));
const host=join(lib,'host.ts');let h=read(host);
h=once(h,'let pinHandler:ConfirmedPinHandler|null=null;',`let pinHandler:ConfirmedPinHandler|null=null;
type EsriReturnHandler=(action:"ESRI_OPEN_FINISH"|"ESRI_OPEN_RATING"|"ESRI_RETURN_EXTERNAL",rideId:string,phase:ConfirmedPhase,current:()=>boolean)=>boolean;
let esriReturnHandler:EsriReturnHandler|null=null;
export function bindEsriReturnHandler(handler:EsriReturnHandler):()=>void{
  if(!EXPERIMENTAL_INTERNAL_NAVIGATION)return ()=>{};
  esriReturnHandler=handler;
  return ()=>{if(esriReturnHandler===handler)esriReturnHandler=null;};
}`);
h=once(h,'  handlePin:(rideId,current)=>lifecycleOwner&&pinHandler?pinHandler(rideId,current):false,','  handlePin:(rideId,current)=>lifecycleOwner&&pinHandler?pinHandler(rideId,current):false,\n  handleEsriReturn:(action,rideId,phase,current)=>lifecycleOwner&&esriReturnHandler?esriReturnHandler(action,rideId,phase,current):false,');
write(host,h);
const app=join(root,'src/routes/motorista.app.tsx');let a=read(app);
a=once(a,'runConfirmedManualFinish,bindConfirmedPinHandler,runConfirmedBoarding}','runConfirmedManualFinish,bindConfirmedPinHandler,runConfirmedBoarding,bindEsriReturnHandler}');
a=once(a,'  async function submitRating() {',`  // The original UI remains mounted behind the native overlay.
  // Do not call complete, arrive, start, rate or an external navigator here.
  useEffect(()=>bindEsriReturnHandler((action,rideId,phase,current)=>{
    if(!current())return false;
    if(action==="ESRI_OPEN_RATING")return phase==="TRIP"&&ratingRef.current?.id===rideId;
    const ride=activeRef.current;
    if(!ride||ride.id!==rideId||ride.category!=="carros")return false;
    if(action==="ESRI_OPEN_FINISH")return phase==="TRIP"&&ride.status==="em_viagem";
    return phase==="TRIP"?ride.status==="em_viagem":["motorista_a_caminho","motorista_chegou"].includes(ride.status);
  }));
  async function submitRating() {`);
write(app,a);
assert.ok(h.includes('const EXPERIMENTAL_INTERNAL_NAVIGATION:boolean=false'));
execFileSync(process.execPath,['--test',join(dirname(fileURLToPath(import.meta.url)),'esri-web-handoff.test.mjs')],{stdio:'inherit',env:{...process.env,APOIS_ESRI_WEB_POLICY:policy}});
console.log('HML_ESRI_ORIGINAL_WEB_HANDOFF_STAGED_DISABLED_NO_MUTATION');
