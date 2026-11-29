import test from 'node:test'
import assert from 'node:assert/strict'
import {auditRows,auditFixture,normalize} from './audit-vale-address-quality.mjs'
const row=(label,locality='',number='',kind='street')=>({label,locality,number,kind,lat:-9.4,lon:-40.5,requires_confirmation:true})
test('accent normalization preserves address number and does not assign locality',()=>{
 assert.equal(normalize('Av. São Francisco, 12'),'av sao francisco 12')
 const r=auditRows([row('Rua São João'),row('Rua Sao Joao','Juazeiro'),row('Rua São João, 12','Petrolina','12','address')],['Rua Sao Joao','Raulins'])
 assert.equal(r.rows,3);assert.equal(r.localityMissing,1);assert.equal(r.numberPresent,1)
 assert.equal(r.duplicateLabelGroups,1);assert.equal(r.duplicateLabelRows,2)
 assert.deepEqual(r.samples.map(x=>[x.contains,x.exact,x.withNumber,x.withLocality]),[[3,2,1,2],[0,0,0,0]])
 assert.equal(r.pilotEligible,false)
})
test('invalid or non-confirmable points and substituted fixture fail closed',()=>{
 assert.throws(()=>auditRows([{...row('Rua A'),lat:-10}]))
 assert.throws(()=>auditRows([{...row('Rua A'),requires_confirmation:false}]))
 assert.throws(()=>auditFixture(Buffer.from('{}')),/digest mismatch/)
})
