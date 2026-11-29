// HML pickup-to-original-PIN handoff; PIN remains in the existing WebView.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const root=realpathSync(process.argv[2]);
assert.equal(root,join(realpathSync(process.env.RUNNER_TEMP),'apois-qa290-web/.work/partner-motorista'));
const lib=join(root,'src/lib/apois-navigation-lab');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'PIN handoff anchor: '+a);return s.replace(a,()=>b)};
const read=p=>readFileSync(p,'utf8'),write=(p,s)=>writeFileSync(p,s);
const proof=join(lib,'driver-proof-reader.mjs');
let p=read(proof);
p=once(p,"PICKUP:'motorista_a_caminho',TRIP:'em_viagem'","PICKUP:['motorista_a_caminho'],TRIP:['em_viagem'],BOARDING:['motorista_a_caminho','motorista_chegou']");
p=once(p,'row.status!==phaseStatus[phase]','!phaseStatus[phase].includes(row.status)');
write(proof,p);
const policy=join(lib,'confirmed-navigation-launch.mjs');
let s=read(policy);
s=once(s,'#finishAttempts=new Map(); #manualFinish=null;','#finishAttempts=new Map(); #manualFinish=null; #pinHandoff=null;');
s=once(s,'canOpenNative,handleFinish})','canOpenNative,handleFinish,handlePin})');
s=once(s,'this.handleFinish=handleFinish;','this.handleFinish=handleFinish;this.handlePin=handlePin;');
s=once(s,'    if(!this.#enabled||!n||!n.dispatcher||event?.action!=="FINISH"||','    if(event?.action==="OPEN_PIN")return this.#openOriginalPin(event,n);\n    if(!this.#enabled||!n||!n.dispatcher||event?.action!=="FINISH"||');
s=once(s,'  // Existing web UI and native FINISH share the same in-process admission.',`  // No ride mutation. Confirm exact assignment, close the navigation Activity,
  // reverify and open the ride-scoped original PIN only after destruction ACK.
  async #openOriginalPin(event,n){
    if(!this.#enabled||!n||n.phase!=="PICKUP"||this.#pinHandoff||this.#busy||
       this.#closing||this.#blocked||this.#external||typeof this.handlePin!=="function"||
       Object.keys(event).length!==4||event.sessionId!==n.id||
       event.rideId!==n.rideId||event.revision!==n.revision)return "ignored";
    const ticket={epoch:this.#epoch};this.#pinHandoff=ticket;
    const matches=p=>p?.row?.id===n.rideId&&
      ["motorista_a_caminho","motorista_chegou"].includes(p.row.status)&&
      p.row.category==="carros"&&p.row.driver_id===n.identity.driverId&&
      p.row.accepted_driver_id===n.identity.driverId&&
      ["authUserId","profileUserId","driverId"].every(k=>p.identity?.[k]===n.identity[k]);
    try{
      const before=await this.verify({rideId:n.rideId,phase:"BOARDING"});
      if(!matches(before)||this.#pinHandoff!==ticket||this.#native!==n||this.#epoch!==ticket.epoch)return "stale";
      const closed=await this.invalidate();
      const current=()=>this.#pinHandoff===ticket&&this.#epoch===ticket.epoch+1&&
        !this.#native&&!this.#closing&&!this.#blocked&&!this.#busy&&!this.#external;
      if(!closed||!current())return "uncertain";
      const after=await this.verify({rideId:n.rideId,phase:"BOARDING"});
      if(!current()||!matches(after))return "stale";
      return this.handlePin(n.rideId,current)===true?"handled":"rejected";
    }catch{return "failed";}
    finally{if(this.#pinHandoff===ticket)this.#pinHandoff=null;}
  }
  // Existing web UI and native FINISH share the same in-process admission.`);
s=once(s,'this.#blocked||this.#external||this.#manualFinish)','this.#blocked||this.#external||this.#manualFinish||this.#pinHandoff)');
s=once(s,'this.#closing||this.#external||this.#manualFinish)','this.#closing||this.#external||this.#manualFinish||this.#pinHandoff)');
s=once(s,'this.#external||this.#manualFinish)return "busy";','this.#external||this.#manualFinish||this.#pinHandoff)return "busy";');
write(policy,s);
const proofTypes=join(lib,'driver-proof-reader.d.mts');
write(proofTypes,once(read(proofTypes),'phase:ConfirmedPhase})','phase:ConfirmedPhase|"BOARDING"})'));
const types=join(lib,'confirmed-navigation-launch.d.mts');
let d=read(types);
d=once(d,'verify:(r:Request)=>Promise<ConfirmedLaunchProof|null>','verify:(r:Request|{rideId:string;phase:"BOARDING"})=>Promise<ConfirmedLaunchProof|null>');
d=once(d,'handleFinish?:(rideId:string,current:()=>boolean)=>Promise<boolean>','handleFinish?:(rideId:string,current:()=>boolean)=>Promise<boolean>;handlePin?:(rideId:string,current:()=>boolean)=>boolean');
write(types,d);
const host=join(lib,'host.ts');let h=read(host);
h=once(h,'let finishHandler:ConfirmedFinishHandler|null=null;',`let finishHandler:ConfirmedFinishHandler|null=null;
type ConfirmedPinHandler=(rideId:string,current:()=>boolean)=>boolean;
let pinHandler:ConfirmedPinHandler|null=null;
export function bindConfirmedPinHandler(handler:ConfirmedPinHandler):()=>void{
  if(!EXPERIMENTAL_INTERNAL_NAVIGATION)return ()=>{};
  pinHandler=handler;
  return ()=>{if(pinHandler===handler)pinHandler=null;};
}`);
h=once(h,'  handleFinish:async(rideId,current)=>finishHandler?finishHandler(rideId,current):false,','  handleFinish:async(rideId,current)=>finishHandler?finishHandler(rideId,current):false,\n  handlePin:(rideId,current)=>lifecycleOwner&&pinHandler?pinHandler(rideId,current):false,');
write(host,h);
const app=join(root,'src/routes/motorista.app.tsx');let a=read(app);
a=once(a,'bindConfirmedFinishHandler,runConfirmedManualFinish}','bindConfirmedFinishHandler,runConfirmedManualFinish,bindConfirmedPinHandler}');
a=once(a,'const [qa236PinRideId,setQa236PinRideId]=useState<string|null>(null);',`const [qa236PinRideId,setQa236PinRideId]=useState<string|null>(null);
  const [navigationPinRideId,setNavigationPinRideId]=useState<string|null>(null);
  useEffect(()=>{if(!qa236PinRideId)setNavigationPinRideId(null);},[qa236PinRideId]);`);
a=once(a,'<ApoisPickupPin key={active.id}','<ApoisPickupPin key={active.id} navigationHandoff={navigationPinRideId===active.id}');
assert.ok(a.includes('const qa236PinOpen=Boolean(active && qa236PinRideId===active.id);'));
assert.ok(a.includes('await callStart({data:{rideId:ride.id,safety_code:code}})'));
assert.ok(a.includes('onStartPin={()=>setQa236PinRideId(active.id)}'));
a=once(a,'  async function submitRating() {',`  // Open only the existing ride-scoped four-digit PIN dialog. No native PIN,
  // geolocation override, automatic ride start or separate backend mutation.
  useEffect(()=>bindConfirmedPinHandler((rideId,current)=>{
    const ride=activeRef.current;
    if(!current()||!ride||ride.id!==rideId||!["motorista_a_caminho","motorista_chegou"].includes(ride.status))return false;
    setNavigationPinRideId(rideId);
    setQa236PinRideId(rideId);
    return true;
  }));
  async function submitRating() {`);
write(app,a);
// Only confirmed handoffs get an additional visual stage indicator. The
// original PIN component remains the only input and original callback owner.
const component=join(root,'src/components/ApoisPickupPin.tsx');let ui=read(component);
ui=once(ui,'ApoisPickupPin({onClose,onSubmit}:{','ApoisPickupPin({onClose,onSubmit,navigationHandoff=false}:{\n  navigationHandoff?:boolean;');
ui=once(ui,'        <div className="flex items-center justify-between gap-3">',`        {navigationHandoff&&<div data-apois-navigation-operation="boarding" className="mb-4 rounded-xl border border-[#E2E4E8] bg-[#F8FAFC] px-3 py-2">
          <p className="text-xs font-bold uppercase tracking-wide text-[#C91429]">Navegação APOIS · Embarque</p>
          <p className="mt-1 text-xs text-[#344054]">Confirme o PIN para iniciar a viagem. O trajeto ao destino depende da confirmação do sistema.</p>
        </div>}
        <div className="flex items-center justify-between gap-3">`);
ui=once(ui,'data-apois-qa236-pin-dialog="true"','data-apois-qa236-pin-dialog="true" data-apois-navigation-handoff={navigationHandoff?"true":undefined}');
ui=once(ui,'{navigationHandoff&&<div data-apois-navigation-operation="boarding"',`{navigationHandoff&&<style>{'[data-apois-navigation-handoff="true"] > div { max-height: calc(100dvh - env(safe-area-inset-top)); overflow-y: auto; overscroll-behavior: contain; }'}</style>}
        {navigationHandoff&&<div data-apois-navigation-operation="boarding"`);
for(const keep of ['await onSubmit(pin);onClose();','value={pin}','onConfirm={confirm}','autoComplete="one-time-code"'])assert.ok(ui.includes(keep),keep);
write(component,ui);
execFileSync(process.execPath,['--test',join(process.env.GITHUB_WORKSPACE,'hml-scripts/scripts/hml/confirmed-pin-handoff.test.mjs')],{stdio:'inherit',env:{...process.env,APOIS_PIN_POLICY:policy,APOIS_PIN_PROOF:proof}});
console.log('HML_PIN_HANDOFF_REUSES_ORIGINAL_RIDE_SCOPED_DIALOG_NO_PIN_IN_BRIDGE');
