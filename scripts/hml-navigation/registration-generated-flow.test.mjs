// Dynamic tests of generated registration source, with an entirely simulated Supabase client.
// No network, Auth, Storage or actual registration requests.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {stripTypeScriptTypes} from "node:module";
const root=process.env.APOIS_QA_REGISTRATION_WORKSPACE;
assert.ok(root&&root.endsWith("/.work/partner-motorista"),"expected generated isolated driver workspace");
const temp=mkdtempSync(join(tmpdir(),"apois-registration-qa-"));
let source=readFileSync(join(root,"src/lib/driverRegistration.mobile.ts"),"utf8");
const replace=(a,b)=>{assert.equal(source.split(a).length,2,"generated contract drift "+a);source=source.replace(a,()=>b)};
replace('"@/integrations/supabase/client"','"./mock.mjs"');
replace('"@/lib/cpf"','"./mock.mjs"');
for(const f of ["national-municipalities.mjs","profile-municipality.mjs","registration-journal.mjs"]){
 replace('"@/lib/profile-municipality/'+f+'"',JSON.stringify(pathToFileURL(join(root,"src/lib/profile-municipality",f)).href));
}
replace('import.meta.env["VITE_APOIS_PROFILE_MUNICIPALITY_HML"]','globalThis.__apoisRegistrationStructuredFixture ? "true" : "false"');
writeFileSync(join(temp,"registration.mjs"),stripTypeScriptTypes(source,{mode:"strip"}));
writeFileSync(join(temp,"mock.mjs"),[
 'export const state={};',
 'export const normalizeCpf=x=>String(x).replace(/\\D/g,"");',
 'export const isValidCpf=x=>x==="12345678909";',
 'export const supabase={',
 ' auth:{signInWithPassword:async()=>({data:{user:{id:state.actor,email:"fixture@example.invalid"},session:{}},error:null}),',
 ' signUp:async()=>{throw Error("unexpected signUp")},',
 ' getSession:async()=>({data:{session:{user:{id:state.session}}},error:null})},',
 ' storage:{from:bucket=>({upload:async(path,_body,opts)=>{state.uploads.push({bucket,path,opts});if(state.onUpload)await state.onUpload();return {error:null}},',
 ' remove:async()=>{state.removals++;throw Error("unexpected removal")}})},',
 ' rpc:async(name,args)=>{',
 '  if(name==="mobility_user_id")return {data:state.owner,error:null};',
 '  if(name==="driver_get_profile")return {data:state.driver,error:null};',
 '  if(name==="driver_complete_registration_v4"||name==="driver_complete_registration_v3"){',
 '   state.submits++;state.rpcNames.push(name);',
 '   if(state.mode==="known-rejection")return {data:null,error:{code:"22023",message:"invalid_cpf"}};',
 '   if(state.mode==="lost-before-commit")throw Error("network_lost");',
 '   state.driver={id:"synthetic-driver",user_id:state.owner,approval_status:"em_analise",city:args._city,state:args._state,city_ibge_code:args._city_ibge_code,selfie_url:args._selfie_path,cnh_url:args._cnh_path,cnh_back_url:args._cnh_back_path,vehicle_document_url:args._vehicle_document_path,vehicle_photo_url:args._vehicle_photo_path,photo_url:args._photo_path??args._selfie_path};',
 '   if(state.mode==="lost-after-commit")throw Error("network_lost");',
 '   if(state.mode==="session-changed-after-commit")state.session=state.other;' ,
 '   if(state.mode==="wrong-document-response")return {data:{...state.driver,selfie_url:"wrong/path"},error:null};' ,
 '   if(state.mode==="wrong-municipality-response")return {data:{...state.driver,city_ibge_code:"0000000"},error:null};' ,
 '   if(state.mode==="empty-success-response")return {data:null,error:null};' ,
 '   return {data:state.driver,error:null};',
 '  }',
 '  if(name==="apois_submit_driver_vehicle_inspection"){state.inspections++;return {data:{ok:true},error:null}}',
 '  throw Error("unexpected RPC "+name);',
 ' }',
 '};'
].join("\n"));
const {state}=await import(pathToFileURL(join(temp,"mock.mjs")).href);
const actor="00000000-0000-4000-8000-000000000011",other="00000000-0000-4000-8000-000000000012",owner="00000000-0000-4000-8000-000000000001";
let generation=0;
const load=async()=>(await import(pathToFileURL(join(temp,"registration.mjs")).href+"?run="+(++generation))).cadastrarMotoristaMobile;
let local;
function reset(mode,structured=true){
 globalThis.__apoisRegistrationStructuredFixture=structured;
 Object.assign(state,{actor,session:actor,other,owner,mode,driver:null,uploads:[],submits:0,rpcNames:[],removals:0,inspections:0,onUpload:null});
 local=new Map();
 globalThis.window={atob:globalThis.atob,localStorage:{getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v),removeItem:k=>local.delete(k)}};
}
const docs=[["driver-selfies","selfie"],["driver-cnh","cnh"],["driver-cnh","cnh_back"],["vehicle-documents","veiculo"],["vehicle-documents","vehicle_photo"]].map(([bucket,label])=>({bucket,label,fileName:"fixture.jpg",contentType:"image/jpeg",base64:"YQ=="}));
const input={name:"Fixture",email:"fixture@example.invalid",phone:"87999999999",password:"fixture-password",cpf:"12345678909",birth_date:"1990-01-01",city:"Petrolina",state:"PE",city_ibge_code:"2611101",address:"Rua Teste",address_number:"1",province:"Bairro",postal_code:"56300000",declared_monthly_income:1000,category:"motos",vehicle_model:"Moto",vehicle_plate:"ABC1D23",vehicle_color:"Branco",vehicle_year:2020,documents:docs};
test("generated registration confirms documents and clears only own marker",async()=>{
 reset("success");const submit=await load();const result=await submit(input);
 assert.equal(result.ok,true);assert.equal(result.status,"em_analise");assert.equal(state.submits,1);assert.equal(state.uploads.length,6);assert.ok(state.uploads.every(x=>x.opts.upsert===false&&x.path.startsWith(actor+"/")));assert.equal(state.removals,0);assert.equal(local.size,0);
});
test("lost response after commit preserves documents and prevents resubmission after restart",async()=>{
 reset("lost-after-commit");const submit=await load();await assert.rejects(()=>submit(input),/Não foi possível confirmar o resultado/);
 assert.ok(state.driver);assert.equal(state.submits,1);assert.equal(local.size,1);const uploads=state.uploads.length;
 const restarted=await load();await assert.rejects(()=>restarted(input),/já possui cadastro de motorista/i);
 assert.equal(state.submits,1);assert.equal(state.uploads.length,uploads);assert.equal(state.removals,0);
});
test("unknown outcome without visible driver remains blocked after restart",async()=>{
 reset("lost-before-commit");await assert.rejects(()=>(load().then(submit=>submit(input))),/Não foi possível confirmar o resultado/);
 assert.equal(state.driver,null);assert.equal(local.size,1);const uploads=state.uploads.length;
 await assert.rejects(()=>(load().then(submit=>submit(input))),/envio de cadastro sem confirmação/);
 assert.equal(state.submits,1);assert.equal(state.uploads.length,uploads);assert.equal(state.removals,0);
});
test("definitive rejection clears journal and allows corrected retry",async()=>{
 reset("known-rejection");const submit=await load();await assert.rejects(()=>submit(input),/CPF inválido/);
 assert.equal(local.size,0);state.mode="success";assert.equal((await submit(input)).ok,true);assert.equal(state.submits,2);assert.equal(state.removals,0);
});
test("account changes during upload stop before registration RPC",async()=>{
 reset("success");state.onUpload=async()=>{state.session=other};const submit=await load();await assert.rejects(()=>submit(input),/A conta mudou/);
 assert.equal(state.uploads.length,1);assert.equal(state.submits,0);assert.equal(state.removals,0);
});
test("double submit in same runtime does not duplicate uploads",async()=>{
 reset("success");let release,entered;const waiting=new Promise(r=>release=r);const started=new Promise(r=>entered=r);
 state.onUpload=async()=>{entered();await waiting};const submit=await load();const first=submit(input);await started;
 await assert.rejects(()=>submit(input),/cadastro em andamento/);release();assert.equal((await first).ok,true);assert.equal(state.submits,1);assert.equal(state.uploads.length,6);
});
test("invalid municipal combination stops before authentication and upload",async()=>{
 reset("success");const submit=await load();await assert.rejects(()=>submit({...input,state:"PI"}),/Selecione um município válido/);assert.equal(state.uploads.length,0);assert.equal(state.submits,0);
});
test("flag disabled uses only the existing v3 contract",async()=>{
 reset("success",false);const submit=await load();const result=await submit(input);
 assert.equal(result.ok,true);assert.deepEqual(state.rpcNames,["driver_complete_registration_v3"]);assert.equal(local.size,0);assert.equal(state.removals,0);
});
for(const mode of ["wrong-document-response","wrong-municipality-response","empty-success-response","session-changed-after-commit"]){
 test("unconfirmed success response: "+mode,async()=>{
  reset(mode);const submit=await load();await assert.rejects(()=>submit(input),/Não foi possível confirmar o resultado/);
  assert.ok(state.driver);assert.equal(state.submits,1);assert.equal(state.inspections,0);assert.equal(state.removals,0);assert.equal(local.size,1);
 });
}
test("legacy v3 lost response retains the journal without fallback to v4",async()=>{
 reset("lost-after-commit",false);const submit=await load();await assert.rejects(()=>submit(input),/Não foi possível confirmar o resultado/);
 assert.deepEqual(state.rpcNames,["driver_complete_registration_v3"]);assert.equal(local.size,1);assert.equal(state.removals,0);
});
test("a second runtime cannot upload while an earlier attempt is uploading",async()=>{
 reset("success");let release,entered;const waiting=new Promise(r=>release=r);const started=new Promise(r=>entered=r);
 state.onUpload=async()=>{entered();await waiting};const firstSubmit=await load(),secondSubmit=await load();const first=firstSubmit(input);await started;
 try{await assert.rejects(()=>secondSubmit(input),/envio de cadastro sem confirmação/);assert.equal(state.uploads.length,1);}
 finally{release();}
 assert.equal((await first).ok,true);assert.equal(state.submits,1);assert.equal(state.uploads.length,6);
});
test("pre-dispatch upload failure clears only its own reservation without deleting documents",async()=>{
 reset("success");state.onUpload=async()=>{throw Error("upload interrupted")};const submit=await load();
 await assert.rejects(()=>submit(input),/upload interrupted/);assert.equal(state.submits,0);assert.equal(state.removals,0);assert.equal(local.size,0);
 state.onUpload=null;assert.equal((await submit(input)).ok,true);
});
test("lost reservation during upload prevents RPC dispatch",async()=>{
 reset("success");state.onUpload=async()=>{local.clear()};const submit=await load();
 await assert.rejects(()=>submit(input),/envio de cadastro sem confirmação/);assert.equal(state.submits,0);assert.equal(state.removals,0);
});
test.after(()=>{rmSync(temp,{recursive:true,force:true});delete globalThis.window;delete globalThis.__apoisRegistrationStructuredFixture;});
