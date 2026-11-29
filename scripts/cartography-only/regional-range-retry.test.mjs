// Runs against the actual generated, pinned passenger and driver transports; no network.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.env.APOIS_TILE_WORKSPACE;
assert.ok(root);
const load=name=>import(pathToFileURL(resolve(root,'src/lib',name)).href);
const {createRegionalTileSource}=await load('hml-regional-tile-source.ts');
const {createHmlRegionalAssets}=await load('hml-regional-assets.ts');
const {MAPS_ORIGIN}=await load('cartography-session.ts');
const account='11111111-1111-1111-1111-111111111111',etag='"'+'a'.repeat(64)+'"';
const good={data:new Uint8Array([1,2,3]).buffer,etag};
let calls=0;
const src=createRegionalTileSource({readRange:async()=>{if(++calls===1)throw Error('hml_regional_upstream_busy');return good;}});
assert.equal((await src.getBytes(0,3)).etag,etag);assert.equal(calls,2);src.dispose();
for(const code of ['hml_regional_invalid_range_response','hml_regional_version_changed','hml_session_required','hml_regional_cancelled']){
 calls=0;
 const source=createRegionalTileSource({readRange:async()=>{calls++;throw Error(code);}});
 await assert.rejects(source.getBytes(0,3),{message:code});assert.equal(calls,1);source.dispose();
}
calls=0;
const failure=createRegionalTileSource({readRange:async()=>{calls++;throw Error('hml_regional_upstream_busy');}});
await assert.rejects(failure.getBytes(0,3),{message:'hml_regional_upstream_busy'});assert.equal(calls,2);failure.dispose();
calls=0;
const abort=new AbortController();
const cancelled=createRegionalTileSource({readRange:async()=>{calls++;throw Error('hml_regional_timeout');}});
const pending=cancelled.getBytes(0,3,abort.signal);setTimeout(()=>abort.abort(),30);
await assert.rejects(pending,{message:'hml_regional_cancelled'});assert.equal(calls,1);cancelled.dispose();
const options={origin:MAPS_ORIGIN,account,session:async()=>({access_token:'aaa.bbb.ccc',user:{id:account}}),timeoutMs:500};
for(const status of [429,502,503,504]){
 const assets=createHmlRegionalAssets({...options,send:async()=>new Response('',{status})});
 await assert.rejects(assets.readRange(0,3),{message:'hml_regional_upstream_busy'});
}
const slow=createHmlRegionalAssets({...options,send:async(_url,opts)=>new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}))});
await assert.rejects(slow.readRange(0,3),{message:'hml_regional_timeout'});
const caller=new AbortController();
const aborted=slow.readRange(0,3,caller.signal);setTimeout(()=>caller.abort(),30);
await assert.rejects(aborted,{message:'hml_regional_cancelled'});
console.log('REGIONAL_TRANSPORT_BOUNDED_RETRY_AND_CANCEL_OK');
