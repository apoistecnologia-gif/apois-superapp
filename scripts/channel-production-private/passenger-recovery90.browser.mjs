// Local QA: real Passenger dist and SDK, disposable browser, entirely synthetic
// HTTP. No dev server, native build, mailbox, service credentials or live OTP.
// node passenger-recovery90.browser.mjs <dist> <new-output-directory> [tools]
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, realpath, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';
import { offline89 } from './passenger-profile89.offline.mjs';

const [input, evidence, tools] = process.argv.slice(2);
assert.ok(input && evidence, 'node passenger-recovery90.browser.mjs <dist> <evidence> [tools]');
const dist = await realpath(input), output = resolve(evidence);
for (const dir of [dist, output]) assert.match(dir, /^D:\\.+/i, 'Use D: only');
assert.ok(!output.toLowerCase().startsWith(dist.toLowerCase()), 'Keep evidence out of dist');
await mkdir(output, { recursive: true });
assert.equal(await realpath(output), output, 'No output aliases');
const temp = await mkdtemp(join(output, 'tmp-'));
Object.assign(process.env, { TEMP: temp, TMP: temp, TMPDIR: temp });
const require = createRequire(tools ? resolve(tools, 'package.json') : import.meta.url);
const { chromium } = require('playwright-core');
const origin = 'https://passenger.test';
const loginUrl = origin + '/index.html#/login';
const report = { environment: 'Synthetic offline HTTPS fixture; real web UI and SDK; no email delivery',
  browser: null, playwright: require('playwright-core/package.json').version, checks: [], contexts: [], captures: [] };
const pass = message => { report.checks.push(message); console.log('PASS', message); };
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const headers = { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, *',
  'access-control-allow-methods': 'GET,HEAD,OPTIONS,POST,PUT,PATCH',
  'access-control-expose-headers': 'Content-Range', 'cache-control': 'no-store' };

// Match a separate, inert recovery response. No valid signature, real project
// authority, or login credentials. All fixtures die with their context.
const codes = { invalid: '00000000', expired: '00000001', valid: '01234567', short: '012345' };
const password = 'Synthetic!Test90-Only';
function sessionFixture(api, user) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { sub: user.id, iss: api + '/auth/v1', aud: 'authenticated', role: 'authenticated',
    session_id: '00000090-0000-4000-8000-000000000090', iat: now, exp: now + 3600, is_anonymous: false };
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return { user, token_type: 'bearer', expires_in: 3600, expires_at: claims.exp,
    access_token: `fixture.${payload}.offline-only`, refresh_token: 'no-authority-recovery-fixture' };
}

async function intercept(context, rejectRefresh) {
  // Adapt the BHO1189 in-memory login, REST and WS responders. Never hand
  // them a network-capable Route; all static assets are served from disk.
  let respond89;
  const qa = await offline89({
    pages: () => context.pages(),
    routeWebSocket: (...args) => context.routeWebSocket(...args),
    route: (_pattern, handler) => { respond89 = handler; },
  }, 'http://localhost');
  assert.ok(qa.accountId && qa.email?.endsWith('@example.test') && qa.name, 'Expected synthetic BHO1189 identity');
  const user = { id: qa.accountId, email: qa.email, email_confirmed_at: '2026-01-01T00:00:00Z',
    app_metadata: { provider: 'email', providers: ['email'] }, identities: [{ provider: 'email' }],
    user_metadata: {}, aud: 'authenticated', role: 'authenticated' };
  const counts = { sent: 0, verified: 0, updated: 0, closed: 0, accountReads: 0, invalid: 0, expired: 0, rejected: 0,
    refreshed: 0, operationalClosed: 0 };
  let recoveryFixture = null, operationalFixture = null;
  let releaseRefresh, releaseWrite;
  const refreshGate = new Promise(resolve => { releaseRefresh = resolve; });
  const writeGate = new Promise(resolve => { releaseWrite = resolve; });
  await context.route('**/*', async route => {
    const request = route.request(), method = request.method();
    const { origin: target, pathname, searchParams } = new URL(request.url());
    const json = (value, status = 200) => route.fulfill({ status, headers, json: value });
    const reject = () => { counts.rejected++; return route.abort('blockedbyclient'); };
    if (target === origin) {
      const type = types[extname(pathname)];
      if (method !== 'GET' || !type || !/^\/(?:index\.html|favicon\.png|assets\/[\w.-]+)$/.test(pathname)) return reject();
      const file = join(dist, pathname.slice(1));
      if (await realpath(file) !== file) return reject();
      return route.fulfill({ contentType: type, body: await readFile(file), headers });
    }
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const endpoint = method + ' ' + pathname;
    if (endpoint === 'GET /auth/v1/user') {
      counts.accountReads++;
      return json(user);
    }
    if (endpoint === 'POST /auth/v1/recover') {
      const body = request.postDataJSON();
      if (searchParams.get('redirect_to') !== origin + '/#/redefinir-senha' ||
          body.email !== qa.email || body.code_challenge_method !== 's256' ||
          !/^[a-zA-Z0-9_-]{43}$/.test(body.code_challenge)) return reject();
      counts.sent++;
      return json({});
    }
    if (endpoint === 'POST /auth/v1/verify') {
      const body = request.postDataJSON();
      if (body.email !== qa.email || body.type !== 'recovery') return reject();
      if (body.token === codes.invalid || body.token === codes.expired) {
        const expired = body.token === codes.expired;
        counts[expired ? 'expired' : 'invalid']++;
        return json({ error_code: expired ? 'otp_expired' : 'invalid_credentials',
          message: 'Token has expired or is invalid' }, 403);
      }
      if (body.token !== codes.valid && body.token !== codes.short) return reject();
      counts.verified++;
      recoveryFixture = sessionFixture(target, user);
      return json(recoveryFixture);
    }
    // Only the synthetic key issued by this responder in this clean, offline
    // context may authorize updates or logout. Never log headers or values.
    const fromRecovery = () => recoveryFixture &&
      request.headers().authorization === `Bearer ${recoveryFixture.access_token}`;
    if (endpoint === 'PUT /auth/v1/user') {
      const body = request.postDataJSON();
      if (!fromRecovery() || body.password !== password || body.email) return reject();
      if (operationalFixture) await writeGate;
      counts.updated++;
      return json(user);
    }
    if (endpoint === 'POST /auth/v1/logout') {
      if (searchParams.get('scope') !== 'local') return reject();
      if (fromRecovery()) {
        recoveryFixture = null;
        counts.closed++;
      } else if (rejectRefresh && counts.refreshed === 1 && operationalFixture &&
          request.headers().authorization === `Bearer ${operationalFixture.access_token}`) {
        operationalFixture = null;
        counts.operationalClosed++;
      } else return reject();
      return route.fulfill({ status: 204, headers });
    }
    if (endpoint === 'POST /auth/v1/token' && searchParams.get('grant_type') === 'refresh_token') {
      const body = request.postDataJSON();
      if (!operationalFixture || counts.updated !== 1 || counts.refreshed !== 0 ||
          Object.keys(body).length !== 1 || body.refresh_token !== 'offline-only') return reject();
      counts.refreshed++;
      await refreshGate;
      if (rejectRefresh) return json({ error_code: 'refresh_token_not_found', message: 'Invalid refresh token' }, 400);
      // Retain the login account and session_id, without sharing the OTP session.
      return json({ ...operationalFixture, user, refresh_token: 'offline-only-rotated' });
    }
    const normalLogin = endpoint === 'POST /auth/v1/token' && searchParams.get('grant_type') === 'password';
    if (normalLogin && (operationalFixture || counts.verified || counts.updated)) return reject();
    if (!normalLogin && !pathname.startsWith('/rest/v1/') && pathname !== '/maps/v1/nordeste.pmtiles') return reject();
    return respond89({ request: () => request, continue: reject, abort: reject,
      fulfill: response => {
        if (normalLogin) operationalFixture = response.json; // Synthetic response made by offline89.
        return route.fulfill({ ...response, headers: { ...response.headers, ...headers } });
      } });
  });
  return { ...qa, counts, releaseRefresh, releaseWrite };
}

// Count changes to session keys without reading storage values. The SDK's
// legitimate PKCE callback slots, index and legacy verifier are separate.
function storageProbe() {
  const key = 'apois-superapp-corridas-auth-v1';
  const verifierKey = new RegExp(`^${key}(?:-flow-[a-f0-9]{32}|-flows)?-code-verifier$`);
  let writes = 0;
  for (const method of ['setItem', 'removeItem', 'clear']) {
    const original = Storage.prototype[method];
    Storage.prototype[method] = function (...args) {
      const pkce = this === localStorage && verifierKey.test(args[0]);
      if (method === 'clear' || (!pkce && /auth|recovery|code-verifier/i.test(args[0]))) writes++;
      return original.apply(this, args);
    };
  }
  window.qaStorage90 = () => ({ writes, operational: Object.hasOwn(localStorage, key) });
}
const storage = page => page.evaluate(() => window.qaStorage90());
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const emailInput = '#apois-recover-email', codeInput = '#apois-recovery-code';
const firstPassword = '#apois-new-password', repeatPassword = '#apois-confirm-password';
const alert = (page, text) => page.getByRole('alert').filter({ hasText: text }).first().waitFor();

async function doubleClick(locator) {
  await locator.waitFor();
  assert.ok(await locator.isEnabled());
  await locator.evaluate(node => { node.click(); node.click(); });
}

async function capture(page, filename, inputs) {
  await page.evaluate(() => document.fonts.ready);
  for (const selector of inputs) {
    const field = page.locator(selector);
    await field.waitFor();
    assert.ok(await field.evaluate(node => node.value === ''), 'Never capture filled credentials');
  }
  const bytes = await page.screenshot({ type: 'png', scale: 'device', fullPage: false });
  await writeFile(join(output, filename), bytes, { flag: 'wx' });
  report.captures.push({ filename, viewport: page.viewportSize(), width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) });
}

async function openPublic(page, qa) {
  await page.goto(loginUrl);
  await page.getByRole('link', { name: 'Esqueci minha senha' }).click();
  await page.locator(emailInput).fill(qa.email);
  const before = await storage(page);
  assert.equal(before.operational, false);
  return before;
}

async function openProfile(page, qa) {
  await page.goto(loginUrl);
  await page.locator('#login-email').fill(qa.email);
  await page.locator('#login-password').fill('offline-test-only');
  await page.locator('form button[type=submit]').click();
  await page.waitForURL('**#/inicio');
  await page.locator('[data-apois-tabs89]').getByRole('link', { name: 'Perfil' }).click();
  await page.locator('.p89-row').filter({ hasText: 'Segurança da conta' }).click();
  await button(page, 'Enviar código').waitFor();
  const before = await storage(page);
  assert.equal(before.operational, true);
  return before;
}

async function assertCode(page) {
  const field = page.locator(codeInput);
  await field.waitFor();
  assert.equal(await field.getAttribute('autocomplete'), 'one-time-code');
  assert.equal(await field.getAttribute('inputmode'), 'numeric');
  assert.equal(await page.locator(firstPassword).count(), 0);
}

async function verify(page, code) {
  await page.locator(codeInput).fill(code);
  assert.ok(await page.locator(codeInput).evaluate((input, size) => input.value.length === size, code.length));
  await doubleClick(button(page, 'Confirmar código'));
}

async function save(page, match) {
  await page.locator(firstPassword).fill(password);
  await page.locator(repeatPassword).fill(match ? password : password + '-different');
  await doubleClick(button(page, 'Salvar nova senha'));
}

function localLogout(page) {
  return page.waitForResponse(response => {
    const url = new URL(response.url());
    return response.status() === 204 && response.request().method() === 'POST' &&
      url.pathname === '/auth/v1/logout' && url.searchParams.get('scope') === 'local';
  });
}

async function success(page, qa, before) {
  // The component releases the isolated client asynchronously after saving.
  await Promise.all([localLogout(page), save(page, true)]);
  await page.getByText('Senha alterada com sucesso.', { exact: true }).waitFor();
  assert.equal(qa.counts.verified, 1);
  assert.equal(qa.counts.updated, 1);
  assert.equal(qa.counts.closed, 1);
  assert.deepEqual(await storage(page), before, 'Ephemeral recovery must not replace or persist the operational session');
  await page.getByText('Voltar para o login', { exact: true }).click();
  await page.waitForURL('**#/login');
  await page.locator('#login-email').waitFor();
  await page.goto(origin + '/index.html#/perfil');
  await page.waitForURL('**#/login');
  assert.ok(!qa.calls.some(call => call.includes('/rest/v1/')));
  pass('Public recovery: single local sign-out, login navigation, profile still protected');
}

async function publicFlow(page, qa) {
  const before = await openPublic(page, qa);
  await doubleClick(button(page, 'Enviar código'));
  await assertCode(page);
  assert.equal(qa.counts.sent, 1);
  await capture(page, 'codigo.png', [codeInput]);
  const resend = button(page, /Reenviar código/i);
  assert.ok(await resend.isDisabled());
  await page.clock.fastForward(50_000);
  assert.ok(await resend.isDisabled());
  await page.clock.fastForward(11_000);
  await resend.click();
  await page.waitForFunction(() => document.querySelector('#apois-recovery-code') &&
    [...document.querySelectorAll('button')].some(item => /Reenviar código/i.test(item.textContent) && item.disabled));
  assert.equal(qa.counts.sent, 2);
  pass('PKCE recovery, duplicate click suppressed, resend locked before and allowed after 60s');

  for (const reason of ['invalid', 'expired']) {
    await verify(page, codes[reason]);
    await alert(page, 'Código inválido ou expirado.');
    assert.equal(qa.counts[reason], 1);
    assert.equal(qa.counts.verified, 0);
    await assertCode(page);
  }
  pass('Invalid and expired codes rejected before password entry');
  await verify(page, codes.valid);
  await capture(page, 'nova-senha.png', [firstPassword, repeatPassword]);
  assert.deepEqual(await storage(page), before);
  await save(page, false);
  await alert(page, 'As senhas não coincidem.');
  assert.equal(qa.counts.updated, 0);
  pass('Eight-digit code accepted intact, mismatched passwords rejected without PUT');
  await success(page, qa, before);
}

async function existingCode(page, qa) {
  const before = await openPublic(page, qa);
  await page.getByText('Já tenho um código', { exact: true }).click();
  await assertCode(page);
  await page.getByText('Alterar e-mail', { exact: true }).click();
  await page.locator(emailInput).fill(qa.email);
  await page.getByText('Já tenho um código', { exact: true }).click();
  await verify(page, codes.short);
  await page.locator(firstPassword).waitFor();
  assert.equal(qa.counts.sent, 0);
  pass('Change email and use an existing six-digit code without requesting a new code');
  await success(page, qa, before);
}

async function expiry(page, qa) {
  const before = await openPublic(page, qa);
  await page.getByText('Já tenho um código', { exact: true }).click();
  await verify(page, codes.valid);
  await page.locator(firstPassword).waitFor();
  await page.clock.fastForward(301_000);
  if (await page.locator(firstPassword).isVisible()) await save(page, true);
  await alert(page, 'A confirmação expirou.');
  assert.equal(qa.counts.updated, 0);
  assert.deepEqual(await storage(page), before);
  pass('Expired 300s local confirmation cannot update a password');
}

async function abandon(page, qa) {
  const before = await openPublic(page, qa);
  await page.getByText('Já tenho um código', { exact: true }).click();
  await verify(page, codes.valid);
  await page.locator(firstPassword).waitFor();
  await Promise.all([localLogout(page), page.getByText('Voltar para o login', { exact: true }).click()]);
  await page.waitForURL('**#/login');
  await page.locator('#login-email').waitFor();
  assert.deepEqual(await storage(page), before);
  assert.equal(qa.counts.verified, 1);
  assert.equal(qa.counts.updated, 0);
  assert.equal(qa.counts.closed, 1);
  assert.equal(qa.counts.refreshed, 0);
  assert.ok(!qa.calls.includes('POST /auth/v1/token'));
  pass('Abandoned public recovery: no password update or sign-in, ephemeral session closed');
}

async function profileFlow(page, qa, revoked = false) {
  const before = await openProfile(page, qa);
  await button(page, 'Enviar código').click();
  await assertCode(page);
  assert.equal(qa.counts.sent, 1);
  if (!revoked) await capture(page, 'perfil-codigo.png', [codeInput]);
  await verify(page, codes.valid);
  await page.locator(firstPassword).waitFor();
  if (!revoked) await capture(page, 'perfil-nova-senha.png', [firstPassword, repeatPassword]);
  assert.ok(qa.counts.accountReads > 0);
  assert.deepEqual(await storage(page), before, 'OTP should not modify the login session');
  const successNotice = page.getByText('Senha alterada com sucesso.', { exact: true });
  const refresh = request => {
    const url = new URL(request.url());
    return request.method() === 'POST' && url.pathname === '/auth/v1/token' &&
      url.searchParams.get('grant_type') === 'refresh_token';
  };
  // The PUT is authoritative for the new password. Whether this device can
  // keep its earlier login is a separate decision that must not replay the PUT.
  const response = page.waitForResponse(result => refresh(result.request()));
  const refreshing = page.waitForRequest(refresh);
  try {
    await Promise.all([
      page.waitForRequest(r => r.method() === 'PUT' && new URL(r.url()).pathname === '/auth/v1/user'),
      save(page, true),
    ]);
    assert.equal(await successNotice.count(), 0, 'Do not claim success until the server confirms the password change');
    assert.equal(qa.counts.refreshed, 0);
    qa.releaseWrite();
    await refreshing;
    assert.equal(qa.counts.updated, 1, 'Refresh only after password change');
    assert.deepEqual(await storage(page), before, 'Session must remain intact until revalidation');
    await successNotice.waitFor();
    assert.equal(await page.locator(firstPassword).count(), 0, 'Clear the password fields immediately after success');
    assert.equal(await page.locator('#login-email').count(), 0, 'Do not demand reentry before the server decision');
  } finally {
    qa.releaseWrite();
    qa.releaseRefresh();
  }
  assert.equal((await response).status(), revoked ? 400 : 200);
  if (revoked) {
    await page.waitForURL('**#/login');
    await page.locator('#login-email').waitFor();
    assert.equal(await successNotice.count(), 0);
    assert.equal((await storage(page)).operational, false);
    assert.equal(qa.counts.operationalClosed, 1);
    await page.goto(origin + '/index.html#/perfil');
    await page.waitForURL('**#/login');
    assert.equal(await page.locator('[data-apois-tabs89]').count(), 0);
    pass('Revoked operational session: only local sign-outs, login required, no automatic sign-in');
  } else {
    await successNotice.waitFor();
    assert.equal(qa.counts.operationalClosed, 0);
    await button(page.getByRole('dialog'), 'Fechar').click();
    await page.reload();
    await page.locator('.p89-identity').getByText(qa.name, { exact: true }).waitFor();
    pass('Accepted operational refresh: original account still authenticated after reload');
  }
  assert.equal(qa.counts.verified, 1);
  assert.equal(qa.counts.updated, 1);
  assert.equal(qa.counts.closed, 1);
  assert.equal(qa.counts.refreshed, 1);
  assert.equal(qa.calls.filter(call => call === 'POST /auth/v1/token').length, 1);
}

async function revokedProfile(page, qa) {
  await profileFlow(page, qa, true);
}

async function run(browser, scenario, width, height) {
  const context = await browser.newContext({ serviceWorkers: 'block', locale: 'pt-BR', timezoneId: 'America/Recife',
    viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: [], acceptDownloads: false });
  const qa = await intercept(context, scenario === revokedProfile);
  await context.addInitScript(storageProbe);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  await page.clock.install();
  let exceptions = 0;
  page.on('pageerror', () => { exceptions++; });
  try {
    await scenario(page, qa);
    assert.equal(exceptions, 0);
    assert.equal(qa.counts.rejected, 0);
    assert.equal(qa.blocked.length, 0);
  } finally {
    report.contexts.push({ scenario: scenario.name, width, height, exceptions, ...qa.counts });
    await context.close();
  }
}

let browser;
try {
  browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true, args: ['--disable-background-networking', '--disable-component-update', '--disable-sync',
      '--no-first-run', '--host-resolver-rules=MAP * ~NOTFOUND'] });
  report.browser = browser.version();
  await run(browser, publicFlow, 390, 844);
  await run(browser, profileFlow, 360, 740);
  await run(browser, revokedProfile, 360, 740);
  await run(browser, existingCode, 360, 640);
  await run(browser, expiry, 390, 844);
  await run(browser, abandon, 390, 844);
  report.passed = true;
} finally {
  await browser?.close();
  report.passed ??= false;
  await writeFile(join(output, 'qa.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
}
