// Build-center candidate: deny vulnerable or unverifiable resolved TanStack Start packages.
// No dependency installation, network, release authorization or source mutation.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const FLOORS=Object.freeze({'@tanstack/react-start':[1,168,60],'@tanstack/start-server-core':[1,169,39],'@tanstack/solid-start':[1,168,57],'@tanstack/vue-start':[1,168,56]});
const need=(ok,msg)=>{if(!ok)throw Error(msg)};
// Parse Bun's JSONC without modifying quoted content or allowing duplicate keys
// to hide packages: a small recursive JSON parser with explicit duplicate rejection.
export function parseLock(s){
 need(typeof s==='string'&&s.length<=32*1024*1024,'lock size');
 let i=0;
 function ws(){for(;;){while(i<s.length&&/\s/.test(s[i]))i++;if(s.slice(i,i+2)==='//'){i+=2;while(i<s.length&&s[i]!=='\n')i++;continue}if(s.slice(i,i+2)==='/*'){const e=s.indexOf('*/',i+2);need(e>=0,'unterminated comment');i=e+2;continue}break}}
 function str(){need(s[i]==='"','string required');let start=i++;while(i<s.length){let c=s[i++];if(c==='\\'){i++;continue}if(c==='"')return JSON.parse(s.slice(start,i))}throw Error('unterminated string')}
 function val(depth=0){need(depth<128,'lock nesting');ws();let c=s[i];
 if(c==='"')return str();
 if(c==='{'||c==='['){i++;const obj=c==='{'?Object.create(null):[],end=c==='{'?'}':']';ws();while(s[i]!==end){need(i<s.length,'unterminated structure');if(c==='{'){ws();let k=str();need(!Object.hasOwn(obj,k),'duplicate lock key');ws();need(s[i++]===':','colon expected');obj[k]=val(depth+1)}else obj.push(val(depth+1));ws();if(s[i]===end)break;need(s[i++]===',','comma expected');ws()}i++;return obj}
 let m=s.slice(i).match(/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/);need(m,'invalid JSON token');i+=m[0].length;return JSON.parse(m[0])}
 let x=val();ws();need(i===s.length,'trailing content');return x
}
const ver=s=>{let m=typeof s==='string'&&s.match(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);need(m,'unverifiable stable version');let n=m.slice(1).map(Number);need(n.every(Number.isSafeInteger),'version range');return n};
const atLeast=(a,b)=>{for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i]}return true};
export function audit(text){
 const x=parseLock(text);
 need(x&&x.lockfileVersion===1&&x.packages&&typeof x.packages==='object'&&!Array.isArray(x.packages),'unsupported Bun lock structure');
 const found=Object.fromEntries(Object.keys(FLOORS).map(k=>[k,[]]));
 const failures=[];
 for(const [key,entry] of Object.entries(x.packages)){
   const spec=Array.isArray(entry)?entry[0]:null;
   for(const [name,floor] of Object.entries(FLOORS)){
     const named=key===name||key.endsWith('/'+name);
     const resolved=typeof spec==='string'&&spec.startsWith(name+'@');
     if(!named&&!resolved)continue;
     if(!resolved){failures.push({name,key,reason:'unverifiable resolution'});continue}
     const raw=spec.slice(name.length+1);
     found[name].push(raw);
     try{if(!atLeast(ver(raw),floor))failures.push({name,key,version:raw,minimum:floor.join('.')})}
     catch{failures.push({name,key,version:raw,reason:'non-stable or unverifiable version'})}
   }
 }
 for(const k of ['@tanstack/react-start','@tanstack/start-server-core'])if(!found[k].length)failures.push({name:k,reason:'required resolution missing'});
 return {advisory:'GHSA-qx66-fv34-fjm8',found,failures,pass:failures.length===0};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{need(process.argv.length===3,'usage: node verify-tanstack-security.mjs /absolute/path/bun.lock');const f=process.argv[2];need(path.isAbsolute(f)&&fs.lstatSync(f).isFile(),'regular absolute lock required');const report=audit(fs.readFileSync(f,'utf8'));console.log(JSON.stringify(report));if(!report.pass)process.exitCode=1}
 catch(e){console.error('TANSTACK_SECURITY_GATE_REJECTED: '+e.message);process.exitCode=1}
}
