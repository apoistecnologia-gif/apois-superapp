// BHO400 candidate only. Apply after BHO295 and BHO300 in disposable Motorista source.
// Does not install a local routing engine, change GPS providers, or authorize offline mutations.
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const gate="previewTargetKey&&roadPreviewKey.current===previewTargetKey&&guidanceRoute?.key===previewTargetKey&&typeof navigator!==\"undefined\"&&navigator.onLine&&!pickupAtSamePoint&&roadFixIsCurrent(position,roadFix,Date.now())?";
const voice="guidanceVoiceCue(roadGuidance,previewTargetKey,document.visibilityState===\"visible\"&&navigator.onLine)";
const revisedGate="previewTargetKey&&roadPreviewKey.current===previewTargetKey&&guidanceRoute?.key===previewTargetKey&&!pickupAtSamePoint&&roadFixIsCurrent(position,roadFix,Date.now())?";
const revisedVoice="guidanceVoiceCue(roadGuidance,previewTargetKey,document.visibilityState===\"visible\")";
const required=["if(!navigator.onLine){","previewTargetRef.current!==routeRequestKey||!navigator.onLine||!roadFixIsCurrent","const rawRoadGuidance=stopGuidance(","guidanceRecovery.count>=2","const roadGuidance=rawRoadGuidance","const instruction=guidance?.instruction??status??\"Aguardando orientação da rota\";","routeStatus={!navigator.onLine?\"Sem conexão\":","completeDriverWithIntent"];
const banner="const instruction=guidance?.instruction??status??\"Aguardando orientação da rota\";";
const newBanner="const instruction=guidance?guidance.instruction+(status===\"Sem conexão\"?\" · Sem conexão\":\"\"):status??\"Aguardando orientação da rota\";";
export function patchOfflineGuidance(source){
 if(typeof source!=="string"||source.length>4*1024*1024||source.includes("APOIS_BHO400_LOCAL_GUIDANCE"))throw Error("BHO400 input rejected");
 for(const token of required)if(!source.includes(token))throw Error("BHO400 missing boundary: "+token);
 let out=source;
 for(const [before,after] of [[gate,revisedGate],[voice,revisedVoice],[banner,newBanner]]){if(out.split(before).length!==2)throw Error("BHO400 anchor drift: "+before);out=out.replace(before,()=>after);}
 return "// APOIS_BHO400_LOCAL_GUIDANCE — existing verified route only; network mutations remain guarded.\n"+out;
}
function runTests(){
 const fixture=[...required,gate,voice].join("\n");
 const out=patchOfflineGuidance(fixture);
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 let count=0;const test=(name,fn)=>{fn();count++;};
 test("local guidance independent of network",()=>check(out.includes(revisedGate)&&!out.includes(gate),"local gate"));
 test("voice independent of network",()=>check(out.includes(revisedVoice)&&!out.includes(voice),"voice"));
 test("scope and freshness preserved",()=>check(out.includes("guidanceRoute?.key===previewTargetKey&&!pickupAtSamePoint&&roadFixIsCurrent"),"scope"));
 test("network request and stale reply guards retained",()=>check(out.includes(required[0])&&out.includes(required[1]),"network boundaries"));
 test("recovery and server action preserved",()=>check(out.includes(required[3])&&out.includes(required[7]),"recovery/authority"));
 test("offline banner still visible alongside valid instruction",()=>check(out.includes(newBanner)&&out.includes(required[6]),"banner"));
 const rejects=(x)=>{let rejected=false;try{patchOfflineGuidance(x)}catch{rejected=true}check(rejected,"invalid input accepted")};
 test("missing anchor rejected",()=>rejects(fixture.replace(gate,"")));
 test("duplicate anchor rejected",()=>rejects(fixture+"\n"+gate));
 test("reapplying rejected",()=>rejects(out));
 test("missing server boundary rejected",()=>rejects(fixture.replace(required[7],"")));
 return count;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv[2]==="--self-test"){console.log("BHO400_LOCAL_GUIDANCE_TRANSFORM_"+runTests()+"_TESTS_OK_NO_INTEGRATION");}
 else{
  const root=realpathSync(process.argv[2]);
  if(!root.replaceAll("\\","/").endsWith("/.work/partner-motorista"))throw Error("disposable Motorista only");
  const p=join(root,"src/routes/motorista.app.tsx"),st=lstatSync(p);
  if(!st.isFile()||st.isSymbolicLink()||st.size>4*1024*1024||!realpathSync(p).startsWith(root+"/"))throw Error("unsafe input");
  writeFileSync(p,patchOfflineGuidance(readFileSync(p,"utf8")));
  console.log("BHO400_LOCAL_GUIDANCE_OVERLAY_APPLIED_NO_EMISSION");
 }
}
