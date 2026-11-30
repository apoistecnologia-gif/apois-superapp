// Isolated read-only bridge. No shell, credentials, user-controlled paths or logs.
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {isAbsolute} from 'node:path';
const worker=fileURLToPath(new URL('./cnefe_worker.py',import.meta.url));
export function createCnefeLookup({index,sha256,python='/usr/bin/python3'}={}){
 if(typeof index!=='string'||!isAbsolute(index)||typeof sha256!=='string'||!/^[a-f0-9]{64}$/.test(sha256)||!isAbsolute(python))throw Error('index_configuration');
 return (q,municipality,limit,{signal}={})=>new Promise((resolve,reject)=>{
  if(signal?.aborted)return reject(Error('search_cancelled'));
  const child=spawn(python,['-B',worker,index,sha256],{shell:false,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},stdio:['pipe','pipe','ignore']});
  let done=false,size=0,parts=[];
  const finish=(error,data)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);if(error){child.kill('SIGKILL');reject(Error('search_unavailable'));}else resolve(data);};
  const abort=()=>finish(true);
  const timer=setTimeout(abort,2500);
  signal?.addEventListener('abort',abort,{once:true});
  if(signal?.aborted)abort();
  child.on('error',abort);
  child.stdin.on('error',abort);
  child.stdout.on('data',part=>{if((size+=part.length)>65536)abort();else parts.push(part);});
  child.on('close',code=>{if(done)return;try{if(code!==0)throw Error();const result=JSON.parse(Buffer.concat(parts).toString('utf8'));if(!Array.isArray(result))throw Error();finish(false,result);}catch{abort();}});
  child.stdin.end(JSON.stringify({q,municipality,limit}));
 });
}
