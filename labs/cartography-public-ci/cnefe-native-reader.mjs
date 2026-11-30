// Verify the operator-owned, read-only mounted index before accepting queries.
// Workers have a bounded lifetime and concurrency; no external dependencies.
import {Worker} from 'node:worker_threads';
import {lstat,realpath} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {isAbsolute} from 'node:path';
export async function createNativeStreetLookup({index,sha256,maxConcurrent=2,timeoutMs=2000}={}){
 if(typeof index!=='string'||!isAbsolute(index)||!/^[a-f0-9]{64}$/.test(sha256??'')||!Number.isInteger(maxConcurrent)||maxConcurrent<1||maxConcurrent>4||!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>2500)throw Error('index_configuration');
 const stat=await lstat(index);if(!stat.isFile()||stat.isSymbolicLink()||stat.size<4096||stat.size>64*1024*1024)throw Error('index_artifact');
 const canonical=await realpath(index);
 const hash=createHash('sha256');for await(const chunk of createReadStream(canonical))hash.update(chunk);if(hash.digest('hex')!==sha256)throw Error('index_digest');
 const db=new DatabaseSync(canonical,{readOnly:true,allowExtension:false});
 try{db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF;');if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok')throw Error('index_integrity');const tables=new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r=>r.name));if(!['street','street_alias','fts'].every(t=>tables.has(t)))throw Error('index_schema');}finally{db.close();}
 let pending=0;
 return (q,municipality,limit,{signal}={})=>new Promise((resolve,reject)=>{
  if(signal?.aborted||pending>=maxConcurrent)return reject(Error('search_unavailable'));
  pending++;let worker,timer,done=false;
  const finish=(error,rows)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',cancel);const release=()=>pending--;if(worker)void worker.terminate().then(release,release);else release();if(error)reject(Error('search_unavailable'));else resolve(rows);};
  const cancel=()=>finish(true);
  try{worker=new Worker(new URL('./cnefe-native-worker.mjs',import.meta.url),{execArgv:[],workerData:{index:canonical,q,municipality,limit},resourceLimits:{maxOldGenerationSizeMb:32,maxYoungGenerationSizeMb:8}});worker.once('message',r=>r?.ok===true&&Array.isArray(r.rows)?finish(false,r.rows):cancel());worker.once('error',cancel);worker.once('exit',cancel);signal?.addEventListener('abort',cancel,{once:true});timer=setTimeout(cancel,timeoutMs);if(signal?.aborted)cancel();}catch{cancel();}
 });
}
