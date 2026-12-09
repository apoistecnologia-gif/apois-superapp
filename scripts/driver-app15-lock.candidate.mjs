// APP15: source QA lock resolution and exact-lock install; no version or signing authority.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {audit,parseLock} from './verify-tanstack-security.mjs';
const need=(ok,msg)=>{if(!ok)throw Error(msg)};
const pin='1.168.60';
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=(p)=>{const s=fs.lstatSync(p);need(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<32*1024*1024,'unsafe file '+path.basename(p));return fs.readFileSync(p)};
export function planDriverManifest(raw){
 const p=JSON.parse(raw);
 need(p.dependencies?.['@tanstack/react-start']==='^1.168.26'||p.dependencies?.['@tanstack/react-start']===pin,'unexpected React Start declaration');
 need(!p.resolutions&&!p.workspaces&&!p.catalog&&!p.catalogs&&!p.patchedDependencies,'unexpected dependency resolution configuration');
 // The historical QA307 hardener already pins this exact compatibility trio.
 const expected={'@tanstack/react-start':pin,'@tanstack/react-router':'1.170.41','@tanstack/start-server-core':'1.169.39'};
 if(p.overrides){
  need(Object.keys(p.overrides).length===3&&Object.entries(expected).every(([k,v])=>p.overrides[k]===v),'unexpected overrides');
  need(p.dependencies['@tanstack/react-router']==='1.170.41','historical Router pin drift');
 }
 for(const k of ['devDependencies','optionalDependencies','peerDependencies'])need(!p[k]?.['@tanstack/react-start'],'duplicate React Start');
 p.dependencies['@tanstack/react-start']=pin;
 return JSON.stringify(p,null,2)+'\n';
}
export function verifyLock(role,manifest,lock){
 const p=JSON.parse(manifest),l=parseLock(lock);
 need(l?.lockfileVersion===1&&l.packages&&l.workspaces?.[''],'invalid Bun lock');
 for(const k of ['dependencies','devDependencies','optionalDependencies','peerDependencies']){
  const a=p[k]??{},b=l.workspaces[''][k]??{};
  need(Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([n,v])=>b[n]===v),'manifest/lock mismatch '+k);
 }
 if(role==='driver'){
  need(p.dependencies?.['@tanstack/react-start']===pin,'React Start not pinned');
  const report=audit(lock);need(report.pass,'APP15 vulnerable or missing resolution');
  need(l.packages['@tanstack/react-start']?.[0]==='@tanstack/react-start@'+pin,'direct React Start resolution drift');
 }else{
  need(role==='shell','invalid role');
  for(const [key,entry] of Object.entries(l.packages)){
   need(!/@tanstack\/(react-start|solid-start|vue-start|start-server-core)(?:@|$|\/)/.test(key)&&!/@tanstack\/(react-start|solid-start|vue-start|start-server-core)@/.test(String(entry?.[0])),'shell has Start dependency; review required');
  }
 }
 return {manifestSha256:sha(manifest),lockSha256:sha(lock)};
}
function bun(args,cwd){
 const r=spawnSync('bun',args,{cwd,stdio:'inherit',env:{...process.env,BUN_CONFIG_NO_PROGRESS:'1'}});
 need(!r.error&&r.status===0,'Bun operation failed');
}
// Exact private QA artifacts previously resolved by Bun; not release receipts.
const qaPins=Object.freeze({
 initial:{role:"driver",manifestSha256:"3af6f6455f278aa7bb178b9fd996654c4d8a53de855e66f7835e914b4901608d",lockSha256:"89a7bdce44b7c4599418d4d9ea72a8aef1d332f127dc30bd475d2141b491b3de"},
 final:{role:"driver",manifestSha256:"d45f48b2543727684dea5bb6c238f03646557b8d1d49d9ee9892b0e950669002",lockSha256:"7da9b9a1fad320df32776180770a97db4288dc0398cdd42841510ccbc9af23a2"},
 shell:{role:"shell",manifestSha256:"f39a0aff61cf5bf012c079b0e4e8d414694ce63c2a4c3ab0cb84bce8d394944d",lockSha256:"1b6d26c898ab7546749a895184db4a9b2c22687db390c2042820216b1ed9f001"}
});
export function verifyPinnedQaInput(stage,role,effectiveManifest,artifactManifest,artifactLock){
 need(Object.hasOwn(qaPins,stage)&&qaPins[stage].role===role,"unknown QA stage");
 const expected=qaPins[stage];
 need(effectiveManifest===artifactManifest,"effective QA manifest differs from approved source QA");
 const result=verifyLock(role,artifactManifest,artifactLock);
 need(result.manifestSha256===expected.manifestSha256&&result.lockSha256===expected.lockSha256,"pinned QA hash mismatch");
 return result;
}
function run(mode,role,dir,approved){
 const stage=path.join(fs.realpathSync(process.env.RUNNER_TEMP),'apois-qa307-official');
 const expected=path.join(stage,role==='driver'?'.work/partner-motorista':role==='shell'?'superapp/partner-shell':'invalid');
 need(fs.realpathSync(dir)===expected,'wrong disposable workspace');
 const v=spawnSync('bun',['--version'],{encoding:'utf8'});need(v.status===0&&v.stdout.trim()==='1.3.14','Bun version mismatch');
 const m=path.join(dir,'package.json'),l=path.join(dir,'bun.lock');
 if(mode==='resolve'){
  if(role==='driver')fs.writeFileSync(m,planDriverManifest(read(m).toString()));
  bun(['install','--lockfile-only','--ignore-scripts'],dir);
  const hashes=verifyLock(role,read(m).toString(),read(l).toString());
  console.log(JSON.stringify({role,...hashes,bun:'1.3.14',reviewRequired:true,releaseApproved:false}));
  return;
 }
 if(mode==='qa-pinned-install'){
  need(process.env.APOIS_DRIVER_SOURCE_QA_ONLY==='1','source QA scope required');
  need(process.env.CORRIDAS_VITE_SUPABASE_PUBLISHABLE_KEY==='sb_publishable_OFFLINE_BASELINE_QA_DO_NOT_DISTRIBUTE','offline test key required');
  need(Object.hasOwn(qaPins,approved)&&qaPins[approved].role===role,'unknown QA stage');
  const root=fs.realpathSync(process.env.RUNNER_TEMP),artifact=path.join(root,approved==='shell'?'app15-seed':'app15-bho93',approved);
  need(fs.realpathSync(artifact)===artifact,'unexpected QA artifact location');
  const manifest=role==='driver'?planDriverManifest(read(m).toString()):read(m).toString();
  const am=read(path.join(artifact,'package.json')).toString(),al=read(path.join(artifact,'bun.lock')).toString();
  const hashes=verifyPinnedQaInput(approved,role,manifest,am,al);
  if(fs.existsSync(l))read(l);
  fs.writeFileSync(m,manifest);fs.writeFileSync(l,al);
  bun(['install','--frozen-lockfile'],dir);
  const after=verifyPinnedQaInput(approved,role,read(m).toString(),am,read(l).toString());
  need(after.lockSha256===hashes.lockSha256,'frozen QA input changed');
  if(role==='driver')need(JSON.parse(read(path.join(dir,'node_modules/@tanstack/react-start/package.json')).toString()).version===pin,'installed React Start differs');
  console.log(JSON.stringify({role,stage:approved,...hashes,bun:'1.3.14',sourceQaOnly:true,releaseApproved:false,pinnedQa:true}));
  return;
 }
 if(mode==='qa-resolve-install'){
  need(role==='driver'&&process.env.APOIS_DRIVER_SOURCE_QA_ONLY==='1','source QA scope required');
  need(process.env.CORRIDAS_VITE_SUPABASE_PUBLISHABLE_KEY==='sb_publishable_OFFLINE_BASELINE_QA_DO_NOT_DISTRIBUTE','offline test key required');
  const manifest=planDriverManifest(read(m).toString());
  fs.writeFileSync(m,manifest);
  bun(['install','--lockfile-only','--ignore-scripts'],dir);
  const lock=read(l).toString(),hashes=verifyLock(role,manifest,lock);
  bun(['install','--frozen-lockfile'],dir);
  const after=verifyLock(role,read(m).toString(),read(l).toString());
  need(after.manifestSha256===hashes.manifestSha256&&after.lockSha256===hashes.lockSha256,'frozen QA install mutated inputs');
  const installed=JSON.parse(read(path.join(dir,'node_modules/@tanstack/react-start/package.json')).toString());
  need(installed.version===pin,'installed React Start differs');
  console.log(JSON.stringify({role,...hashes,stage:approved,bun:'1.3.14',sourceQaOnly:true,releaseApproved:false}));
  return;
 }
 need(mode==='install-reviewed'&&approved&&path.isAbsolute(approved),'reviewed receipt required');
 const receipt=JSON.parse(read(approved).toString());
 const expectedStage=receipt.stage;
 need(Object.hasOwn(qaPins,expectedStage)&&qaPins[expectedStage].role===role,'unreviewed stage');
 need(approved===path.join(fs.realpathSync(process.env.RUNNER_TEMP),'app15-reviewed',expectedStage,'receipt.json')&&fs.realpathSync(approved)===approved,'unexpected reviewed receipt path');
 const manifest=role==='driver'?planDriverManifest(read(m).toString()):read(m).toString();
 const reviewedLock=read(path.join(path.dirname(approved),'bun.lock'));
 const hashes=verifyLock(role,manifest,reviewedLock.toString());
 need(hashes.manifestSha256===qaPins[expectedStage].manifestSha256&&hashes.lockSha256===qaPins[expectedStage].lockSha256,'reviewed inputs drift');
 const expectedReceipt={schema:1,role,stage:expectedStage,...hashes,bun:'1.3.14',reviewed:true,releaseApproved:false,scope:'driver-dependency-review-only',baseline:'328172f7a14101300de6adba8159436899c2ddd9',migration:'ad2a09d8ec9d80d5012db5a4c57b9561f77222a4',qaCommit:'9336045fed8c5fa154e215f838a512d51d572471',qaRun:'48129256965',backupCommit:'22e5edd8dbc328f77acf3fbbd7dc261123592e91',backupSha256:'eecc783e64a34091debdeca2ae0817d52637b8d9fc77c301588115d7c235695b'};
 need(Object.keys(receipt).length===Object.keys(expectedReceipt).length&&Object.entries(expectedReceipt).every(([k,v])=>receipt[k]===v),'reviewed receipt evidence mismatch');
 // Never resolve dependencies in the release install path.
 if(role==='driver')fs.writeFileSync(m,manifest);
 if(fs.existsSync(l))read(l); // reject symbolic links or nonregular destination
 fs.writeFileSync(l,reviewedLock);
 bun(['install','--frozen-lockfile'],dir);
 const after=verifyLock(role,read(m).toString(),read(l).toString());
 need(after.manifestSha256===hashes.manifestSha256&&after.lockSha256===hashes.lockSha256,'frozen install mutated inputs');
 if(role==='driver'){
  const installed=JSON.parse(read(path.join(dir,'node_modules/@tanstack/react-start/package.json')).toString());
  need(installed.version===pin,'installed React Start differs');
 }
 console.log('APP15_REVIEWED_FROZEN_INSTALL_OK '+role);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{run(...process.argv.slice(2))}catch(e){console.error('APP15_DRIVER_REJECTED: '+e.message);process.exitCode=1}
}
