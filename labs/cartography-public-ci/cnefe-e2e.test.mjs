import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createCnefeLookup} from './cnefe-lookup-bridge.mjs';
import {createStreetSearchHandler} from './street-search-boundary.mjs';
import {createCnefeSearchClient} from '../../scripts/hml-map-migration/cnefe-search-client.mjs';
import {createCnefePlacesCore} from '../../scripts/hml-map-migration/cnefe-places-core.mjs';
test('real SQLite worker, authenticated handler, bounded client and original-style selection',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'street-e2e-'));
 try{
  const index=join(dir,'candidate.sqlite');
  execFileSync('/usr/bin/python3',['-B',fileURLToPath(new URL('./build_cnefe_e2e_fixture.py',import.meta.url)),index],{stdio:'ignore'});
  const digest=()=>readFile(index).then(b=>createHash('sha256').update(b).digest('hex'));
  const sha256=await digest(),lookup=createCnefeLookup({index,sha256});
  let current={account:'fixture',token:'a.b.c'},authorized=0,queries=0;
  const handler=createStreetSearchHandler({authorize:async token=>{authorized++;return token==='a.b.c';},lookup:(...args)=>{queries++;return lookup(...args);}});
  const session=async()=>current;
  const search=createCnefeSearchClient({origin:'https://example.invalid',session,send:(url,opts)=>{assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');return handler(new Request(url,opts));}});
  const core=createCnefePlacesCore({session,search});
  const [p]=await core.searchPredictions('Rua Exemplonorte','2611101');
  const a=await core.selectPrediction(p,'2611101');assert.equal(a.components.cidade,'Petrolina');assert.equal(a.eligibleForRide,false);assert.equal(a.requiresConfirmation,true);
  const [p2]=await core.searchPredictions('Rua Exemplo Norte','2208007');
  assert.equal((await core.selectPrediction(p2,'2208007')).components.cidade,'Picos');
  assert.equal(queries,2);assert.equal(authorized,4);
  assert.deepEqual(await core.searchPredictions('Rua Exemplo Norte 12','2611101'),[]);assert.equal(queries,2);
  current={account:'fixture',token:'x.y.z'};await assert.rejects(core.searchPredictions('Rua Exemplo Norte','2611101'),/search_unavailable/);assert.equal(queries,2);
  await assert.rejects(createCnefeLookup({index,sha256:'0'.repeat(64)})('Rua Exemplo Norte','2611101',20),/search_unavailable/);
  assert.equal(await digest(),sha256);
  console.log('CNEFE_REAL_SQLITE_SUBPROCESS_CLIENT_BOUNDARY_OK');
 }finally{await rm(dir,{recursive:true,force:true});}
});
