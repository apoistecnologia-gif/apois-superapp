// Native Node 24 SQLite reader, isolated in a bounded worker. No Python at runtime.
import {DatabaseSync} from 'node:sqlite';
import {parentPort,workerData} from 'node:worker_threads';
const cities=Object.freeze({'2611101':'Petrolina','2918407':'Juazeiro','2208007':'Picos','2205003':'Itainópolis'});
const norm=s=>String(s??'').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').trim().replace(/\s+/g,' ');
const types=new Set(['rua','avenida','rodovia','travessa','alameda','praca','estrada','ladeira']);
function compactAlias(s){const words=norm(s).split(' '),kind=types.has(words[0])?words.shift():'';if(!words.length||!words.every(w=>/^\p{L}+$/u.test(w)))return [kind,''];const compact=words.join('');return [kind,compact.length>=5&&compact.length<=60?compact:''];}
function oneEdit(a,b){if(a===b)return 0;if(Math.abs(a.length-b.length)>1)return 2;if(a.length===b.length)return Math.min(2,[...a].filter((x,i)=>x!==b[i]).length);if(a.length>b.length)[a,b]=[b,a];let i=0;while(i<a.length&&a[i]===b[i])i++;return a.slice(i)===b.slice(i+1)?1:2;}
function query(db,q,code,limit){
 q=norm(q);const m=/^(r|av|rod|trav|tv|al)\.?\s+(.+)$/u.exec(q);if(m)q=({r:'rua',av:'avenida',rod:'rodovia',trav:'travessa',tv:'travessa',al:'alameda'})[m[1]]+' '+m[2];
 let rows=[],recovered=false;
 if(/^\d{5}-?\d{3}$/.test(q))rows=db.prepare('SELECT * FROM street WHERE postcode=? AND municipality_code=? ORDER BY observations DESC,id LIMIT ?').all(q.replace('-',''),code,limit);
 else{
  const words=q.match(/[\p{L}\p{N}]+/gu)??[];if(!words.length||words.length>12||words.some(w=>/\p{N}/u.test(w)))return [];
  const match=words.map((w,i)=>'"'+w+'"'+(i===words.length-1?'*':'')).join(' AND ');
  rows=db.prepare('SELECT s.* FROM fts JOIN street s ON s.id=fts.id WHERE fts MATCH ? AND s.municipality_code=? ORDER BY CASE WHEN normalized_label(s.label)=? THEN 0 ELSE 1 END,bm25(fts,0,8,3,4,2,2),observations DESC,s.id LIMIT ?').all(match,code,q,limit);
  if(!rows.length){
   const [kind,compact]=compactAlias(q);if(!compact)return [];
   const prefix=compact.slice(0,2);
   const aliases=db.prepare("SELECT compact,kind,label_key,label FROM street_alias WHERE municipality_code=? AND compact>=? AND compact<? AND length(compact) BETWEEN ? AND ? AND (?='' OR kind=?) ORDER BY compact,kind,label_key,label LIMIT 129").all(code,prefix,prefix+'\uffff',compact.length-1,compact.length+1,kind,kind);
   if(aliases.length>128)return [];
   const candidates=aliases.map(r=>[oneEdit(compact,r.compact),r]).filter(([d])=>d<=1);
   if(!candidates.length)return [];
   const best=Math.min(...candidates.map(([d])=>d)),matching=candidates.filter(([d])=>d===best).map(([,r])=>r);
   if(new Set(matching.map(r=>r.label_key)).size!==1)return [];
   const labels=[...new Set(matching.map(r=>r.label))].sort();
   rows=db.prepare('SELECT * FROM street WHERE municipality_code=? AND label IN ('+labels.map(()=>'?').join(',')+') ORDER BY observations DESC,id LIMIT ?').all(code,...labels,limit);recovered=!!rows.length;
  }
 }
 return rows.map(r=>({id:r.id,source:'IBGE_CNEFE_2022',kind:'street_cluster',label:r.label,municipality:r.municipality,uf:r.uf,locality:r.locality,postcode:r.postcode,lat:r.lat,lng:r.lng,precision:'approximate_street_cluster_2022',match_type:recovered?'recovered_street_name':'indexed_search',candidate:true,eligible_for_ride:false,requires_confirmation:true}));
}
let db;
try{
 const {index,q,municipality,limit}=workerData;
 if(!Object.hasOwn(cities,municipality)||typeof q!=='string'||q.trim().length<3||q.length>120||/[\p{C}]/u.test(q)||!Number.isInteger(limit)||limit<1||limit>20)throw Error('invalid');
 db=new DatabaseSync(index,{readOnly:true,allowExtension:false});
 db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF;');
 db.function('normalized_label',{deterministic:true},norm);
 const rows=query(db,q,municipality,limit);
 if(rows.some(r=>r.municipality!==cities[municipality])||Buffer.byteLength(JSON.stringify(rows))>65536)throw Error('invalid response');
 parentPort.postMessage({ok:true,rows});
}catch{parentPort.postMessage({ok:false});}finally{db?.close();}
