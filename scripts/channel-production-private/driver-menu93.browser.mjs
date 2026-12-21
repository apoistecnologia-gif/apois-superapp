// Usage: node driver-menu93.browser.mjs <isolated .work/partner-motorista> <new evidence folder on D:> <Playwright tools> <Chrome executable>
// Static preview: node driver-menu93.browser.mjs --fixture-only <module> <new directory on D:>
// Component QA only. No Android, mobile app build, credentials, API calls or live browser profile.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const fixtureOnly = process.argv[2] === '--fixture-only';
const [input, evidence, tools, chrome] = process.argv.slice(fixtureOnly ? 3 : 2);
assert.ok(input && evidence && (fixtureOnly ? process.argv.length === 5 : tools && chrome), 'Expected module, new directory and either --fixture-only or tools + Chrome');
const root = await realpath(input), output = resolve(evidence);
assert.equal(root, resolve(input));
assert.equal(basename(root), 'partner-motorista');
assert.equal(basename(dirname(root)), '.work');
assert.match(output, /^D:\\.+/i);
assert.ok(!output.startsWith(root) && await realpath(dirname(output)) === dirname(output));
assert.equal(await realpath(join(root, 'node_modules')), join(root, 'node_modules'));
const sha = x => createHash('sha256').update(x).digest('hex');
const source = name => readFile(join(root, 'src', name), 'utf8');
const drawer = await source('components/DriverSideMenu.tsx');
assert.ok(drawer.includes('data-apois-driver-menu93'), 'Apply the menu overlay to the isolated tree before QA');
const styles = [...(await source('mobile.tsx')).matchAll(/^import ["']\.\/([\w.-]+\.css)["'];/gm)].map(m => m[1]);
assert.ok(styles.includes('styles.css') && styles.includes('apois-motorista-theme.css'));
const fixture = await readFile(new URL('driver-menu93.fixture.tsx', import.meta.url), 'utf8');
const evidence93 = { target: 'Real React DriverSideMenu + Radix + TanStack Router + mobile CSS',
  boundary: 'Synthetic accounts, Supabase, owner callbacks and destination placeholders; no native or server testing',
  drawerSHA256: sha(drawer), fixtureSHA256: sha(fixture), styles, checks: [], captures: [], runs: [],
  sourceSHA256: {}, harnessSHA256: sha(await readFile(new URL(import.meta.url))) };
for (const name of ['mobile.tsx', ...styles, 'routes/motorista.app.tsx', 'components/DriverSideMenu.tsx',
  'components/DriverMenu93.tsx', 'components/ui/sheet.tsx', 'lib/driver-menu93-data.ts', 'lib/driverProfile.ts',
  'lib/profilePhoto.ts', 'hooks/useDriverOnlineClock.ts']) {
  evidence93.sourceSHA256[name] = sha(await source(name));
}
await mkdir(output);
assert.equal(await realpath(output), output);
const tmp = fixtureOnly ? output : await mkdtemp(join(output, 'temp-'));
Object.assign(process.env, { TEMP: tmp, TMP: tmp, TMPDIR: tmp });
const installed = createRequire(join(root, 'package.json'));
const dependency = name => import(pathToFileURL(installed.resolve(name)));
const origin = 'http://127.0.0.1:4193';
const avatar = 'https://127.0.0.1:4193/qa-avatar.svg';
const assets = new Map();
const resource = (url, contentType, body) => assets.set(url, { contentType, body: Buffer.from(body) });

// Compile only a disposable test entry in memory. Resolve the real component,
// mobile styles in their actual order and a single simulated Supabase boundary.
async function prepare() {
  const { build, normalizePath } = await dependency('vite');
  const react = (await dependency('@vitejs/plugin-react')).default;
  const tailwind = (await dependency('@tailwindcss/vite')).default;
  const entry = normalizePath(join(root, 'src/qa-menu93.tsx'));
  const service = normalizePath(join(root, 'src/qa-menu93-service.ts'));
  const [imports, mocks, frame] = fixture.split(/\/\/ (?:BEGIN|END)_SERVICE_FIXTURE/);
  assert.ok(imports && mocks && frame);
  const home = await source('routes/motorista.app.tsx');
  const effect = home.match(/const hasRideUI = !!active \|\| !!incoming \|\| !!ratingRide;\s+useEffect\(\(\) => \{ if \(hasRideUI\) setSideMenuOpen\(false\); \}, \[hasRideUI\]\);/);
  assert.ok(effect, 'Missing production offer-close effect');
  const code = styles.map(name => `import './${name}';`).join('\n') + '\n' + imports +
    `\nimport { state, log } from 'qa-service93';\n` + frame.replace('// HOME_OFFER_EFFECT', effect[0]);
  const { output: chunks } = await build({ root, configFile: false, envDir: false, publicDir: false, logLevel: 'error',
    define: { 'import.meta.env.QA_STATIC_MENU': JSON.stringify(fixtureOnly) },
    resolve: { alias: [{ find: /^@\/integrations\/supabase\/client$/, replacement: service },
      { find: 'qa-service93', replacement: service }, { find: '@', replacement: normalizePath(join(root, 'src')) }] },
    plugins: [{ name: 'menu-qa-only', enforce: 'pre',
      resolveId(id) { if (id === entry || id === service) return id; },
      load(id) { if (id === entry) return code; if (id === service) return mocks + '\nexport { state, log };'; },
    }, react(), tailwind()],
    build: { write: false, emptyOutDir: false, cssCodeSplit: false, rolldownOptions: { input: entry } },
  });
  const js = chunks.filter(c => c.type === 'chunk' && c.isEntry);
  const css = chunks.filter(c => c.fileName.endsWith('.css'));
  assert.equal(js.length, 1); assert.equal(css.length, 1);
  const ids = chunks.flatMap(c => c.type === 'chunk' ? Object.keys(c.modules) : []);
  for (const expected of ['DriverSideMenu.tsx', 'ui/sheet.tsx', 'driverProfile.ts', 'profilePhoto.ts', 'driver-menu93-data.ts']) {
    assert.ok(ids.some(id => id.endsWith('/' + expected)), 'Missing ' + expected);
  }
  assert.ok(!ids.some(id => /\/integrations\/supabase\/client\.ts|\/src\/routes\/|\/src\/mobile\.tsx/.test(id)));
  assert.ok(String(css[0].source).includes('data-apois-driver-menu93'));
  evidence93.cssSHA256 = sha(css[0].source);
  evidence93.testEntrySHA256 = sha(js[0].code);
  for (const chunk of chunks) {
    const type = chunk.type === 'chunk' ? 'text/javascript' : chunk.fileName.endsWith('.css') ? 'text/css' : 'application/octet-stream';
    resource(origin + '/' + chunk.fileName, type, chunk.type === 'chunk' ? chunk.code : chunk.source);
  }
  const policy = fixtureOnly ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'">` : '';
  resource(origin + '/', 'text/html; charset=utf-8', `<!doctype html><html lang="pt-BR" class="dark" style="color-scheme:dark">
    <meta charset="utf-8">${policy}<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <link rel="icon" href="data:,"><link rel="stylesheet" href="./${css[0].fileName}">
    <body class="bg-background text-foreground antialiased"><div id="root"></div>
    <script type="module" src="./${js[0].fileName}"></script></body></html>`);
  if (fixtureOnly) return;
  resource(avatar, 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#461827"/><text x="32" y="40" text-anchor="middle" fill="white" font-family="sans-serif" font-size="23">QA</text></svg>');
}

const menu = '[role="dialog"][data-apois-driver-menu93]';
const scroll = '[data-apois-driver-menu-scroll-v5]';
const profile = '[data-apois-driver-sidebar-profile-v3]';
const summary = '[data-driver-today93]';
const logout = '[data-driver-logout93]';
const trigger = '[data-apois-driver-idle-menu]';
const set = (page, patch) => page.evaluate(data => window.qa93.set(data), patch);
const waitText = (page, selector, text) => page.locator(selector).filter({ hasText: text }).first().waitFor();
const log = page => page.evaluate(() => window.qa93.log);
const pass = check => { evidence93.checks.push(check); console.log('PASS', check); };

async function open(page) {
  await page.locator(trigger).tap();
  await page.locator(menu).waitFor();
  await page.locator(`${menu} ${profile}`).waitFor();
}
async function closed(page) {
  await page.locator(menu).waitFor({ state: 'detached' });
  await page.waitForFunction(() => window.qa93.listeners() === 0 && !document.body.hasAttribute('data-scroll-locked'));
}
async function capture(page, label) {
  await page.evaluate(() => document.fonts.ready.then(() => Promise.all(Array.from(document.images, img => img.decode()))));
  const viewport = page.viewportSize();
  const file = `${viewport.width}x${viewport.height}-${label}.png`;
  const data = await page.screenshot({ animations: 'disabled', type: 'png' });
  await writeFile(join(output, file), data, { flag: 'wx' });
  evidence93.captures.push({ file, viewport, sha256: sha(data) });
}

async function layout(page, run) {
  await set(page, { avatar: true });
  await open(page);
  await waitText(page, summary, '152,75');
  await waitText(page, profile, /Perfil de teste A/i);
  await page.locator(`${profile} img`).waitFor();
  assert.match(await page.locator(profile).innerText(), /37 avaliações/i);
  assert.deepEqual(await page.locator(`${summary} dd`).allTextContents().then(items => items.map(t => t.replace(/\s/g, ''))), ['8', 'R$152,75', 'Offline']);
  assert.equal(await page.locator('a.driver-menu-link').count(), 9);
  assert.equal(await page.locator('button.driver-menu-link').count(), 2);
  assert.equal(await page.locator('[data-apois-driver-menu-group-bho381]').count(), 3);
  assert.doesNotMatch(await page.locator(menu).innerText(), /Entregas?|Entregador|Trocar perfil|Selecionar perfil/i);
  assert.equal(await page.locator(`${menu} a:is([href*="entrega"],[href*="selecionar"])`).count(), 0);
  const metrics = await page.locator(scroll).evaluate(el => {
    const modal = el.closest('[role="dialog"]');
    const box = modal.getBoundingClientRect();
    const hitAreas = Array.from(modal.querySelectorAll('button, a'), node => node.getBoundingClientRect());
    return { width: box.width, height: box.height, content: el.scrollHeight, visible: el.clientHeight,
      horizontalOverflow: el.scrollWidth - el.clientWidth, minTouch: Math.min(...hitAreas.map(r => Math.min(r.height, r.width))),
      overflow: getComputedStyle(el).overflowY, top: el.scrollTop, header: el.getBoundingClientRect().top };
  });
  run.metrics = metrics;
  assert.equal(metrics.horizontalOverflow, 0); assert.ok(metrics.minTouch >= 44);
  assert.equal(metrics.width, run.width); assert.equal(metrics.height, run.height);
  assert.equal(metrics.top, 0); assert.ok(/auto|scroll/.test(metrics.overflow));
  await capture(page, 'topo');
  await page.mouse.move(run.width / 2, run.height / 2);
  await page.mouse.wheel(0, metrics.content * 2);
  await page.waitForFunction(s => { const n = document.querySelector(s); return n.scrollTop + n.clientHeight >= n.scrollHeight - 1; }, scroll);
  const button = await page.locator(logout).boundingBox();
  assert.ok(button && button.y + button.height <= run.height && button.y >= metrics.header);
  assert.equal(await page.locator(scroll).evaluate(el => el.getBoundingClientRect().top), metrics.header);
  await capture(page, 'rodape');
  // Tall browser viewport, not a stitched image or a CSS override.
  if (metrics.content > metrics.visible) {
    await page.setViewportSize({ width: run.width, height: Math.ceil(metrics.header + metrics.content) + 2 });
    await page.waitForFunction(s => document.querySelector(s).scrollTop === 0, scroll);
    await capture(page, 'inteiro');
    await page.setViewportSize({ width: run.width, height: run.height });
  }
  await page.getByRole('button', { name: 'Fechar', exact: true }).tap(); await closed(page);
  await page.waitForFunction(s => document.activeElement === document.querySelector(s), trigger);
  await open(page); await page.keyboard.press('Escape'); await closed(page);
  pass(`${run.width}x${run.height}: avatar, rating, daily KPIs, navigation, internal scroll, touch geometry, close, focus, Escape`);
}

async function navigation(page) {
  const paths = ['app', 'corridas', 'ganhos', 'perfil', 'status', 'notificacoes', 'configuracoes', 'seguranca', 'suporte'];
  for (const [index, path] of paths.entries()) {
    await open(page); await page.locator('a.driver-menu-link').nth(index).tap(); await closed(page);
    await page.locator(`[data-destination="${path}"]`).waitFor();
    assert.equal(new URL(page.url()).hash, '#/motorista/' + path);
  }
  pass('All nine navigation links close and reach the intended hash route');
  for (const [index, tool] of ['calls', 'status'].entries()) {
    await open(page); await page.locator(profile).tap(); await closed(page);
    await page.locator('[data-destination="perfil"]').waitFor();
    await open(page); await page.locator('button.driver-menu-link').nth(index).tap(); await closed(page);
    await page.locator('[data-destination="app"]').waitFor();
    assert.equal(await page.evaluate(() => sessionStorage.getItem('apois:driver:menu-tool')), tool);
    await page.evaluate(() => sessionStorage.removeItem('apois:driver:menu-tool'));
    await open(page); await page.locator('button.driver-menu-link').nth(index).tap(); await closed(page);
    assert.equal((await log(page)).filter(item => item === tool).length, 1);
  }
  pass('Profile card and both operational tools: internal route intent vs. home callbacks');
}

async function accounts(page) {
  await set(page, { failProfile: true }); await page.locator(trigger).tap();
  await page.locator(`${menu} [role="alert"]`).first().waitFor();
  await set(page, { failProfile: false, count: null, cents: null });
  await page.getByRole('button', { name: /Tentar novamente/i }).tap();
  await waitText(page, profile, /Perfil de teste A/i);
  await page.waitForFunction(() => window.qa93.log.includes('rides:head:a'));
  assert.deepEqual((await page.locator(`${summary} dd`).allTextContents()).slice(0, 2), ['Indisponível', 'Indisponível']);
  pass('Profile failure, retry and unavailable values never displayed as zero');
  await set(page, { revision: 1, count: 0, cents: 0 });
  await waitText(page, summary, '0,00');
  assert.equal(await page.locator(`${summary} dd`).first().innerText(), '0');
  await set(page, { offer: true }); await closed(page);
  await set(page, { offer: false });
  pass('Refresh with confirmed zeros; production close effect reacts to a simulated offer');
  await set(page, { count: 8, cents: 15275, holdDashboard: true, avatar: true }); await open(page);
  await page.waitForFunction(() => window.qa93.pending() > 0);
  await set(page, { owner: 'b', holdDashboard: false, avatar: false, approval: 'bloqueado', online: true });
  await waitText(page, profile, /Perfil de teste B/i); await waitText(page, summary, '26,00');
  await waitText(page, summary, 'Fora de serviço');
  await page.evaluate(() => window.qa93.release());
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.doesNotMatch(await page.locator(menu).innerText(), /Perfil de teste A|152,75|37 avaliações/i);
  assert.equal(await page.locator(`${profile} img`).count(), 0);
  await waitText(page, profile, /Sem avaliações/i); await waitText(page, profile, /Cadastro bloqueado/i);
  await set(page, { signedIn: false });
  await page.waitForFunction(() => !/Perfil de teste B|26,00/i.test(document.body.innerText));
  pass('Auth change, stale delayed dashboard, no leaked account/avatar or unrated score, sign-out');
}

async function visibility(page, run) {
  await set(page, { avatar: true, holdLogout: true }); await open(page);
  await waitText(page, summary, '152,75'); await page.locator(`${profile} img`).waitFor();
  await page.locator(logout).tap();
  await page.waitForFunction(() => window.qa93.pending() === 1);
  // Simulate the browser event, not a native Android process transition.
  const visible = value => page.evaluate(value => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value });
    Object.defineProperty(document, 'hidden', { configurable: true, value: value === 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, value);
  await visible('hidden');
  await page.locator(profile).waitFor({ state: 'detached' });
  assert.doesNotMatch(await page.locator(menu).innerText(), /Perfil de teste A|152,75|37 avaliações/i);
  assert.ok(await page.locator(logout).isDisabled());
  const offset = (await log(page)).length;
  await page.evaluate(() => { window.qa93.changeWhileHidden(); window.qa93.release(); });
  await visible('visible'); await waitText(page, profile, /Perfil de teste B/i);
  await waitText(page, summary, '26,00');
  const calls = (await log(page)).slice(offset);
  assert.ok(['driver_get_profile:driver-b', 'rides:head:b', 'get_driver_financial_dashboard:driver-b'].every(s => calls.includes(s)));
  assert.ok(!calls.includes('logout') && !calls.some(s => /:driver-a$|:a$/.test(s)));
  assert.doesNotMatch(await page.locator(menu).innerText(), /Perfil de teste A|152,75|37 avaliações/i);
  assert.equal(await page.locator(`${profile} img`).count(), 0);
  assert.equal(await page.locator(`${summary} dd`).first().innerText(), '2');
  pass('Simulated visibilitychange: hidden profile cleared; stale logout dropped; fresh session, rides and earnings on resume');

  await page.keyboard.press('Escape'); await closed(page);
  await set(page, { owner: 'a', count: null, cents: null }); await open(page);
  await page.locator(summary).scrollIntoViewIfNeeded();
  const unavailable = page.locator(`${summary} dd`).filter({ hasText: 'Indisponível' });
  assert.equal(await unavailable.count(), 2);
  run.unavailable = await unavailable.evaluateAll(nodes => nodes.map(el => {
    const range = document.createRange(); range.selectNodeContents(el);
    const area = el.parentElement.getBoundingClientRect();
    const lines = [...range.getClientRects()];
    return { lines: lines.length, clipped: el.clientWidth + 1 < el.scrollWidth || el.clientHeight + 1 < el.scrollHeight ||
      lines.some(r => r.left < area.left - 1 || r.right > area.right + 1 || r.bottom > area.bottom + 1) };
  }));
  await capture(page, 'indisponivel');
  assert.ok(run.unavailable.every(row => !row.clipped && row.lines > 0));
  pass('360px, unavailable rides and earnings remain inside their own columns, no clipping');
}

async function logoutChecks(page) {
  await set(page, { online: true }); await open(page);
  await waitText(page, summary, 'Em serviço'); assert.ok(await page.locator(logout).isDisabled());
  await set(page, { online: false, busy: true }); await waitText(page, summary, 'Fora de serviço');
  assert.ok(await page.locator(logout).isDisabled());
  await set(page, { busy: false });
  await page.evaluate(() => localStorage.setItem('apois:driver:online', '1'));
  await page.locator(logout).tap(); await waitText(page, menu, /Fique offline antes de sair/i);
  await page.evaluate(() => localStorage.removeItem('apois:driver:online'));
  await set(page, { active: true }); await page.locator(logout).tap();
  await waitText(page, menu, /Conclua a corrida ativa/i);
  await set(page, { active: false, serverOnline: true }); await page.locator(logout).tap();
  await waitText(page, menu, /Fique offline antes de sair/i);
  await set(page, { serverOnline: false, failRides: true }); await page.locator(logout).tap();
  await waitText(page, menu, /Não foi possível confirmar/i);
  assert.ok(!(await log(page)).includes('logout'));
  pass('Logout blocked for online, busy, local presence, active ride, server presence and query error');
  await set(page, { failRides: false, holdLogout: true }); await page.locator(logout).tap();
  await page.waitForFunction(() => window.qa93.pending() === 1);
  await page.keyboard.press('Escape'); await closed(page);
  await page.evaluate(() => window.qa93.release());
  await set(page, { holdLogout: false }); await open(page);
  assert.ok(!(await log(page)).includes('logout'));
  await page.locator(logout).tap(); await closed(page);
  assert.equal((await log(page)).filter(s => s === 'logout').length, 1);
  pass('Cancelled in-flight logout cannot fire after closure; confirmed offline logout invoked once');
}

async function accessible(page) {
  await set(page, { longName: true });
  await page.evaluate(() => { document.documentElement.style.fontSize = '24px'; });
  await open(page); await waitText(page, profile, 'SobrenomeSobrenome');
  const metrics = await page.locator(scroll).evaluate(el => {
    const name = el.querySelector('.dm93-name'); const link = el.querySelector('[data-apois-driver-sidebar-profile-v3]');
    return [el.scrollWidth - el.clientWidth, name.scrollWidth - name.clientWidth,
      name.getBoundingClientRect().height, link.getBoundingClientRect().height];
  });
  assert.ok(metrics[0] <= 1 && metrics[1] <= 1 && metrics[3] > metrics[2] && metrics[2] > 30);
  await page.locator(logout).scrollIntoViewIfNeeded();
  const last = await page.locator(logout).boundingBox();
  assert.ok(last && last.height >= 44 && last.y >= 0 && last.y + last.height <= page.viewportSize().height);
  await page.keyboard.press('Escape'); await closed(page);
  pass('360px, root text size 150%, long unbroken synthetic name wraps and logout remains reachable');
}

async function run(browser, scenario, width, height) {
  const result = { scenario: scenario.name, width, height, blocked: 0, exceptions: 0 };
  evidence93.runs.push(result);
  const context = await browser.newContext({ locale: 'pt-BR', timezoneId: 'America/Recife',
    viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    permissions: [], serviceWorkers: 'block', acceptDownloads: false });
  // Fulfil every allowed URL from memory; never continue a network request.
  await context.route('**/*', route => {
    const item = assets.get(route.request().url());
    if (item && route.request().method() === 'GET') return route.fulfill(item);
    result.blocked++; return route.abort();
  });
  await context.routeWebSocket('**/*', socket => { result.blocked++; return socket.close(); });
  const page = await context.newPage();
  page.on('pageerror', error => { result.exceptions++; console.error(error.name); });
  page.setDefaultTimeout(7500);
  try {
    await page.goto(origin + '/#/motorista/app');
    await page.locator('[data-destination="app"]').waitFor();
    await scenario(page, result);
    result.calls = await log(page);
    assert.ok(!result.calls.some(s => s.startsWith('unexpected:')));
    assert.equal(result.exceptions, 0); assert.equal(result.blocked, 0);
  } finally { await context.close(); }
}

async function unchanged() {
  for (const [name, expected] of Object.entries(evidence93.sourceSHA256)) {
    assert.equal(sha(await source(name)), expected, 'Source changed during QA: ' + name);
  }
}

if (fixtureOnly) {
  await prepare();
  await unchanged();
  assert.equal(assets.size, 3, 'Only the isolated entry, CSS and HTML are accepted');
  assert.deepEqual(await readdir(output), []);
  const preview = [];
  for (const [url, { body }] of assets) {
    const file = url === origin + '/' ? 'index.html' : new URL(url).pathname.slice(1);
    assert.match(file, /^(?:index\.html|assets\/[\w-]+\.(?:css|js))$/);
    assert.ok(!body.includes('https://127.0.0.1:4193/qa-avatar.svg') && !body.includes('.supabase.co'));
    preview.push({ file, sha256: sha(body), body });
  }
  await mkdir(join(output, 'assets'));
  for (const { file, sha256, body } of preview) {
    const target = join(output, file);
    await writeFile(target, body, { flag: 'wx' });
    assert.equal(sha(await readFile(target)), sha256);
    console.log('BHO1193_FIXTURE_SHA256', sha256, file);
  }
  console.log('BHO1193_FIXTURE_STATIC_ONLY_NO_SERVER', output, 'index.html#/motorista/app');
} else {
  const { chromium } = createRequire(resolve(tools, 'package.json'))('playwright-core');
  let browser;
  try {
    await prepare();
    browser = await chromium.launch({ executablePath: await realpath(chrome), headless: true,
      args: ['--disable-background-networking', '--disable-component-update', '--disable-sync',
        '--no-first-run', '--host-resolver-rules=MAP * ~NOTFOUND'] });
    evidence93.browser = browser.version();
    for (const [w, h] of [[360, 640], [390, 844], [430, 932]]) await run(browser, layout, w, h);
    for (const test of [navigation, accounts, logoutChecks]) await run(browser, test, 390, 844);
    await run(browser, visibility, 360, 640);
    await run(browser, accessible, 360, 640);
    await unchanged();
    evidence93.passed = true;
  } finally {
    await browser?.close();
    evidence93.passed ??= false;
    await writeFile(join(output, 'qa.json'), JSON.stringify(evidence93, null, 2) + '\n', { flag: 'wx' });
  }
}
