// Offline: node --experimental-strip-types --test corridas-opening.test.mjs
// APOIS_OPENING_DRIVER and APOIS_OPENING_PASSENGER are the staged project roots.
// APOIS_OPENING_TMP is disposable local space; optional APOIS_OPENING_CHROME
// and APOIS_OPENING_PLAYWRIGHT (playwright-core/index.mjs) enable real rendering.
import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createContext,runInContext,runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
import {tmpdir} from 'node:os';
import {opening,install} from './corridas-opening.mjs';
import {protectEmbeddedViewport} from '../protect-apois-embedded-viewport-v1.mjs';

const env=process.env;
const project=fileURLToPath(new URL('../../',import.meta.url));
const driver=env.APOIS_OPENING_DRIVER, passenger=env.APOIS_OPENING_PASSENGER;
const tmpRoot=resolve(env.APOIS_OPENING_TMP||tmpdir());
const scratch=mkdtempSync(join(tmpRoot,'opening86-'));
after(()=>{
  assert.equal(dirname(scratch),tmpRoot);
  rmSync(scratch,{recursive:true,force:true});
});
const read=path=>readFileSync(path,'utf8');
const main='index.html', welcome='motorista-welcome.html';
const home={passenger:'/modules/corridas/index.html',driver:'/modules/motorista/index.html#/motorista/app'};
const products={passenger:'Corridas',driver:'Motorista'};

// Rebuild just the same HTML as the historical build scripts. No app bundle,
// native project, credentials, or APK is required to exercise the entrypoints.
async function fixture(role,root){
  const original=join(scratch,role+'-original'), dist=join(scratch,role);
  mkdirSync(original);mkdirSync(dist);
  const drv=role==='driver';
  const base=join(root,'superapp',drv?'partner-shell':'shell');
  const brand='data:image/png;base64,'+read(join(root,'superapp/branding/apois-client-red-logo.b64')).trim();
  const html=read(join(base,drv?main:'corridas-only.html'));
  const marker=drv?'__APOIS_BRAND_DATA_URL__':'./assets/apois-brand.png';
  assert.equal(html.split(marker).length,2);
  writeFileSync(join(original,main),html.replace(marker,brand));
  protectEmbeddedViewport(original,[]);
  if(drv){
    writeFileSync(join(original,welcome),read(join(base,welcome)));
  }else{
    // The real email return bridge is installed *after* the passenger build.
    const bridge=read(join(project,'scripts/cartography-only/install-passenger-email-return-bridge.mjs'));
    const api=await import('../cartography-only/passenger-email-return.ts');
    const body=bridge.slice(bridge.indexOf('const body='),bridge.indexOf('// Exercise the actual'));
    const snippet=runInNewContext(body+'\nbody("./modules/corridas/index.html#/login")',api);
    const shell=read(join(original,main)).replace("if(path==='corridas-confirm')return go(login);",
      '/* Dedicated Corridas email-return bridge owns confirmation. */');
    writeFileSync(join(original,main),shell.replace('</body>',()=>snippet+'\n</body>'));
  }
  for(const name of drv?[main,welcome]:[main])writeFileSync(join(dist,name),read(join(original,name)));
  install(role,dist,'apply',original);
  install(role,dist,'verify',original);
  return {original,dist,html:read(join(dist,main))};
}

const shells={passenger:await fixture('passenger',passenger||project)};
if(driver)shells.driver=await fixture('driver',driver);
for(const [role,{dist,original,html}] of Object.entries(shells)){
  test(role+': integridade por marcador e por conteúdo byte a byte',()=>{
    assert.equal(html.split(`data-apois-opening="${products[role]}"`).length,2);
    assert.ok(html.includes('data-apois-embedded-viewport-v1'));
    assert.ok(!html.includes('welcome-enter'));
    assert.throws(()=>install(role,dist,'apply',original),/SHELL_DRIFT/);
    assert.throws(()=>opening(html,role),/ALREADY_APPLIED/);
    for(const name of role==='driver'?[main,welcome]:[main]){
      const path=join(dist,name), expected=read(path);
      writeFileSync(path,expected.replace('3700','5700'));
      assert.throws(()=>install(role,dist,'verify',original),/OPENING_DRIFT/);
      writeFileSync(path,expected);
    }
    install(role,dist,'verify',original);
  });
}

// Run the actual entry script, with a deterministic native bridge and clock.
// Stand-ins never create a real auth session or call Supabase.
const storage=()=>{
  const items=new Map();
  return {getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)};
};
async function launch(role,{url,stall,push,lock,reduced,seen,legacy,local,crypto=webcrypto}={}){
  const html=legacy?read(join(shells.driver.dist,welcome)):shells[role].html;
  const sessionStorage=seen||storage(),localStorage=local||storage();
  const events={},moves=[],timers=new Map();
  const view={dataset:{apoisOpening:products[role]},addEventListener:(name,fn)=>{events[name]=fn;}};
  const action=target=>moves.push(target.replace('https://localhost','').replace(/^\.\//,'/'));
  const calls={launch:0,links:0};
  const addListener=async(name,fn)=>{if(name==='appUrlOpen')calls.links++;events[name]=fn;};
  const App={addListener,getLaunchUrl:async()=>{calls.launch++;return stall?new Promise(()=>{}):{url};}};
  if(push)sessionStorage.setItem('apois-parceiro:pending-push',JSON.stringify(push));
  if(lock)localStorage.setItem('apois-parceiro:operational-role',lock);
  const context=createContext({URL,URLSearchParams,localStorage,sessionStorage,crypto,TextEncoder,
    document:{getElementById:()=>view,querySelectorAll:()=>[]},
    window:{addEventListener:addListener,matchMedia:()=>({matches:reduced}),
      location:{replace:action,assign:action,origin:'https://localhost',href:'https://localhost/'},
      Capacitor:{Plugins:{App,PushNotifications:{addListener},Browser:{close:async()=>{}}}}},
    setTimeout:(fn,ms)=>{timers.set(ms,fn);return ms;},clearTimeout:ms=>timers.delete(ms)});
  for(const script of html.matchAll(/<script(?: data-apois-corridas-email-return-v1)?>([\s\S]*?)<\/script>/g)){
    runInContext(script[1],context);
  }
  await new Promise(resolve=>setImmediate(resolve));
  return {view,moves,events,sessionStorage,localStorage,timers,calls,fire:ms=>timers.get(ms)?.()};
}

for(const role of Object.keys(shells)){
  test(role+': 3,7 s mesmo com ponte parada, movimento reduzido e retomada única',async()=>{
    const cold=await launch(role,{stall:true});
    assert.equal(cold.timers.size,1);
    cold.events.animationend({target:{},animationName:'a86-exit'});
    assert.deepEqual(cold.moves,[]);
    cold.fire(3700);
    cold.events.animationend({target:cold.view,animationName:'a86-exit'});
    assert.deepEqual(cold.moves,[home[role]]);
    const warm=await launch(role,{seen:cold.sessionStorage});
    assert.ok(warm.view.hidden);
    assert.deepEqual(warm.moves,[home[role]]);
    const reduced=await launch(role,{reduced:true});
    reduced.fire(550);
    assert.deepEqual(reduced.moves,[home[role]]);
    const lost=await launch(role);
    lost.events.pagehide();
    lost.fire(3700);
    assert.deepEqual(lost.moves,[]);
  });
}

test('passageiro: login Google e recuperação têm prioridade sobre a abertura',async()=>{
  const oauth='br.com.apois.app://auth/corridas-google?code=synthetic';
  const callback=await launch('passenger',{url:oauth});
  callback.fire(3700);
  assert.deepEqual(callback.moves,[home.passenger+'#/login']);
  assert.equal(JSON.parse(callback.localStorage.getItem('apois-superapp:corridas-google-url')).url,oauth);
  const reset='br.com.apois.app://auth/corridas-reset';
  const live=await launch('passenger');
  live.events.appUrlOpen({url:reset});
  live.fire(3700);
  assert.equal(live.sessionStorage.getItem('apois-superapp:corridas-recovery-url'),reset);
  assert.deepEqual(live.moves,[home.passenger]);
  assert.equal(shells.passenger.html.split('data-apois-corridas-email-return-v1').length,2);
});

test('passageiro: confirmação em retomada, troca ao final, duplicata e ponte interrompida',async()=>{
  const url='br.com.apois.app://auth/corridas-confirm?code=synthetic';
  const change='br.com.apois.app://auth/corridas-email-change?error=expired';
  const key='apois-superapp:corridas-email-return-v1';
  const seen=storage();
  seen.setItem('apois:opening86:Corridas','1');
  let resolveDigest;
  const crypto={subtle:{digest:()=>new Promise(resolve=>{resolveDigest=resolve;})}};
  const complete=async n=>{resolveDigest(new Uint8Array([n]));await new Promise(r=>setImmediate(r));};
  const warm=await launch('passenger',{url,seen,crypto});
  assert.deepEqual(warm.calls,{launch:1,links:1});
  warm.events.appUrlOpen({url});
  warm.fire(350);
  assert.deepEqual(warm.moves,[]);
  await complete(1);
  assert.equal(warm.moves.length,1);
  assert.match(warm.moves[0],/\/modules\/corridas\/index.html\?apoisEmailReturn=\d+#\/login$/);
  const notice=JSON.parse(seen.getItem(key));
  assert.equal(notice.kind,'confirm');
  assert.equal(notice.state,'returned');
  assert.ok(!seen.getItem(key).includes('synthetic'));
  const duplicate=await launch('passenger',{url,seen,crypto});
  await complete(1);
  assert.deepEqual(duplicate.moves,[home.passenger]);
  const live=await launch('passenger',{crypto});
  live.events.appUrlOpen({url:change});
  live.fire(3700);
  assert.deepEqual(live.moves,[]);
  await complete(2);
  assert.equal(live.moves.length,1);
  assert.equal(JSON.parse(live.sessionStorage.getItem(key)).kind,'change');
  assert.equal(JSON.parse(live.sessionStorage.getItem(key)).state,'rejected');
  const stalled=await launch('passenger',{url,crypto});
  stalled.fire(1000);
  stalled.fire(3700);
  await complete(3);
  stalled.events.appUrlOpen({url:'br.com.apois.app://auth/corridas-reset'});
  assert.deepEqual(stalled.moves,[home.passenger]);
  assert.equal(stalled.sessionStorage.getItem(key),null);
  assert.equal(stalled.sessionStorage.getItem('apois-superapp:corridas-recovery-url'),null);
});

if(driver){
  test('motorista: callback > push pendente > função operacional; bloqueio cruzado sem navegação dupla',async()=>{
    const push={ride_id:'synthetic'};
    const key='apois-parceiro:pending-push';
    const url='apoismotorista://auth/google?code=synthetic';
    const callback=await launch('driver',{push,url,lock:'motorista'});
    callback.fire(3700);
    callback.events.pushNotificationActionPerformed({notification:{data:push}});
    assert.deepEqual(callback.moves,['/modules/motorista/index.html#/motorista/login']);
    assert.equal(callback.sessionStorage.getItem('apois-parceiro:motorista-google-url'),url);
    assert.ok(callback.sessionStorage.getItem(key));
    const pending=await launch('driver',{push});
    assert.equal(pending.sessionStorage.getItem(key),null);
    assert.deepEqual(pending.moves,[home.driver]);
    const locked=await launch('driver',{push:{order_id:'synthetic'},lock:'motorista'});
    locked.fire(3700);
    assert.deepEqual(locked.moves,[home.driver]);
    const current=await launch('driver',{lock:'motorista'});
    assert.deepEqual(current.moves,[home.driver]);
    const live=await launch('driver');
    live.events.pushNotificationActionPerformed({notification:{data:push}});
    live.events.appUrlOpen({url});
    live.fire(3700);
    assert.deepEqual(live.moves,[home.driver]);
    assert.equal(live.sessionStorage.getItem('apois-parceiro:motorista-google-url'),null);
    const legacy=await launch('driver',{legacy:true,seen:live.sessionStorage});
    assert.ok(legacy.view.hidden);
    assert.deepEqual(legacy.moves,[home.driver]);
  });
}

if(passenger&&driver){
  test('rotas geradas: sem sessão, sessão restaurada e consulta interrompida; pendência intocada',async()=>{
    const src=join(passenger,'.work/corridas/src');
    const paxRoute=read(join(src,'routes/_public.index.tsx'));
    const decision=paxRoute.match(/useEffect\(\(\) => \{([\s\S]*?)\}, \[authState, navigate\]\);/)[1];
    const driverRoute=read(join(driver,'.work/partner-motorista/src/routes/motorista.app.tsx'));
    const guard=driverRoute.match(/(const \{ data, error \} = await supabase\.auth\.getSession\(\);[\s\S]*?)\n  \},\r?\n  component: MotoristaAppRoute/)[1];
    const panel=read(join(src,'lib/passenger-pending-panel-bho459.tsx'));
    const trip=read(join(src,'components/rides/active/ApoisTripInProgressPremium.tsx'));
    assert.ok(panel.includes('apois.ride.pending.v1.'));
    assert.ok(trip.includes('useEffect719(')&&trip.includes('passenger===owner'));
    const tripCheck=trip.match(/(const scope=authState==="authenticated"[\s\S]*?):null;/)[0];
    const scope=patch=>runInNewContext(tripCheck+'\nscope',{authState:'authenticated',
      account:'login',session:{user:{id:'login'}},passenger:'profile',owner:'profile',
      contextKey:'session',driver:'driver',id:'ride',phase:'em_viagem',uuid:Boolean,...patch});
    assert.ok(scope({}));
    assert.equal(scope({authState:'loading'}),null);
    assert.equal(scope({owner:'other'}),null);
    assert.notEqual(scope({driver:'other'}),scope({}));
    for(const state of ['authenticated','unauthenticated','loading']){
      const pending='apois.ride.pending.v1.synthetic';
      const local=storage();
      local.setItem(pending,'fixture');
      const launchPax=await launch('passenger',{local});
      launchPax.fire(3700);
      assert.deepEqual(launchPax.moves,[home.passenger]);
      assert.equal(local.getItem(pending),'fixture');
      const targets=[];
      runInNewContext(decision,{authState:state,navigate:({to})=>targets.push(to)});
      assert.deepEqual(targets,state==='authenticated'?['/inicio']:state==='loading'?[]:['/login']);
      const launchDriver=await launch('driver');
      launchDriver.fire(3700);
      assert.deepEqual(launchDriver.moves,[home.driver]);
      const response={data:{session:state==='authenticated'?{}:null},error:state==='loading'?new Error('offline'):null};
      const result=runInNewContext(`(async()=>{${guard}})()`,{
        supabase:{auth:{getSession:async()=>response}},redirect:({to})=>new Error(to)});
      if(state==='authenticated')await result;
      else await assert.rejects(result,state==='loading'?/offline/:/motorista\/login/);
    }
  });
}

if(env.APOIS_OPENING_CHROME){
  test('Chromium offline: primeira pintura, conteúdo, tempo, destino e retorno de e-mail',async()=>{
    const {chromium}=await import(env.APOIS_OPENING_PLAYWRIGHT?
      pathToFileURL(env.APOIS_OPENING_PLAYWRIGHT).href:'playwright-core');
    const context=await chromium.launchPersistentContext(join(scratch,'profile'),{
      executablePath:env.APOIS_OPENING_CHROME,headless:true,offline:true,serviceWorkers:'block',
      downloadsPath:join(scratch,'downloads'),artifactsDir:join(scratch,'artifacts'),
      args:['--disable-background-networking','--disable-crash-reporter','--disable-component-update',
        '--host-resolver-rules=MAP * ~NOTFOUND','--no-first-run'],
      env:{...env,TEMP:scratch,TMP:scratch,TMPDIR:scratch},timeout:60000,
    });
    try{
      const errors=[];
      for(const [role,{html}] of Object.entries(shells)){
        const page=await context.newPage();
        await page.setViewportSize(role==='driver'?{width:360,height:800}:{width:320,height:568});
        page.on('pageerror',e=>errors.push(e.message));
        await page.route('**/*',route=>{
          const url=new URL(route.request().url());
          if(url.origin!=='https://localhost'){errors.push(url.origin);return route.abort();}
          return route.fulfill({status:200,contentType:'text/html',body:url.pathname==='/'?html:'<!doctype html><p>Destino protegido</p>'});
        });
        await page.addInitScript(()=>{
          if(location.pathname!=='/')return;
          if(location.search==='?email')window.Capacitor={Plugins:{App:{
            addListener:async()=>{},getLaunchUrl:async()=>({url:'br.com.apois.app://auth/corridas-confirm?code=synthetic'})}}};
          const start=performance.now();
          window.addEventListener('pagehide',()=>{
            const view=document.getElementById('apois-start86');
            const slogan=view.querySelector('.slogan');
            const rect=slogan.getBoundingClientRect();
            sessionStorage.setItem('qa-render',JSON.stringify({
              elapsed:Math.round(performance.now()-start),count:document.querySelectorAll('[data-apois-opening]').length,
              background:getComputedStyle(document.body).backgroundColor,hidden:view.hidden,
              complete:[...view.querySelectorAll('img')].every(img=>img.complete&&img.naturalWidth>0),
              fits:rect.top>0&&rect.bottom<=innerHeight&&rect.left>=0&&rect.right<=innerWidth,
              role:view.dataset.apoisOpening,title:slogan.textContent,
            }));
          });
        });
        const visit=async(query='')=>{
          await page.goto('https://localhost/'+query,{waitUntil:'commit'});
          await page.waitForURL(/\/modules\//,{timeout:45000});
          return page.evaluate(()=>JSON.parse(sessionStorage.getItem('qa-render')));
        };
        const cold=await visit();
        assert.equal(page.url(),'https://localhost'+home[role]);
        assert.equal(cold.background,'rgb(255, 255, 255)');
        assert.equal(cold.count,1);
        assert.equal(cold.title,'APOIS, vamos?');
        assert.equal(cold.role,products[role]);
        assert.ok(!cold.hidden&&cold.complete&&cold.fits,JSON.stringify(cold));
        assert.ok(cold.elapsed>=3450,JSON.stringify(cold));
        console.log('OPENING86_RENDER',role,JSON.stringify(cold));
        const warm=await visit();
        assert.ok(warm.hidden,'a segunda visita não deve mostrar a animação');
        if(role==='passenger'){
          await visit('?email');
          assert.match(page.url(),/\?apoisEmailReturn=\d+#\/login$/);
          const notice=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('apois-superapp:corridas-email-return-v1')));
          assert.equal(notice.kind,'confirm');
          assert.equal(notice.state,'returned');
        }
        await page.close();
      }
      assert.deepEqual(errors,[]);
    }finally{await context.close();}
  });
}
