// Browser-only verification of the composed Passenger dist. No native build,
// real login, external traffic, customer records, or modifications to the UI.
// node passenger-profile89.browser.mjs <dist> <new-output-directory> [tools-with-playwright-core]
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, readFile, realpath, writeFile } from 'node:fs/promises';
import { join, resolve, relative, extname, isAbsolute } from 'node:path';
import { offline89 } from './passenger-profile89.offline.mjs';

const [input, evidence, tools] = process.argv.slice(2);
assert.ok(input && evidence, 'node passenger-profile89.browser.mjs <dist> <evidence> [tools]');
const dist = await realpath(input), output = resolve(evidence);
const inside = (parent, file) => !isAbsolute(relative(parent, file)) && !relative(parent, file).startsWith('..');
assert.match(output, /^D:\\.+/i, 'Save captures and temporary browser files on D:');
assert.ok(!inside(dist, output), 'The evidence must not be part of the app');
await mkdir(output, { recursive: true });
assert.equal(await realpath(output), output, 'Use a dedicated directory, not a junction');
const temp = await mkdtemp(join(output, 'tmp-'));
Object.assign(process.env, { TMP: temp, TEMP: temp, TMPDIR: temp });
const require = createRequire(tools ? resolve(tools, 'package.json') : import.meta.url);
const { chromium } = require('playwright-core');
const report = { browser: null, playwright: require('playwright-core/package.json').version,
  environment: 'Composed Passenger web, synthetic HTTP fixtures on loopback, no live Supabase/Realtime/GPS',
  captures: [], checks: [], contexts: [] };
const pass = message => { report.checks.push(message); console.log('PASS', message); };

// Only the built, static allowlist is visible to the temporary loopback server.
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://127.0.0.1').pathname;
    const type = types[extname(path)];
    if (req.method !== 'GET' || !type || !/^\/(?:index\.html|favicon\.png|assets\/[\w.-]+)$/.test(path)) {
      res.writeHead(404).end();
      return;
    }
    const file = await realpath(join(dist, path.slice(1)));
    assert.ok(inside(dist, file));
    const bytes = await readFile(file);
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(bytes);
  } catch { res.writeHead(404).end(); }
});

const tabs = { 'Início': 'inicio', Corridas: 'corridas', Pagamentos: 'pagamentos', Avisos: 'notificacoes', Perfil: 'perfil' };
const nav = '[data-apois-tabs89]';
const historyRows = 'button.p89-payment-row';
const verifyText = async page => {
  assert.doesNotMatch(await page.locator('body').innerText(), /\b(?:carteira|wallet|recarga|saldo virtual)\b/iu);
};

async function openTab(page, label) {
  const navigation = page.locator(nav);
  await navigation.getByRole('link', { name: label, exact: true }).click();
  await page.waitForURL(`**#/${tabs[label]}`);
  await navigation.locator('a[aria-current="page"]').filter({ hasText: label }).waitFor();
  const items = await navigation.locator('a').evaluateAll(links => links.map(link => ({
    name: link.innerText.trim(), active: link.getAttribute('aria-current') === 'page',
    color: getComputedStyle(link.lastElementChild).color.match(/\d+/g).map(Number),
  })));
  assert.deepEqual(items.map(item => item.name), Object.keys(tabs));
  assert.deepEqual(items.filter(item => item.active).map(item => item.name), [label]);
  const [red, green, blue] = items.find(item => item.active).color;
  assert.ok(red > 170 && green < 95 && blue < 95, `${label} should be red when active`);
}

async function checkLayout(page, label) {
  await verifyText(page);
  const overflow = await page.evaluate(() => {
    const selectors = 'html, body, .p89-page, .p89-content, .p89-card, .p89-nav, .p89-nav a, .p89-nav a > span:last-child, .p89-sheet, .p89-payment-row';
    return [...document.querySelectorAll(selectors)]
      .filter(el => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)
      .map(el => [el.tagName, el.classList[0], el.scrollWidth - el.clientWidth]);
  });
  assert.deepEqual(overflow, [], `${label}: horizontal overflow ${JSON.stringify(overflow)}`);
  const bar = await page.locator(nav).boundingBox();
  assert.ok(bar && bar.y > 0 && bar.y + bar.height <= page.viewportSize().height + 1);
}

async function capture(page, label) {
  const { width, height } = page.viewportSize();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('.p89-brand img')].map(image => image.decode()));
  });
  await checkLayout(page, label);
  const folder = width === 390 ? '' : `${width}x${height}/`;
  const filename = folder + (label === 'Avisos' ? 'avisos' : tabs[label]) + '.png';
  const png = await page.screenshot({ type: 'png', fullPage: false, scale: 'device' });
  await writeFile(join(output, filename), png, { flag: 'wx' });
  report.captures.push({ filename, viewport: page.viewportSize(), pixelWidth: png.readUInt32BE(16), pixelHeight: png.readUInt32BE(20) });
  pass(`${label} ${width}x${height}: menu order, active red, no legacy label or overflow`);
}

function button(root, name) { return root.getByRole('button', { name, exact: true }); }

async function checkProfile(page, qa) {
  const identity = page.locator('.p89-identity');
  for (const value of [qa.name, qa.email, '4,8']) await identity.getByText(value, { exact: true }).waitFor();
  await identity.getByText(/^23(?: corridas)?$/i).waitFor();
  await capture(page, 'Perfil');
  await page.reload();
  await identity.getByText(qa.name).waitFor();
  pass('Session restored by the SDK after a full reload');
  const dialog = page.getByRole('dialog');
  const open = async title => {
    await page.locator('.p89-row').filter({ hasText: title }).click();
    await dialog.waitFor();
    await verifyText(page);
  };
  const close = async () => {
    await button(dialog, 'Fechar').click();
    await dialog.waitFor({ state: 'hidden' });
  };
  await open('Dados pessoais');
  await button(dialog, 'Fechar edição').click();
  await open('Endereços favoritos');
  await dialog.getByText('Você ainda não tem endereços favoritos.').waitFor();
  const search = dialog.getByRole('link', { name: 'Abrir busca de endereços' });
  await search.click();
  await page.waitForURL('**#/buscar-destino*');
  await button(page, 'Salvar outro endereço').waitFor();
  await page.goBack();
  await page.waitForURL('**#/perfil');
  await open('Preferências da corrida');
  for (const [label, value] of [['Conversa', 'quiet'], ['Música', 'no'], ['Ar-condicionado', 'yes']]) {
    await dialog.getByLabel(label, { exact: true }).selectOption(value);
  }
  await button(dialog, 'Salvar preferências').click();
  await dialog.getByText('Preferências salvas neste aparelho.').waitFor();
  await close();
  await open('Preferências da corrida');
  assert.deepEqual(await dialog.locator('select').evaluateAll(items => items.map(item => item.value)), ['quiet', 'no', 'yes']);
  await close();
  await open('Segurança da conta');
  await button(dialog, 'Enviar código').waitFor();
  await button(dialog, 'Já tenho um código').waitFor();
  await close();
  await open('Termos de uso');
  await button(dialog, 'Política de privacidade').click();
  await dialog.getByRole('heading', { name: 'Política de privacidade', exact: true }).waitFor();
  await verifyText(page);
  await close();
  await open('Sobre o aplicativo');
  await dialog.getByText('Versão web').waitFor();
  assert.match(await dialog.getByRole('link', { name: 'Suporte e protocolos' }).getAttribute('href'), /#\/ocorrencias$/);
  await close();
  await page.locator('.p89-profile-extra summary').click();
  await button(page, 'Excluir minha conta').waitFor(); // Do not initiate a deletion.
  pass('Account editor, favorites/search, saved comfort choices, security, terms, privacy, about, support & deletion access');
  await page.locator('input[type=file]').setInputFiles({
    name: 'offline.png', mimeType: 'image/png', buffer: await readFile(join(dist, 'favicon.png')),
  });
  const avatar = page.locator('img[alt="Sua foto de perfil"]');
  await avatar.waitFor();
  await avatar.evaluate(image => image.decode());
  assert.ok(qa.calls.includes('PATCH /rest/v1/users'));
  assert.ok(qa.calls.some(entry => entry.startsWith('GET /storage/v1/object/sign/profile-photos/')));
  pass('File picker, simulated upload, own profile update, private image readback');
}

async function checkPayments(page) {
  await page.getByRole('heading', { name: 'Meus Pagamentos' }).waitFor();
  const methods = page.locator('[aria-labelledby="p89-methods"]');
  await methods.getByText('Dinheiro', { exact: true }).waitFor();
  await methods.getByText('Pix direto ao motorista', { exact: true }).waitFor();
  assert.equal(await methods.locator('.p89-row').count(), 2);
  const payments = page.locator('[aria-labelledby="p89-history"]');
  const fees = page.locator('[aria-labelledby="p89-fees"]');
  const rows = payments.locator(historyRows);
  await fees.getByText('Pendente', { exact: true }).waitFor();
  assert.match(await fees.innerText(), /4,50/);
  await button(payments, 'Ver mais corridas').waitFor();
  assert.equal(await rows.count(), 2);
  assert.match(await rows.first().innerText(), /18,50/);
  await capture(page, 'Pagamentos');
  for (const [index, status] of ['Recebimento informado pelo motorista', 'Recebimento em dinheiro registrado'].entries()) {
    await rows.nth(index).click();
    await payments.getByText(status, { exact: true }).waitFor();
    assert.equal(await payments.getByText('Abrir comprovante').count(), 0);
    await rows.nth(index).click();
  }
  await button(payments, 'Ver mais corridas').click();
  assert.equal(await rows.count(), 10);
  await rows.nth(2).click();
  assert.doesNotMatch(await payments.locator('.p89-details').innerText(), /Recebimento|Pagamento confirmado/iu);
  await rows.nth(2).click();
  for (const total of [20, 23]) {
    await button(payments, 'Carregar mais corridas').click();
    await rows.nth(total - 1).waitFor();
    assert.equal(await rows.count(), total);
  }
  await payments.getByText('Pagamento legado', { exact: true }).waitFor();
  assert.equal(await button(payments, 'Carregar mais corridas').count(), 0);
  await checkLayout(page, 'Pagamentos (histórico completo)');
  pass('Real rendering of synthetic Pix, cash, no evidence, fee and legacy rows; history 2/10/20/23');
}

async function checkHistory(page) {
  const entries = page.locator('[aria-label="Lista de corridas"] article');
  await entries.nth(19).waitFor();
  await capture(page, 'Corridas');
  await button(page, 'Ver detalhes da corrida').first().click();
  await page.getByText('Registro financeiro:', { exact: true }).waitFor();
  await button(page, 'Ocultar detalhes da corrida').click();
  await button(page, 'Carregar mais corridas').click();
  await entries.nth(23).waitFor();
  assert.equal(await entries.count(), 24);
  await button(page, 'Canceladas').click();
  await entries.nth(1).waitFor({ state: 'detached' });
  await page.getByText('Cancelada pelo passageiro').first().waitFor();
  await button(page, 'Ver detalhes da corrida').click();
  await page.getByText('Taxa de cancelamento:', { exact: true }).waitFor();
  await button(page, 'Concluídas').click();
  await entries.nth(19).waitFor();
  assert.equal(await page.getByText('Cancelada pelo passageiro').count(), 0);
  pass('History details, 20/24 pagination, cancellation and completed filters');
}

async function fullScenario(page, qa) {
  await qa.login(page);
  await openTab(page, 'Perfil');
  await checkProfile(page, qa);
  await openTab(page, 'Pagamentos');
  await checkPayments(page);
  await openTab(page, 'Corridas');
  await checkHistory(page);
  await openTab(page, 'Avisos');
  await page.getByText('Viagem concluída', { exact: true }).waitFor();
  await capture(page, 'Avisos');
  await Promise.all([
    page.waitForResponse(response => response.request().method() === 'PATCH' && new URL(response.url()).pathname === '/rest/v1/notifications'),
    button(page, 'Marcar todos como lidos').click(),
  ]);
  await page.locator('button:disabled').filter({ hasText: 'Viagem concluída' }).waitFor();
  await openTab(page, 'Início');
  await capture(page, 'Início');
  await openTab(page, 'Perfil');
  await page.locator('.p89-badge').waitFor({ state: 'detached' });
  assert.ok(qa.calls.includes('PATCH /rest/v1/notifications'));
  await page.goto(new URL('#/carteira', page.url()).href);
  await page.waitForURL('**#/pagamentos');
  await page.getByText('Meus Pagamentos', { exact: true }).waitFor();
  await verifyText(page);
  await openTab(page, 'Perfil');
  await button(page, 'Sair do aplicativo').click();
  await page.waitForURL('**#/login');
  assert.ok(qa.calls.includes('POST /auth/v1/logout'));
  await page.goto(new URL('#/pagamentos', page.url()).href);
  await page.waitForURL('**#/login');
  pass('Read notice, old deep link, logout, post-logout payment guard');
}

async function emptyScenario(page, qa) {
  await qa.login(page);
  await openTab(page, 'Pagamentos');
  const methods = page.locator('[aria-labelledby="p89-methods"]');
  await methods.getByText('Dinheiro', { exact: true }).waitFor();
  await page.getByText('Nenhuma corrida concluída encontrada.').waitFor();
  await page.getByText('Nenhuma taxa de cancelamento registrada.').waitFor();
  assert.equal(await methods.locator('.p89-row').count(), 1);
  assert.doesNotMatch(await methods.innerText(), /pix/iu);
  assert.doesNotMatch(await page.locator('body').innerText(), /R\$/u);
  await checkLayout(page, 'Pagamentos (vazio)');
  await openTab(page, 'Corridas');
  await page.getByText('Nenhuma corrida encontrada').waitFor();
  await openTab(page, 'Avisos');
  await page.getByText('Nenhum aviso', { exact: true }).waitFor();
  await openTab(page, 'Perfil');
  await page.getByText('Sem avaliação', { exact: true }).waitFor();
  await page.locator('.p89-stats').getByText(/^0(?: corridas)?$/i).waitFor();
  pass('Pix disabled, cash only, no invented amounts, empty fees/history/alerts, no rating');
}

async function signedOutScenario(page, qa) {
  await qa.login(page);
  await page.goto(new URL('#/perfil', page.url()).href);
  await page.waitForURL('**#/login');
  assert.equal(await page.locator(nav).count(), 0);
  assert.ok(!qa.calls.some(entry => entry.includes('/rest/v1/')));
  pass('Rejected synthetic sign-in, profile blocked without requesting private data');
}

async function compactScenario(page, qa) {
  await qa.login(page);
  await openTab(page, 'Perfil');
  await page.locator('.p89-stats').getByText('23', { exact: true }).waitFor();
  await capture(page, 'Perfil');
  const bar = await page.locator(nav).boundingBox();
  const shortcuts = await page.locator('.p89-options > button').evaluateAll(items =>
    items.map(item => { const { height, bottom } = item.getBoundingClientRect(); return { height, bottom }; }));
  assert.equal(shortcuts.length, 6);
  for (const item of shortcuts) {
    assert.ok(item.height >= 44, 'Small target');
    assert.ok(item.bottom <= bar.y, `Profile shortcut behind the nav: ${item.bottom} > ${bar.y}`);
  }
  pass('Six accessible Profile shortcuts above the navigation at 360x640');
  const payments = page.locator('[aria-labelledby="p89-history"]');
  const methods = page.locator('[aria-labelledby="p89-methods"]');
  const fees = page.locator('[aria-labelledby="p89-fees"]');
  qa.setPix(false);
  qa.faults.add('cancellation_fees');
  await openTab(page, 'Pagamentos');
  await fees.getByRole('alert').waitFor();
  await methods.getByText('Dinheiro', { exact: true }).waitFor();
  assert.doesNotMatch(await methods.innerText(), /pix/iu);
  assert.doesNotMatch(await fees.innerText(), /nenhuma taxa/iu);
  await payments.locator(historyRows).first().getByText('Pix direto ao motorista').waitFor();
  qa.faults.clear();
  qa.setPix(true);
  await button(fees, 'Tentar novamente').click();
  await fees.getByText('Pendente', { exact: true }).waitFor();
  await button(page, 'Atualizar pagamentos').click();
  await methods.getByText('Pix direto ao motorista', { exact: true }).waitFor();
  await fees.getByText('Pendente', { exact: true }).waitFor();
  await payments.locator(historyRows).first().waitFor();
  await capture(page, 'Pagamentos');
  const support = page.getByRole('link', { name: 'Ajuda com pagamentos' });
  await support.click();
  await page.waitForURL('**#/ocorrencias');
  pass('Changed Pix availability with historical Pix intact, fees failure/recovery, payment support');
}

async function run(browser, origin, width, test, options, height = width === 390 ? 844 : 740) {
  const context = await browser.newContext({ serviceWorkers: 'block', locale: 'pt-BR', timezoneId: 'America/Recife',
    viewport: { width, height }, deviceScaleFactor: 2,
    isMobile: true, hasTouch: true, permissions: [], acceptDownloads: false });
  const qa = await offline89(context, origin, options);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.name));
  try {
    await test(page, qa);
    assert.deepEqual(errors, [], 'Browser runtime exception');
    assert.deepEqual(qa.blocked, [], 'Unexpected requests intercepted in offline QA');
  } finally {
    report.contexts.push({ scenario: test.name, width, height, calls: qa.calls.length,
      unexpectedBlocked: qa.blocked.length, scriptExceptions: errors.length });
    await context.close();
  }
}

await mkdir(join(output, '360x740'), { recursive: true });
await mkdir(join(output, '360x640'), { recursive: true });
let browser;
try {
  await new Promise((ready, reject) => server.once('error', reject).listen(0, '127.0.0.1', ready));
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true, args: ['--disable-background-networking', '--disable-component-update', '--disable-sync',
      '--no-first-run', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'] });
  report.browser = browser.version();
  await run(browser, origin, 360, compactScenario, { rideCount: 23 }, 640);
  for (const width of [390, 360]) await run(browser, origin, width, fullScenario, { rideCount: 23 });
  await run(browser, origin, 360, emptyScenario, { pix: false, empty: true });
  await run(browser, origin, 390, signedOutScenario, { signedIn: false });
  report.passed = true;
} finally {
  await browser?.close();
  server.close();
  report.passed ??= false;
  await writeFile(join(output, 'qa.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
}
