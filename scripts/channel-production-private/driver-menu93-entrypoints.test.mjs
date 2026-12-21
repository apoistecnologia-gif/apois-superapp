// Motorista-only integration smoke. No app build, back end, real logout or web server.
// node driver-menu93-entrypoints.test.mjs <composed module> <playwright dir> <Chrome> <existing private temp dir on D:>
import assert from 'node:assert/strict';
import { mkdtemp, readFile, realpath } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [moduleDir, tools, chrome, tempDir] = process.argv.slice(2);
assert.equal(process.argv.length, 6);
const root = await realpath(moduleDir), temp = await realpath(tempDir);
assert.equal(root, resolve(moduleDir)); assert.equal(basename(root), 'partner-motorista');
assert.equal(basename(dirname(root)), '.work'); assert.match(temp, /^D:\\.+/i);
const tmp = await mkdtemp(join(temp, 'entries-')); Object.assign(process.env, { TMP:tmp, TEMP:tmp, TMPDIR:tmp });
const local = createRequire(join(root, 'package.json'));
const dep = name => import(pathToFileURL(local.resolve(name)).href);
const { build, normalizePath } = await dep('vite');
const react = (await dep('@vitejs/plugin-react')).default, tailwind = (await dep('@tailwindcss/vite')).default;
const src = name => readFile(join(root, 'src', name), 'utf8');
const css = [...(await src('mobile.tsx')).matchAll(/^import ["']\.\/(.+?\.css)["'];/gm)].map(m => `import './${m[1]}';`).join('\n');
const fixture = (await readFile(new URL('driver-menu93.fixture.tsx', import.meta.url), 'utf8')).split(/\/\/ (?:BEGIN|END)_SERVICE_FIXTURE/)[1];
assert.ok(fixture.includes('export const supabase ='));
const mod = n => normalizePath(join(root, 'src', `qa93-entries-${n}.tsx`));
const definitions = new Map([
  [mod('service'), fixture.replace('export const supabase =', 'const daily =') + `
export const supabase = {...daily, async rpc(name, args) {
  if (name !== 'get_driver_financial_dashboard' || args?._to?.endsWith('.999999Z')) return daily.rpc(name,args);
  log.push('finance-screen'); return {error:null,data:{ok:true,driver_id:accounts[state.owner].id,
    period:{from:args._from,to:args._to,settled_earnings_cents:0,settled_rides:0},kpis:{today_cents:0,last_7_days_cents:0,month_cents:0},
    wallet:{balance_cents:0,available_balance_cents:0,pending_balance_cents:0,debt_balance_cents:0,updated_at:args._to},
    payout:{enabled:false,min_withdrawal_cents:1},settlements:[],withdrawals:[]}}; }};
export async function signOutDriverOnThisDevice(){log.push('guarded-local-exit');}
export const ApoisDriverBottomNav = () => null;`],
  [mod('entry'), `${css}
import {createRoot} from 'react-dom/client';
import {createHashHistory,createRootRoute,createRoute,createRouter,Outlet,RouterProvider} from '@tanstack/react-router';
import {MovviHeader} from '@/components/MovviHeader';
import {Route as gains} from '@/routes/motorista.ganhos';
const parent=createRootRoute({component:Outlet});
const header=createRoute({getParentRoute:()=>parent,path:'/motorista/corridas',component:()=> <MovviHeader/>});
gains.update({id:'/motorista/ganhos',path:'/motorista/ganhos',getParentRoute:()=>parent});
const router=createRouter({history:createHashHistory(),routeTree:parent.addChildren([header,gains])});
document.documentElement.dataset.appRole='motorista';createRoot(document.getElementById('root')).render(<RouterProvider router={router}/>);`],
]);
const { output } = await build({ root, configFile:false, envDir:false, publicDir:false, logLevel:'error',
  define:{ 'import.meta.env.QA_STATIC_MENU':'true' }, resolve:{ alias:[
    ...['@/integrations/supabase/client','@/lib/driverLocalSignOut','@/components/ApoisDriverBottomNav'].map(find=>({find,replacement:mod('service')})),
    {find:'@',replacement:normalizePath(join(root,'src'))}] },
  plugins:[{name:'qa-only',enforce:'pre',resolveId(id){if(definitions.has(id))return id},load(id){return definitions.get(id)}},react(),tailwind()],
  build:{write:false,emptyOutDir:false,cssCodeSplit:false,rolldownOptions:{input:mod('entry')}} });
const chunks = output.filter(c=>c.type==='chunk'), ids = chunks.flatMap(c=>Object.keys(c.modules));
for(const name of ['components/MovviHeader.tsx','routes/motorista.ganhos.tsx','components/DriverSideMenu.tsx','components/DriverMenu93.tsx','lib/driverFinance.mobile.ts']) {
  assert.ok(ids.some(id=>id.endsWith('/'+name)), name);
}
assert.ok(!ids.some(id=>/\/(?:integrations\/supabase\/client|driverLocalSignOut)\.ts$/.test(id)));
const origin='http://127.0.0.1:4193', assets=new Map();
for(const c of output) assets.set(origin+'/'+c.fileName, {body:Buffer.from(c.type==='chunk'?c.code:c.source),contentType:c.fileName.endsWith('.css')?'text/css':'text/javascript'});
const entry=chunks.find(c=>c.isEntry).fileName, style=output.find(c=>c.fileName.endsWith('.css')).fileName;
assets.set(origin+'/', {contentType:'text/html', body:`<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><link rel="stylesheet" href="/${style}"><div id="root"></div><script type="module" src="/${entry}"></script></html>`});
const { chromium } = createRequire(resolve(tools,'package.json'))('playwright-core');
const browser = await chromium.launch({executablePath:await realpath(chrome),headless:true,args:['--disable-background-networking','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND']});
try {
  const ctx = await browser.newContext({locale:'pt-BR',timezoneId:'America/Recife',viewport:{width:360,height:800},isMobile:true,hasTouch:true,serviceWorkers:'block',permissions:[]});
  const unexpected=[];
  await ctx.route('**/*',r=>{const a=assets.get(r.request().url());if(a&&r.request().method()==='GET')return r.fulfill(a);unexpected.push('network');return r.abort()});
  await ctx.routeWebSocket('**/*',s=>{unexpected.push('ws');return s.close()});
  const page=await ctx.newPage();page.setDefaultTimeout(9000);page.on('pageerror',e=>unexpected.push(e.name));
  await page.goto(origin+'/#/motorista/corridas');
  const open=async()=>{await page.getByRole('button',{name:'Abrir menu lateral'}).tap();await page.locator('[data-apois-driver-sidebar-profile-v3]').waitFor()};
  const close=async()=>{await page.getByRole('button',{name:'Fechar',exact:true}).tap();await page.getByRole('dialog').waitFor({state:'detached'})};
  await open(); await close(); await open();
  await page.getByRole('dialog').locator('a[href$="/motorista/ganhos"]').tap();
  await page.locator('[data-apois-premium-screen="driver-finance"]').waitFor();
  await page.getByRole('heading',{name:'Ganhos liquidados'}).waitFor();
  await open(); await close();
  const logout=page.locator('[data-driver-logout93]');
  for (const path of ['ganhos','corridas']) {
    if(path==='corridas') await page.goto(origin+'/#/motorista/corridas');
    await page.evaluate(()=>window.qa93.set({serverOnline:true})); await open(); assert.ok(await logout.isDisabled()); await close();
    await page.evaluate(()=>window.qa93.set({serverOnline:false,active:true})); await open(); await logout.tap();
    await page.getByText('Conclua a corrida ativa antes de sair.').waitFor();
    const count=()=>page.evaluate(()=>window.qa93.log.filter(v=>v==='guarded-local-exit').length);const before=await count();
    await page.evaluate(()=>window.qa93.set({active:false})); await logout.tap(); await page.getByRole('dialog').waitFor({state:'detached'});
    assert.equal(await count(),before+1); console.log('PASS entry:',path,'open/close, online + active blocked, offline callback once');
  }
  assert.ok(await page.evaluate(()=>window.qa93.log.includes('finance-screen')&&!window.qa93.log.some(v=>v.startsWith('unexpected:'))));
  assert.deepEqual(unexpected,[]); console.log('BHO1193_HEADER_TO_REAL_EARNINGS_AND_TWO_ENTRIES_OK_NO_NETWORK');
} finally { await browser.close(); }
