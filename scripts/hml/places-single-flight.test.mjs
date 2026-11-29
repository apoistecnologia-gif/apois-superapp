import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=mkdtempSync(join(tmpdir(),'apois-places-hml-'));
try {
 const work=join(root,'.work/corridas/src');
 for(const p of ['services/places','hooks','routes'])mkdirSync(join(work,p),{recursive:true});
 writeFileSync(join(work,'routes/_authenticated.buscar-destino.tsx'),'        <div className="flex flex-col h-full">query.length < 2</div>');
 execFileSync(process.execPath,[resolve('scripts/harden-corridas-destination-search-runtime.mjs')],{cwd:root,stdio:'inherit'});
 let source=readFileSync(join(work,'services/places/places-service.ts'),'utf8');
 for(const p of ['../../types/places','./places-config','../../integrations/supabase/client']){
  assert.equal(source.split('from "'+p+'"').length,2);
  source=source.replace('from "'+p+'"','from "./mock.mjs"');
 }
 const stub=`export const PlaceSuggestion=null,PlacesError=null,DestinationAddress=null,AddressComponent=null,PlacesErrorCode=null;
 export const PLACES_MESSAGES_PT=new Proxy({}, {get:(_,k)=>String(k)});
 export const PLACES_CONFIG={MIN_CHARS:3,TIMEOUT_MS:12000,CACHE_TTL_MS:300000,CACHE_MAX_SIZE:20};
 export const calls=[];
 globalThis.window={setTimeout,clearTimeout};
 export const supabase={functions:{invoke(name,{body}){if(name!=='google-maps-address')throw Error('unexpected endpoint');return new Promise(resolve=>calls.push({body,resolve}));}}};`;
 writeFileSync(join(root,'mock.mjs'),stub);
 writeFileSync(join(root,'service.ts'),source);
 const {placesService:s}=await import(pathToFileURL(join(root,'service.ts')).href);
 const {calls}=await import(pathToFileURL(join(root,'mock.mjs')).href);
 const complete=(index,name='Rua de teste')=>calls[index].resolve({data:{predictions:[{place_id:'fixture',description:name,structured_formatting:{main_text:name}}]},error:null});
 const clear=()=>{s.dispose();calls.length=0;};
 await test('same query and location uses one backend invocation',async()=>{
  clear();
  const a=s.searchPredictions('Rua teste',{lat:-9.4,lng:-40.5});
  const old=assert.rejects(a,{code:'places_cancelled'});
  s.cancelPendingSearch();
  const b=s.searchPredictions('Rua teste',{lat:-9.4,lng:-40.5});
  assert.equal(calls.length,1);
  complete(0);await old;
  assert.equal((await b)[0].placeId,'fixture');
  assert.equal((await s.searchPredictions('Rua teste',{lat:-9.4,lng:-40.5}))[0].placeId,'fixture');
  assert.equal(calls.length,1);
 });
 await test('different queries and biases do not share; latest result wins',async()=>{
  clear();
  const a=s.searchPredictions('Rua A',{lat:-9.4,lng:-40.5});const old=assert.rejects(a,{code:'places_cancelled'});
  const b=s.searchPredictions('Rua A',{lat:-9.5,lng:-40.5});const older=assert.rejects(b,{code:'places_cancelled'});
  const c=s.searchPredictions('Rua B',{lat:-9.4,lng:-40.5});
  assert.equal(calls.length,3);complete(2,'Rua B');assert.equal((await c)[0].primaryText,'Rua B');
  complete(0);complete(1);await old;await older;
 });
 await test('different exact GPS bias in same rounded cache cell is not coalesced',async()=>{
  clear();
  const a=s.searchPredictions('Rua teste',{lat:-9.4001,lng:-40.5001});
  const old=assert.rejects(a,{code:'places_cancelled'});
  const b=s.searchPredictions('Rua teste',{lat:-9.4002,lng:-40.5002});
  assert.equal(calls.length,2);complete(1);await b;complete(0);await old;
 });
 await test('cached search supersedes an earlier different pending search',async()=>{
  clear();
  const cache=s.searchPredictions('Rua cache');complete(0);await cache;
  const a=s.searchPredictions('Rua antiga');const old=assert.rejects(a,{code:'places_cancelled'});
  assert.equal((await s.searchPredictions('Rua cache'))[0].placeId,'fixture');
  assert.equal(calls.length,2);complete(1);await old;
 });
 await test('failure is never cached and permits new lookup',async()=>{
  clear();
  const a=s.searchPredictions('Rua falha');const bad=assert.rejects(a,{code:'places_network_error'});
  calls[0].resolve({data:null,error:Error('offline')});await bad;
  const b=s.searchPredictions('Rua falha');assert.equal(calls.length,2);complete(1);await b;
 });
 await test('dispose invalidates old transport without deleting new one',async()=>{
  clear();
  const a=s.searchPredictions('Rua nova');const old=assert.rejects(a,{code:'places_cancelled'});s.dispose();
  const b=s.searchPredictions('Rua nova');const older=assert.rejects(b,{code:'places_cancelled'});
  complete(0);await old;
  const c=s.searchPredictions('Rua nova');assert.equal(calls.length,2);
  complete(1);await older;await c;
 });
}finally{rmSync(root,{recursive:true,force:true});}
