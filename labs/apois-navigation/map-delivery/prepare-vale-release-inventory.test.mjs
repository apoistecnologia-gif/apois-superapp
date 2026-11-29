import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,mkdir,writeFile,cp,readFile,symlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {prepareValeInventory} from './prepare-vale-release-inventory.mjs'
const source=process.env.APOIS_VALE_FIXTURE
test('real retained fixture produces deterministic inactive inventory',async()=>{
 assert.ok(source)
 const a=await prepareValeInventory(source),b=await prepareValeInventory(source)
 assert.deepEqual(a,b);assert.equal(a.inventory.active,false);assert.equal(a.inventory.signed,false);assert.equal(a.inventory.published,false)
 assert.equal(a.inventory.files.find(f=>f.name==='apois-regional/vale.pmtiles').bytes,3422737)
 assert.equal(JSON.parse(a.chunks).archiveSha256,a.inventory.files.find(f=>f.name==='apois-regional/vale.pmtiles').sha256)
})
async function altered(fn){
 const dir=await mkdtemp(join(tmpdir(),'vale-inventory-'))
 try{const fixture=join(dir,'fixture');await cp(source,fixture,{recursive:true});await fn(fixture);await assert.rejects(prepareValeInventory(fixture))}
 finally{await rm(dir,{recursive:true,force:true})}
}
test('corruption, modified manifest, extra files, missing notice and symlink rejected',async()=>{
 await altered(async f=>{const p=join(f,'apois-vale-data/graph.tar'),b=await readFile(p);b[0]^=1;await writeFile(p,b)})
 await altered(async f=>{const p=join(f,'apois-regional/manifest.json');await writeFile(p,'{}')})
 await altered(f=>writeFile(join(f,'extra.txt'),'unexpected'))
 await altered(f=>rm(join(f,'apois-regional/OSM-NOTICE.txt')))
 await altered(async f=>{const p=join(f,'apois-regional/vale.pmtiles');await rm(p);await symlink(join(source,'apois-regional/vale.pmtiles'),p)})
})
test('candidate metadata cannot reclassify fixture as signed or active',async()=>{
 await altered(async f=>{const p=join(f,'apois-vale-data/candidate.json'),m=JSON.parse(await readFile(p,'utf8'));m.signed=true;await writeFile(p,JSON.stringify(m))})
})
