// Offline quality audit of the exact inactive Vale search fixture. No network or activation.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const SHA='9864919ce496184b917818f56d00406ef367c1987cdf37f24cc524c324bc08fa'
const EXTRACT='c50dd021ab11518b230c191bc9fa85f683c9b82810f605476532c16172f55238'
export const normalize=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const valid=r=>r&&['street','address','place'].includes(r.kind)&&typeof r.label==='string'&&!!normalize(r.label)&&typeof r.locality==='string'&&typeof r.number==='string'&&Number.isFinite(r.lat)&&Number.isFinite(r.lon)&&r.lat>=-9.65&&r.lat<=-9.1&&r.lon>=-40.8&&r.lon<=-40.2&&r.requires_confirmation===true
const probes=['Rua Raul Lins','Raulins','Rua Quinze','Cohab VI','Avenida Guararapes','Avenida da Integração','Avenida Cardoso de Sá','Avenida Adolfo Viana','Avenida São Francisco','Distrito Industrial','João de Deus','José e Maria','Núcleo 4','N4','Aeroporto','Hospital Universitário','Bodódromo','Ilha do Fogo','Mercado do Produtor']
export function auditRows(rows,queries=probes){
 assert.ok(Array.isArray(rows)&&rows.length>0&&rows.every(valid),'invalid catalogue')
 const names=new Map(),kinds={street:0,address:0,place:0}
 let localityMissing=0,numberPresent=0
 for(const r of rows){
  const n=normalize(r.label);names.set(n,(names.get(n)??0)+1);kinds[r.kind]++
  if(!normalize(r.locality))localityMissing++
  if(r.number.trim())numberPresent++
 }
 const samples=queries.map(query=>{
  const q=normalize(query),matches=rows.filter(r=>normalize(r.label).includes(q))
  const exact=matches.filter(r=>normalize(r.label)===q)
  return {query,contains:matches.length,exact:exact.length,withNumber:matches.filter(r=>r.number.trim()).length,withLocality:matches.filter(r=>normalize(r.locality)).length,kindCounts:Object.fromEntries(['street','address','place'].map(k=>[k,matches.filter(r=>r.kind===k).length]))}
 })
 return {rows:rows.length,kinds,localityMissing,numberPresent,distinctNormalizedLabels:names.size,duplicateLabelGroups:[...names.values()].filter(n=>n>1).length,duplicateLabelRows:[...names.values()].filter(n=>n>1).reduce((a,b)=>a+b,0),samples,pilotEligible:false,limitations:['Raw OSM fixture, not authenticated operational catalogue; counts are rows, not unique streets or buildings.','Substring/normalized label probes are not geocoder accuracy, distance validation or field tests.','Missing city/house numbers and duplicate names require independent confirmation; no inferred city or coordinate.','Manual map selection, independent authoritative references and physical verification remain separate gates.']}
}
export function auditFixture(bytes){
 assert.equal(createHash('sha256').update(bytes).digest('hex'),SHA,'fixture digest mismatch')
 const data=JSON.parse(bytes)
 assert.equal(data.schema,1);assert.equal(data.active,false);assert.equal(data.extract_sha256,EXTRACT)
 return auditRows(data.rows)
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert.equal(process.argv.length,4,'usage: audit-vale-address-quality INPUT OUTPUT')
 const report=auditFixture(readFileSync(process.argv[2]))
 writeFileSync(process.argv[3],JSON.stringify(report,null,2)+'\n',{flag:'wx'})
 console.log('APOIS_VALE_ADDRESS_QUALITY',JSON.stringify(report))
}
