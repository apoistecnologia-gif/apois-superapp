import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {fileURLToPath} from 'node:url';import {execFileSync} from 'node:child_process';import {createHash} from 'node:crypto';
import {createNativeStreetLookup} from './cnefe-native-reader.mjs';
import {createCnefeLookup} from './cnefe-lookup-bridge.mjs';
import {createStreetSearchHandler} from './street-search-boundary.mjs';
import {createCnefeSearchClient} from '../../scripts/hml-map-migration/cnefe-search-client.mjs';
import {createCnefePlacesCore} from '../../scripts/hml-map-migration/cnefe-places-core.mjs';
test('Node 24 SQLite runtime matches Python reference and authenticated client',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'native-street-'));
 try{
  const index=join(dir,'candidate.sqlite');
  execFileSync('/usr/bin/python3',['-B',fileURLToPath(new URL('./build_cnefe_e2e_fixture.py',import.meta.url)),index],{stdio:'ignore'});
  const hash=()=>readFile(index).then(b=>createHash('sha256').update(b).digest('hex'));const sha256=await hash();
  const native=await createNativeStreetLookup({index,sha256}),reference=createCnefeLookup({index,sha256});
  for(const code of ['2611101','2208007','2205003'])for(const q of ['Rua Exemplo Norte','R. Exemplo Norte','Rua Exemplonorte','Rua Exemplonort','12345-678','Rua Exemplo Norte 12','Rua Ausente']){
   assert.deepEqual(await native(q,code,20),await reference(q,code,20),code+' '+q);
  }
  const identity={account:'fixture',token:'a.b.c'},session=async()=>identity;
  const handler=createStreetSearchHandler({authorize:async token=>token===identity.token,lookup:native});
  const core=createCnefePlacesCore({session,search:createCnefeSearchClient({origin:'https://example.invalid',session,send:(url,opts)=>handler(new Request(url,opts))})});
  const [item]=await core.searchPredictions('Rua Exemplonorte','2611101');assert.equal((await core.selectPrediction(item,'2611101')).eligibleForRide,false);
  await assert.rejects(createNativeStreetLookup({index,sha256:'0'.repeat(64)}),/index_digest/);
  const c=new AbortController();c.abort();await assert.rejects(native('Rua Exemplo Norte','2611101',20,{signal:c.signal}),/search_unavailable/);
  assert.equal(await hash(),sha256);
  console.log('NATIVE_NODE24_SQLITE_REFERENCE_PARITY_AND_CLIENT_OK');
 }finally{await rm(dir,{recursive:true,force:true});}
});
