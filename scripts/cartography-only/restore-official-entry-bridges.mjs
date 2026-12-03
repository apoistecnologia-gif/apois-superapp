import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const markers=['data-apois-superapp-bridge','data-apois-corridas-google-callback-bridge','data-apois-corridas-recovery-bootstrap'];
function restore(old,next){
 const scripts=[...old.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/g)].map(m=>m[0]);
 const tagged=(s,marker)=>new RegExp('\\b'+marker+'(?=\\s|=|>)').test(s.slice(0,s.indexOf('>')+1));
 for(const marker of markers){
  assert.equal(scripts.filter(s=>tagged(s,marker)).length,1,marker);
  assert.ok(!next.includes(marker),marker);
 }
 const original=scripts.filter(s=>markers.some(marker=>tagged(s,marker)));
 assert.equal(original.length,markers.length,'distinct original entry bridges');
 assert.equal(next.split('</body>').length,2);
 next=next.replace('</body>',()=>original.join('\n')+'\n</body>');
 for(const script of original)assert.ok(next.includes(script));
 return next;
}
// Offline regression: every original bridge survives byte-for-byte, in original order.
const fixtures=[markers[2],markers[0],markers[1]].map((m,i)=>'<script '+m+'="1">/* fixture '+i+' */</script>');
const blank='<html><body></body></html>';
assert.equal(restore(fixtures.join('\n'),blank),'<html><body>'+fixtures.join('\n')+'\n</body></html>');
assert.throws(()=>restore(fixtures.slice(1).join('\n'),blank));
assert.throws(()=>restore(fixtures.concat(fixtures[0]).join('\n'),blank));
assert.throws(()=>restore(fixtures.join('\n'),'<body>'+fixtures[0]+'</body>'));
console.log('RECOVERY_BOOTSTRAP_RESTORE_REGRESSION_OK');
const [before,after]=process.argv.slice(2);
const next=restore(readFileSync(before,'utf8'),readFileSync(after,'utf8'));
writeFileSync(after,next);
console.log('ORIGINAL_ENTRY_BRIDGES_BYTE_IDENTICAL');
console.log('CORRIDAS_RECOVERY_BOOTSTRAP_BYTE_IDENTICAL');
