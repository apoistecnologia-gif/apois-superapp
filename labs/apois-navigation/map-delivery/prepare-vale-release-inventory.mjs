// Verify existing immutable Vale fixture against independent source pins.
// Generates a metadata-only release inventory, never a signature or publication.
import {readFile,realpath,lstat,readdir,writeFile} from 'node:fs/promises'
import {resolve,join,relative} from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {buildChunkManifest} from './build-chunk-manifest.mjs'
const digest=b=>createHash('sha256').update(b).digest('hex')
const hex=/^[a-f0-9]{64}$/
const mapDir='apois-regional/'
const dataDir='apois-vale-data/'
const PINS=Object.freeze({
 [mapDir+'manifest.json']:'367c0104a8a5de7f11bdf2c965eb91a73e1cf21b5a3809f78f53e7170b7cdebb',
 [mapDir+'vale.pmtiles']:'18dc74cfea6ab6a8365b48df0731173b794825b108ed1f72db740ed16c3490fe',
 [dataDir+'graph.tar']:'38cf6df5fdd080ac4feb5c053a417fb4b814119765bc8214ad7593da985a1433',
 [dataDir+'search.json']:'9864919ce496184b917818f56d00406ef367c1987cdf37f24cc524c324bc08fa'
})
const SOURCE='49cad6d647ad887d95c56677bd0c02e732ef9984b1aa6ac92b0dfe018eb08835'
const EXTRACT='c50dd021ab11518b230c191bc9fa85f683c9b82810f605476532c16172f55238'
const PACK='8b27746f727f258c8180c0d3a1c917c62f14a94c083025767eef4ec7682dba40'
const validName=name=>{
 if(['vale.pmtiles','style.json','OSM-NOTICE.txt','LICENSE-Open-Sans.txt'].includes(name))return true
 const m=/^glyphs\/Open Sans Regular\/(\d{1,5})-(\d{1,5})\.pbf$/.exec(name)
 return !!m&&Number(m[1])%256===0&&Number(m[1])<=65280&&Number(m[2])===Number(m[1])+255&&name==='glyphs/Open Sans Regular/'+Number(m[1])+'-'+Number(m[2])+'.pbf'
}
async function checked(root,name,expected,size){
 if(!hex.test(expected))throw Error('Untrusted expected hash')
 const file=join(root,name),st=await lstat(file)
 if(!st.isFile()||file!==await realpath(file)||st.size<1||st.size>16*1024*1024||size!==undefined&&st.size!==size)throw Error('Invalid fixture file '+name)
 const bytes=await readFile(file)
 if(bytes.length!==st.size||digest(bytes)!==expected)throw Error('Fixture hash mismatch '+name)
 return {name,bytes:bytes.length,sha256:expected}
}
export async function prepareValeInventory(input){
 const root=resolve(input)
 if(root!==await realpath(root))throw Error('Invalid fixture root')
 const files=[]
 for(const [name,hash] of Object.entries(PINS))files.push(await checked(root,name,hash))
 const m=JSON.parse(await readFile(join(root,mapDir,'manifest.json'),'utf8'))
 if(m.schema!==1||m.region!=='vale-pe-ba'||m.pack_id!==PACK||m.source_sha256!==SOURCE||m.extract_sha256!==EXTRACT||!Array.isArray(m.files)||m.files.length<5||m.files.length>36)throw Error('Untrusted map manifest')
 const seen=new Set()
 for(const row of m.files){
  if(!validName(row.path)||seen.has(row.path)||!Number.isSafeInteger(row.bytes))throw Error('Invalid manifest member')
  seen.add(row.path)
  const name=mapDir+row.path
  const file=await checked(root,name,row.sha256,row.bytes)
  const previous=files.find(x=>x.name===name)
  if(previous){if(previous.sha256!==file.sha256||previous.bytes!==file.bytes)throw Error('Conflicting file pin')}
  else files.push(file)
 }
 for(const required of ['vale.pmtiles','style.json','OSM-NOTICE.txt','LICENSE-Open-Sans.txt','glyphs/Open Sans Regular/0-255.pbf'])if(!seen.has(required))throw Error('Required asset missing')
 if(digest(Buffer.from([...m.files].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0).map(x=>x.sha256).join('')))!==PACK)throw Error('Map pack identity mismatch')
 const candidatePath=join(root,dataDir,'candidate.json')
 const st=await lstat(candidatePath)
 if(!st.isFile()||await realpath(candidatePath)!==candidatePath||st.size>32768)throw Error('Invalid candidate metadata')
 const c=JSON.parse(await readFile(candidatePath,'utf8'))
 if(c.schema!==1||c.region!=='vale-pe-ba'||c.engine!=='3.6.3'||c.active!==false||c.signed!==false||c.source_sha256!==SOURCE||c.extract_sha256!==EXTRACT||c.identity!=='89e4ed84a975713e74e67bcdba4b883caf1b85e1348c2496189c153a2629cfad')throw Error('Invalid inactive pack')
 const expected=new Map([['map.pmtiles',files.find(x=>x.name===mapDir+'vale.pmtiles')],['graph.tar',files.find(x=>x.name===dataDir+'graph.tar')],['search.json',files.find(x=>x.name===dataDir+'search.json')]])
 if(!Array.isArray(c.files)||c.files.length!==3)throw Error('Invalid candidate members')
 for(const f of c.files){const e=expected.get(f.name);if(!e||e.bytes!==f.bytes||e.sha256!==f.sha256)throw Error('Candidate metadata mismatch');expected.delete(f.name)}
 if(expected.size)throw Error('Missing candidate member')
 // No unexplained files, symlinks or hidden dependencies in the runtime.
 const allowed=new Set([...files.map(x=>x.name),dataDir+'candidate.json',dataDir+'OSM-NOTICE.txt'])
 async function walk(folder){
  for(const name of await readdir(folder)){
   const f=join(folder,name),st=await lstat(f)
   if(st.isDirectory())await walk(f)
   else if(!st.isFile()||!allowed.delete(relative(root,f)))throw Error('Unexpected fixture member')
  }
 }
 await walk(root);if(allowed.size)throw Error('Missing fixture member')
 const map=files.find(x=>x.name===mapDir+'vale.pmtiles')
 const chunks=await buildChunkManifest(join(root,map.name),{expectedSha256:map.sha256,expectedBytes:map.bytes})
 const notice=files.find(x=>x.name===mapDir+'OSM-NOTICE.txt')
 // The second notice is not independently pinned, so never include it in
 // trusted release members. It and candidate.json are input metadata only.
 const inventory={format:'APOIS-VALE-RELEASE-INVENTORY-v1',region:'vale-pe-ba',engine:'3.6.3',sourceSha256:SOURCE,extractSha256:EXTRACT,packId:PACK,active:false,signed:false,published:false,files:files.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0),chunkManifest:{sha256:chunks.sha256,bytes:chunks.raw.length},attribution:notice.name}
 return {inventory,chunks:chunks.raw}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [input,out]=process.argv.slice(2)
 if(!input||!out||process.argv.length!==4)throw Error('Usage: INVENTORY INPUT OUTPUT_DIRECTORY')
 const result=await prepareValeInventory(input)
 await writeFile(join(out,'vale-release-inventory.json'),JSON.stringify(result.inventory,null,2)+'\n',{flag:'wx'})
 await writeFile(join(out,'vale-pmtiles-chunks.json'),result.chunks,{flag:'wx'})
 console.log('VALE_RELEASE_INVENTORY_VERIFIED',JSON.stringify({files:result.inventory.files.length,bytes:result.inventory.files.reduce((n,x)=>n+x.bytes,0),published:false,signed:false}))
}
