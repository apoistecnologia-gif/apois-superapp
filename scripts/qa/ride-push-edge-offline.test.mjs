// Exercise the exact versioned Edge handler. No credentials, network, deploy, or real push.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {stripTypeScriptTypes} from "node:module";
const dir=mkdtempSync(join(tmpdir(),"apois-push-offline-"));
let source=readFileSync(new URL("../../supabase/functions/send-ride-push/index.ts",import.meta.url),"utf8");
function one(a,b){assert.equal(source.split(a).length,2,"fixture anchor drift "+a);source=source.replace(a,()=>b)}
one('import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";','import {createClient,fetch,Deno} from "./mock.mjs";');
one('import { importPKCS8, SignJWT } from "npm:jose@5.9.6";','import {importPKCS8,SignJWT} from "./mock.mjs";');
one('import { getCorsHeaders } from "./cors.ts";','const getCorsHeaders=()=>({});');
one('from "./scope-policy.ts";','from '+JSON.stringify(new URL("../../supabase/functions/send-ride-push/scope-policy.ts",import.meta.url).href)+';');
writeFileSync(join(dir,"edge.mjs"),stripTypeScriptTypes(source,{mode:"strip"}));
writeFileSync(join(dir,"mock.mjs"),`
export const state={};
const config={project_id:"fixture-project",client_email:"fixture@example.invalid",private_key:"-----BEGIN PRIVATE KEY-----\\nsynthetic\\n-----END PRIVATE KEY-----"};
const env={SUPABASE_URL:"https://fixture.invalid",SUPABASE_SERVICE_ROLE_KEY:"fixture-only",SUPABASE_ANON_KEY:"fixture-anon",FIREBASE_SERVICE_ACCOUNT_B64:Buffer.from(JSON.stringify(config)).toString("base64"),APOIS_CORRIDAS_FIREBASE_PROJECT_ID:"fixture-project"};
export const Deno={env:{get:key=>env[key]},serve:handler=>{state.handler=handler}};
export async function importPKCS8(){return {}}
export class SignJWT{setProtectedHeader(){return this}setIssuer(){return this}setSubject(){return this}setAudience(){return this}setIssuedAt(){return this}setExpirationTime(){return this}async sign(){return "fixture-assertion"}}
export async function fetch(url){
 if(url==="https://oauth2.googleapis.com/token"){state.oauth++;return Response.json({access_token:"fixture-bearer"})}
 if(url!=="https://fcm.googleapis.com/v1/projects/fixture-project/messages:send")throw Error("unexpected URL");
 const action=state.responses[state.sends++]??"ok";
 if(action==="lost")throw Error("synthetic transport loss");
 if(action==="malformed")return Response.json({error:{details:[null,1]}},{status:404});
 if(action==="unregistered")return Response.json({error:{details:[{"@type":"type.googleapis.com/google.firebase.fcm.v1.FcmError",errorCode:"UNREGISTERED"}]}},{status:404});
 return Response.json({name:"fixture-accepted"});
}
export function createClient(_url,key,options){return {
 auth:{getUser:async token=>token==="fixture-user"?{data:{user:{id:"actor"}},error:null}:{data:{user:null},error:"invalid"}},
 rpc:async(name,args)=>{
  state.rpc.push(name);
  if(name==="apois_push_staff_authorized_v1"){if(key!=="fixture-anon"||options.global.headers.Authorization!=="Bearer fixture-user")throw Error("wrong authority context");return {data:state.staffAuthorized,error:state.staffError}}
  if(name==="apois_hml_push_recipients")return {data:args._users,error:null};
  if(name==="apois_push_delivery_eligible_v1"){const v=state.leases.shift()??true;return v==="unavailable"?{data:null,error:"fixture"}:{data:v,error:null}}
  throw Error("unexpected RPC");
 },
 from:table=>{
  let op="select",payload;
  const q={select(){return q},in(){return q},eq(){return q},is(){return q},maybeSingle(){return q},insert(value){op="insert";payload=value;return q},update(value){op="update";payload=value;return q},
   then(resolve,reject){try{let result;
    if(table==="users")result={data:{id:"u"},error:null};
    else if(table==="drivers")result={data:{id:"driver-a"},error:null};
    else if(table==="rides")result={data:{passenger_id:"v",driver_id:"driver-a",status:"motorista_a_caminho"},error:null};
    else if(table==="user_notification_preferences")result={data:state.preferences,count:state.preferenceCount,error:null};
    else if(table==="user_notification_tokens"&&op==="select")result={data:state.rows,count:state.tokenCount,error:null};
    else if(table==="user_notification_tokens"&&op==="update"){state.deactivations++;result={error:null}}
    else if(table==="notification_logs"&&op==="insert"){state.logs.push(...payload);result={error:null}}
    else throw Error("unexpected table "+table+" "+op);
    return Promise.resolve(resolve(result));}catch(e){return Promise.reject(e).catch(reject)}}
  };return q;
 }
}}
`);
const {state}=await import(pathToFileURL(join(dir,"mock.mjs")).href);
await import(pathToFileURL(join(dir,"edge.mjs")).href);
function reset(responses=[],leases=[]){Object.assign(state,{oauth:0,sends:0,deactivations:0,logs:[],rpc:[],responses,leases,staffAuthorized:false,staffError:null,preferences:[],preferenceCount:0,tokenCount:2,rows:[{id:"a",user_id:"u",token:"synthetic-a",updated_at:"revision"},{id:"b",user_id:"v",token:"synthetic-b",updated_at:"revision"}]})}
async function call(extra={},bearer="fixture-only"){const response=await state.handler(new Request("https://fixture.invalid",{method:"POST",headers:{Authorization:"Bearer "+bearer,"Content-Type":"application/json"},body:JSON.stringify({event:"ride.accepted",ride_id:"r",title:"fixture",user_ids:["u","v"],...extra})}));return {status:response.status,body:await response.json()}}
test("missing ride ID denies service audience before token or OAuth",async()=>{reset();const r=await call({ride_id:undefined});assert.equal(r.status,422);assert.equal(r.body.error,"ride_id_required");assert.equal(state.oauth,0);assert.equal(state.sends,0)});
test("preflight unavailable prevents every provider request",async()=>{reset([], [true,"unavailable"]);const r=await call();assert.equal(r.status,503);assert.equal(state.oauth,0);assert.equal(state.sends,0)});
test("second lease check failure stops remaining devices without no-token misclassification",async()=>{reset([], [true,true,"unavailable"]);const r=await call();assert.equal(r.body.ok,false);assert.equal(r.body.unattempted_due_to_authority,2);assert.equal(r.body.no_tokens,0);assert.equal(state.sends,0);assert.equal(state.logs.length,2)});
test("lost provider response is unknown, remaining device not attempted and no automatic retry",async()=>{reset(["lost","ok"]);const r=await call();assert.equal(r.status,200);assert.equal(r.body.ok,false);assert.equal(r.body.attempted,1);assert.equal(r.body.unknown_delivery,1);assert.equal(r.body.failed,0);assert.equal(r.body.unattempted_due_to_transport,1);assert.equal(r.body.no_tokens,0);assert.equal(state.sends,1);assert.equal(state.logs[0].data.unknown_delivery,1);assert.equal(state.logs[1].data.transport_unavailable,true);assert.equal(state.deactivations,0)});
test("malformed provider error cannot abort the remainder or deactivate token",async()=>{reset(["malformed","ok"]);const r=await call();assert.equal(r.body.attempted,2);assert.equal(r.body.failed,1);assert.equal(r.body.sent,1);assert.equal(state.deactivations,0);assert.equal(state.logs.length,2)});
test("typed unregistered failure alone triggers revision-scoped deactivation",async()=>{reset(["unregistered","ok"]);const r=await call();assert.equal(r.body.failed,1);assert.equal(r.body.sent,1);assert.equal(state.deactivations,1)});
test("truncated preference results prevent OAuth and delivery",async()=>{reset();state.preferenceCount=1;const r=await call();assert.equal(r.status,503);assert.equal(r.body.error,"notification_preferences_lookup_incomplete");assert.equal(state.oauth,0);assert.equal(state.sends,0)});
test("truncated token results prevent OAuth and delivery",async()=>{reset();state.tokenCount=3;const r=await call();assert.equal(r.status,503);assert.equal(r.body.error,"notification_token_lookup_incomplete");assert.equal(state.oauth,0);assert.equal(state.sends,0)});
test("a complete opt-out is respected",async()=>{reset();state.preferences=[{user_id:"u",ride_updates:false,ride_requests:true}];state.preferenceCount=1;state.rows=state.rows.filter(x=>x.user_id==="v");state.tokenCount=1;const r=await call();assert.equal(r.body.sent,1);assert.equal(r.body.suppressed,1);assert.equal(state.sends,1);assert.equal(state.logs.find(x=>x.user_id==="u").status,"suppressed")});
test("unknown token count is not reported as zero by readiness",async()=>{reset();state.tokenCount=null;const r=await call({event:"diagnostics.readiness"});assert.equal(r.body.ok,false);assert.equal(r.body.active_device_tokens,null);assert.equal(state.oauth,0);assert.equal(state.sends,0)});
test("nonstaff explicit audience cannot send arbitrary non-ride notice",async()=>{reset();const r=await call({event:"admin.notice",ride_id:undefined},"fixture-user");assert.equal(r.status,422);assert.equal(state.sends,0);assert.equal(state.oauth,0);assert.ok(state.rpc.includes("apois_push_staff_authorized_v1"))});
test("staff gate failure denies diagnostics without provider access",async()=>{reset();state.staffError="unavailable";const r=await call({event:"diagnostics.readiness"},"fixture-user");assert.equal(r.status,403);assert.equal(state.oauth,0);assert.equal(state.sends,0)});
test("verified dedicated staff permission permits explicit audience",async()=>{reset();state.staffAuthorized=true;const r=await call({event:"admin.notice",ride_id:undefined},"fixture-user");assert.equal(r.body.sent,2);assert.equal(state.sends,2)});
test("ordinary participant remains limited to server-derived audience when staff gate denies",async()=>{reset();state.rows=state.rows.filter(x=>x.user_id==="v");state.tokenCount=1;const r=await call({user_ids:["u","v"]},"fixture-user");assert.equal(r.body.sent,1);assert.equal(state.logs.length,1);assert.equal(state.logs[0].user_id,"v");assert.equal(state.logs[0].title,"Corrida aceita")});
test("ordinary participant without explicit audience needs no staff RPC",async()=>{reset();state.rows=state.rows.filter(x=>x.user_id==="v");state.tokenCount=1;const r=await call({user_ids:undefined},"fixture-user");assert.equal(r.body.sent,1);assert.ok(!state.rpc.includes("apois_push_staff_authorized_v1"))});
test.after(()=>rmSync(dir,{recursive:true,force:true}));
