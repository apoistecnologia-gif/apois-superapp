// HML-only WebView proof. No bridge argument can authorize native speech.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
const root=realpathSync(process.argv[2]),temp=realpathSync(process.env.RUNNER_TEMP);
assert.equal(root,join(temp,'apois-qa290-web/.work/partner-motorista'));
const path=join(root,'src/lib/voiceNav.ts');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,()=>b)};
let s=readFileSync(path,'utf8');
s=once(s,'let confirmedVoiceScope: {ready:boolean} | null=null;',`let confirmedVoiceScope: {ready:boolean;id:string|null} | null=null;
// Read-only status from the actual bundled WebView. Native reads it itself;
// no JS-to-native request grants speech. Scope identity is ephemeral.
function readConfirmedVoiceProof():string|null{
  const speech=synth();
  const scope=confirmedVoiceScope;
  if(!scope?.ready||!scope.id||!enabled||stopPending||stopFailed||ordinaryReset||
     !speech||speech.speaking!==false||speech.pending!==false)return null;
  return scope.id;
}
function installConfirmedVoiceProof(){
  try{
    if(typeof window==="undefined"||window.location.origin!=="https://localhost")return false;
    const descriptor=Object.getOwnPropertyDescriptor(window,"__apoisHmlVoiceProof");
    if(descriptor)return descriptor.value===readConfirmedVoiceProof;
    Object.defineProperty(window,"__apoisHmlVoiceProof",{value:readConfirmedVoiceProof,writable:false,configurable:false});
    return true;
  }catch{return false;}
}`);
s=once(s,'  const scope={ready:false};',`  let id:string|null=null;
  try{if(installConfirmedVoiceProof())id=globalThis.crypto.randomUUID();}catch{/* silent navigation */}
  const scope={ready:false,id};`);
s=once(s,'export function setVoiceEnabled(v: boolean) {','export function setVoiceEnabled(v: boolean) {\\n  if(!v&&confirmedVoiceScope)confirmedVoiceScope.id=null;'.replace('\\n','\n'));
writeFileSync(path,s);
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
const starting=voice.beginConfirmedVoiceHandoff();
assert.equal(window.__apoisHmlVoiceProof(),null);
resolve({stopped:true});const release=await starting;wait=null;
const scope=window.__apoisHmlVoiceProof();assert.match(scope,/^[0-9a-f-]{36}$/);
speech.pending=true;assert.equal(window.__apoisHmlVoiceProof(),null);speech.pending=false;
speech.speaking=true;assert.equal(window.__apoisHmlVoiceProof(),null);speech.speaking=false;
assert.equal(window.__apoisHmlVoiceProof(),scope);
voice.setVoiceEnabled(false);assert.equal(window.__apoisHmlVoiceProof(),null);
await new Promise(r=>setImmediate(r));voice.setVoiceEnabled(true);
assert.equal(window.__apoisHmlVoiceProof(),null,'mute cannot restore old permission');
release();assert.equal(window.__apoisHmlVoiceProof(),null);
stopped=false;assert.equal(await voice.beginConfirmedVoiceHandoff(),null);
assert.equal(window.__apoisHmlVoiceProof(),null);stopped=true;
const second=await voice.beginConfirmedVoiceHandoff();assert.equal(typeof second,'function');
const secondId=window.__apoisHmlVoiceProof();assert.notEqual(secondId,scope);
release();assert.equal(window.__apoisHmlVoiceProof(),secondId);
second();assert.equal(window.__apoisHmlVoiceProof(),null);
assert.equal(storage.get("apois:motorista:voice-enabled"),"true");
console.log('HML_WEB_VOICE_PROOF_OK_ACK_MUTE_PENDING_STALE_RELEASE');
