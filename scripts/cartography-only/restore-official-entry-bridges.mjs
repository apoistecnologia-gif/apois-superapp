import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const [before,after]=process.argv.slice(2);
const old=readFileSync(before,'utf8');
let next=readFileSync(after,'utf8');
for(const marker of ['data-apois-superapp-bridge','data-apois-corridas-google-callback-bridge']){
 const scripts=[...old.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/g)].map(m=>m[0]).filter(s=>s.slice(0,s.indexOf('>')).includes(marker));
 assert.equal(scripts.length,1,marker);
 assert.ok(!next.includes(marker),marker);
 assert.equal(next.split('</body>').length,2);
 next=next.replace('</body>',()=>scripts[0]+'\n</body>');
 assert.ok(next.includes(scripts[0]));
}
writeFileSync(after,next);
console.log('ORIGINAL_ENTRY_BRIDGES_BYTE_IDENTICAL');
