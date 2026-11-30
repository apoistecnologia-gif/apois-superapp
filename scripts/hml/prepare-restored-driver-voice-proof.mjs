// HML-only WebView proof. No bridge argument can authorize native speech.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
const root=realpathSync(process.argv[2]),temp=realpathSync(process.env.RUNNER_TEMP);
assert.equal(root,join(temp,'apois-qa290-web/.work/partner-motorista'));
const path=join(root,'src/lib/voiceNav.ts');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,()=>b)};
let s=readFileSync(path,'utf8');
s=once(s,'let confirmedVoiceScope: {ready:boolean} | null=null;',`let confirmedVoiceScope: {ready:boolean;id:string|null;esriId:string|null} | null=null;
// Read-only status from the actual bundled WebView. Native reads it itself;
// no JS-to-native request grants speech. Scope identity is ephemeral.
function readConfirmedVoiceProof():string|null{
  const speech=synth();
  const scope=confirmedVoiceScope;
  if(!scope?.ready||!scope.id||!enabled||stopPending||stopFailed||ordinaryReset||
     !speech||speech.speaking!==false||speech.pending!==false)return null;
  return scope.id;
}
// Map display and audio are separate permissions. The legacy voice-only
// descriptor is unchanged. This descriptor is read only by the Esri host.
function readEsriVoiceProof():string|null{
  const speech=synth(),scope=confirmedVoiceScope;
  if(!scope?.ready||!scope.esriId||stopPending||stopFailed||ordinaryReset||
     !speech||speech.speaking!==false||speech.pending!==false)return null;
  return scope.esriId+"|"+(enabled?"VOICE":"SILENT");
}
function installConfirmedVoiceProof(){
  try{
    if(typeof window==="undefined"||window.location.origin!=="https://localhost")return false;
    const descriptor=Object.getOwnPropertyDescriptor(window,"__apoisHmlVoiceProof");
    if(descriptor&&descriptor.value!==readConfirmedVoiceProof)return false;
    if(!descriptor)Object.defineProperty(window,"__apoisHmlVoiceProof",{value:readConfirmedVoiceProof,writable:false,configurable:false});
    const esri=Object.getOwnPropertyDescriptor(window,"__apoisHmlEsriVoiceProof");
    if(esri&&esri.value!==readEsriVoiceProof)return false;
    if(!esri)Object.defineProperty(window,"__apoisHmlEsriVoiceProof",{value:readEsriVoiceProof,writable:false,configurable:false});
    return true;
  }catch{return false;}
}`);
s=once(s,'export async function beginConfirmedVoiceHandoff():Promise<(()=>void)|null>{','export async function beginConfirmedVoiceHandoff(request?:{rideId:string;phase:"PICKUP"|"TRIP"}):Promise<(()=>void)|null>{');
s=once(s,'  const scope={ready:false};',`  let id:string|null=null;
  try{if(installConfirmedVoiceProof())id=globalThis.crypto.randomUUID();}catch{/* silent navigation */}
  const reference=request&&typeof request.rideId==="string"&&/^[0-9a-f-]{36}$/i.test(request.rideId)&&(request.phase==="PICKUP"||request.phase==="TRIP")&&id?id+"|"+request.rideId+"|"+request.phase:null;
  const scope={ready:false,id:reference,esriId:reference};`);
s=once(s,'export function setVoiceEnabled(v: boolean) {','export function setVoiceEnabled(v: boolean) {\\n  if(!v&&confirmedVoiceScope)confirmedVoiceScope.id=null;'.replace('\\n','\n'));
writeFileSync(path,s);
const launchPath=join(root,'src/lib/apois-navigation-lab/confirmed-navigation-launch.mjs');
writeFileSync(launchPath,once(readFileSync(launchPath,'utf8'),'releaseAudio=await this.prepareAudio();','releaseAudio=await this.prepareAudio({rideId,phase});'));
const declaration=join(root,'src/lib/apois-navigation-lab/confirmed-navigation-launch.d.mts');
writeFileSync(declaration,once(readFileSync(declaration,'utf8'),'prepareAudio?:()=>Promise<(()=>void)|null>','prepareAudio?:(request:Request)=>Promise<(()=>void)|null>'));
const dir=join(temp,'restored-voice-proof-test');mkdirSync(dir);
writeFileSync(join(dir,'voiceNav.ts'),once(s,'from "@capacitor/core"','from "./stub.mjs"'));
writeFileSync(join(dir,'stub.mjs'),'export const Capacitor={isNativePlatform:()=>true,getPlatform:()=>"android"};export const registerPlugin=()=>globalThis.__plugin;');
const storage=new Map();
let stopped=true,wait=null;
globalThis.__plugin={prime:async()=>({ready:true}),stop:async()=>wait?wait:({stopped}),speak:async()=>({spoken:true})};
const speech={speaking:false,pending:false,cancel(){},getVoices:()=>[]};
globalThis.window={location:{origin:"https://localhost"},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))},speechSynthesis:speech};
const voice=await import(join(dir,'voiceNav.ts'));
let resolve;wait=new Promise(r=>resolve=r);
const request={rideId:'00000000-0000-4000-8000-000000000004',phase:'TRIP'};
const starting=voice.beginConfirmedVoiceHandoff(request);
assert.equal(window.__apoisHmlVoiceProof(),null);
resolve({stopped:true});const release=await starting;wait=null;
const scope=window.__apoisHmlVoiceProof();assert.match(scope.split('|')[0],/^[0-9a-f-]{36}$/);assert.equal(scope.split('|').slice(1).join('|'),request.rideId+'|TRIP');
speech.pending=true;assert.equal(window.__apoisHmlVoiceProof(),null);speech.pending=false;
speech.speaking=true;assert.equal(window.__apoisHmlVoiceProof(),null);speech.speaking=false;
assert.equal(window.__apoisHmlVoiceProof(),scope);
assert.equal(window.__apoisHmlEsriVoiceProof(),scope+"|VOICE");
voice.setVoiceEnabled(false);assert.equal(window.__apoisHmlVoiceProof(),null);
await new Promise(r=>setImmediate(r));voice.setVoiceEnabled(true);
assert.equal(window.__apoisHmlVoiceProof(),null,'mute cannot restore old permission');
release();assert.equal(window.__apoisHmlVoiceProof(),null);
stopped=false;assert.equal(await voice.beginConfirmedVoiceHandoff(),null);
assert.equal(window.__apoisHmlVoiceProof(),null);stopped=true;
const second=await voice.beginConfirmedVoiceHandoff({...request,phase:'PICKUP'});assert.equal(typeof second,'function');
const secondId=window.__apoisHmlVoiceProof();assert.notEqual(secondId,scope);assert.equal(secondId.split('|').slice(1).join('|'),request.rideId+'|PICKUP');
release();assert.equal(window.__apoisHmlVoiceProof(),secondId);
second();assert.equal(window.__apoisHmlVoiceProof(),null);
assert.equal(storage.get("apois:motorista:voice-enabled"),"true");
voice.setVoiceEnabled(false);await new Promise(r=>setImmediate(r));
const silent=await voice.beginConfirmedVoiceHandoff(request);
assert.equal(typeof silent,'function');
assert.equal(window.__apoisHmlVoiceProof(),null);
assert.match(window.__apoisHmlEsriVoiceProof(),/\\|TRIP\\|SILENT$/);
speech.pending=true;assert.equal(window.__apoisHmlEsriVoiceProof(),null);speech.pending=false;
silent();assert.equal(window.__apoisHmlEsriVoiceProof(),null);
assert.equal(storage.get("apois:motorista:voice-enabled"),"false");
console.log('HML_WEB_VOICE_PROOF_OK_ACK_MUTE_PENDING_STALE_RELEASE');
