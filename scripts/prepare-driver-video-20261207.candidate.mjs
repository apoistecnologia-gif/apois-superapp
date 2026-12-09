// Candidate only: insert video correction immediately before the final frozen-build boundary.
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
export function insertVideoCorrection(script,overlay){
 const anchor='cd "$MOTORISTA"\nbun install --lockfile-only --ignore-scripts\nbun install --frozen-lockfile\nbun run typecheck\nnpm run build:motorista';
 if(typeof script!=='string'||script.split(anchor).length!==2||script.includes('apply-driver-video-20261207.candidate.mjs')||!overlay.endsWith('/scripts/apply-driver-video-20261207.candidate.mjs')||!overlay.startsWith('/')||!/^[/a-zA-Z0-9._-]+$/.test(overlay))throw Error('driver build chain drift');
 const previous=script.slice(0,script.indexOf(anchor)).trimEnd().split('\n').at(-1);
 if(!previous?.includes('apply-driver-session-continuity.mjs')||!previous.endsWith(' "$MOTORISTA"'))throw Error('final overlay order drift');
 return script.replace(anchor,'node '+JSON.stringify(overlay)+' "$MOTORISTA"\n'+anchor);
}

export function enforceApp15BuildBoundaries(script,helper){
 const exact=(a,v)=>{if(script.split(a).length!==2)throw Error('APP15 build boundary drift: '+a);script=script.replace(a,()=>v)};
 if(!helper.startsWith('/')||!helper.endsWith('/scripts/driver-app15-lock.candidate.mjs')||!/^[/a-zA-Z0-9._-]+$/.test(helper))throw Error('APP15 helper path');
 const cmd='node '+JSON.stringify(helper)+' install-reviewed driver "$MOTORISTA" ';
 // The original reconcile script imports mobile-base and resolves an old lock. Preserve
 // the imported transformation but replace the implicit dependency resolution.
 exact('node "$ROOT/scripts/reconcile-partner-motorista-lockfile.mjs"\ncd "$MOTORISTA"\nbun install --frozen-lockfile',
 'node "$ROOT/scripts/harden-partner-motorista-mobile-base.mjs"\ncd "$MOTORISTA"\n'+cmd+'"${APP15_DRIVER_INITIAL_RECEIPT:?reviewed initial lock required}"');
 exact('cd "$MOTORISTA"\nbun install --lockfile-only --ignore-scripts\nbun install --frozen-lockfile\nbun run typecheck\nnpm run build:motorista',
 'cd "$MOTORISTA"\n'+cmd+'"${APP15_DRIVER_FINAL_RECEIPT:?reviewed final lock required}"\nbun run typecheck\nnpm run build:motorista');
 if(/(^|\n)\s*(bun|npm|yarn|pnpm)\s+(install|ci)\b/m.test(script))throw Error('unreviewed install remains in generated driver script');
 return script;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const stage=realpathSync(process.argv[2]),temp=realpathSync(process.env.RUNNER_TEMP);
 if(stage!==join(temp,'apois-qa307-official'))throw Error('unexpected staging directory');
 const p=join(stage,'.apois-qa307-vps-web.sh'),s=lstatSync(p);
 if(!s.isFile()||s.isSymbolicLink()||s.size>1024*1024)throw Error('unexpected generated script');
 const overlay=realpathSync(join(dirname(fileURLToPath(import.meta.url)),'apply-driver-video-20261207.candidate.mjs'));
 const helper=realpathSync(join(dirname(fileURLToPath(import.meta.url)),'driver-app15-lock.candidate.mjs'));
 const video=insertVideoCorrection(readFileSync(p,'utf8'),overlay);
 let result=enforceApp15BuildBoundaries(video,helper);
 if(process.argv[3]==='--source-qa-pinned'){
  if(process.argv.length!==4||process.env.APOIS_DRIVER_SOURCE_QA_ONLY!=='1'||process.env.CORRIDAS_VITE_SUPABASE_PUBLISHABLE_KEY!=='sb_publishable_OFFLINE_BASELINE_QA_DO_NOT_DISTRIBUTE')throw Error('pinned source QA not authorized');
  const replace=(a,v)=>{if(result.split(a).length!==2)throw Error('pinned QA boundary drift');result=result.replace(a,()=>v)};
  const cmd='node '+JSON.stringify(helper)+' install-reviewed driver "$MOTORISTA" ';
  const qa='node '+JSON.stringify(helper)+' qa-pinned-install driver "$MOTORISTA" ';
  replace(cmd+'"${APP15_DRIVER_INITIAL_RECEIPT:?reviewed initial lock required}"',qa+'initial');
  replace(cmd+'"${APP15_DRIVER_FINAL_RECEIPT:?reviewed final lock required}"',qa+'final');
 }else if(process.argv[3]==='--source-qa-only'){
  if(process.env.APOIS_DRIVER_SOURCE_QA_ONLY!=='1')throw Error('source QA not authorized');
  const replace=(a,v)=>{if(result.split(a).length!==2)throw Error('QA boundary drift');result=result.replace(a,()=>v)};
  const cmd='node '+JSON.stringify(helper)+' install-reviewed driver "$MOTORISTA" ';
  const qa='node '+JSON.stringify(helper)+' qa-resolve-install driver "$MOTORISTA" ';
  replace(cmd+'"${APP15_DRIVER_INITIAL_RECEIPT:?reviewed initial lock required}"',
   'cp "${APP15_DRIVER_SEED_LOCK:?verified seed required}" "$MOTORISTA/bun.lock"\n'+qa+'initial\nmkdir -p "$RUNNER_TEMP/app15-effective/initial"\ncp "$MOTORISTA/package.json" "$MOTORISTA/bun.lock" "$RUNNER_TEMP/app15-effective/initial/"');
  replace(cmd+'"${APP15_DRIVER_FINAL_RECEIPT:?reviewed final lock required}"',
   qa+'final\nmkdir -p "$RUNNER_TEMP/app15-effective/final"\ncp "$MOTORISTA/package.json" "$MOTORISTA/bun.lock" "$RUNNER_TEMP/app15-effective/final/"');
 }else if(process.argv.length!==3)throw Error('unknown build mode');
 writeFileSync(p,result);
 console.log('DRIVER_VIDEO_CORRECTION_CANDIDATE_INSERTED_BEFORE_TYPECHECK');
}
