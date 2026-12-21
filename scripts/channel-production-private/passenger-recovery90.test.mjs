// APOIS_CORRIDAS_WORKSPACE=<pre-86 .work/corridas> node --test passenger-recovery90.test.mjs
// All inputs are fixtures. No app client, real account, storage, mail or network.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { passengerChanges } from './passenger-ride86.mjs';
import { passengerChat } from './ride-chat86.mjs';
import { pixChanges } from './passenger-pix88.mjs';
import { profileChanges } from './passenger-profile89.mjs';
import { recoveryChanges } from './passenger-recovery90.mjs';

const root = resolve(process.env.APOIS_CORRIDAS_WORKSPACE || '.work/corridas');
const require = createRequire(join(root, 'package.json'));
const ts = require('typescript');
const source = file => readFileSync(join(root, 'src', file), 'utf8').replaceAll('\r\n', '\n');
const service = readFileSync(new URL('./passenger-recovery90.ts', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const env = { VITE_SUPABASE_URL: 'https://auth.example.invalid', VITE_SUPABASE_PUBLISHABLE_KEY: 'fixture-only' };
const origin = 'https://app.example.invalid';
const email = 'rider@example.invalid';
const owner = 'passenger-a';
const otp = '0'.repeat(8);
const password = 'example-only';
const afterRelease = () => new Promise(done => setImmediate(done));
const rejects = (promise, reason) => assert.rejects(promise, { reason });

// Compile once. Supply Date to both the service and the genuine five-minute
// grant helper so that boundary cases do not require timers or global patching.
function compile(file, text = source(file)) {
  const out = ts.transpileModule(text.replaceAll('import.meta.env', 'env'), {
    fileName: file, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  assert.deepEqual(out.diagnostics, []);
  const factory = new Function('exports', 'require', 'Date', 'env', 'window', out.outputText);
  return (imports = {}, date = Date, window = {}) => {
    const exports = {};
    factory(exports, name => {
      assert.ok(Object.hasOwn(imports, name), `Unexpected runtime import: ${name}`);
      return imports[name];
    }, date, env, window);
    return exports;
  };
}

const loadService = compile('lib/passenger-recovery90.ts', service);
const loadProof = compile('lib/passenger-recovery-proof.ts');
const profileRequest = compile('lib/passenger-profile-recovery.ts')();
const readModel = compile('lib/passengerReadModel.ts')();
const user = () => ({ id: owner, email, email_confirmed_at: '2026-01-01T00:00:00Z', identities: [{ provider: 'email' }] });
function appSession(id = owner, scope = 'scope-a', generation = 'first') {
  // Synthetic, unsigned scope fixture consumed only by ratingSessionScope.
  const payload = Buffer.from(JSON.stringify({ sub: id, session_id: scope })).toString('base64url');
  return { user: { ...user(), id }, access_token: `fixture.${payload}.${generation}` };
}

function setup({ profile = false, native = true, webOrigin = origin, sdk } = {}) {
  const s = {
    main: profile ? appSession() : null, account: user(), verified: user(),
    isolated: { user: user(), access_token: 'volatile-only' },
    sends: [], checks: [], updates: [], signouts: [], disposed: 0, options: [],
    rechecks: 0, appSignOuts: [],
    now: Date.UTC(2026, 0, 1),
  };
  const app = {
    async getSession() { return { data: { session: s.main }, error: s.mainError }; },
    async refreshSession() {
      s.rechecks++;
      await s.beforeRefresh?.();
      return { data: { session: s.main }, error: s.refreshError };
    },
    async signOut(options) { s.appSignOuts.push(options); s.main = null; },
    async getUser(token) {
      assert.equal(token, s.main?.access_token);
      await s.beforeMainUser?.();
      return { data: { user: s.account }, error: s.accountError };
    },
    async resetPasswordForEmail(address, options) {
      s.sends.push([address, options]);
      await s.beforeSend?.();
      return { error: s.sendError };
    },
  };
  class Isolated {
    constructor(options) {
      s.options.push(options);
      if (sdk) return sdk(options);
    }
    async verifyOtp(input) {
      s.checks.push(input);
      await s.beforeVerify?.();
      return { data: { user: s.verified, session: s.isolated }, error: s.verifyError };
    }
    async getUser(token) {
      assert.equal(token, 'volatile-only');
      await s.beforeUser?.();
      return { data: { user: s.verified }, error: s.userError };
    }
    async getSession() { return { data: { session: s.isolated }, error: s.isolatedError }; }
    async updateUser(input) {
      s.updates.push(input);
      return { data: { user: s.verified }, error: s.updateError };
    }
    async signOut(options) { s.signouts.push(options); }
    async dispose() { s.disposed++; }
  }
  const clock = { now: () => s.now };
  const proof = loadProof({}, clock);
  const api = loadService({
    '@supabase/supabase-js': { AuthClient: Isolated },
    '@capacitor/core': { Capacitor: { isNativePlatform: () => native } },
    '@/integrations/supabase/client': { supabase: { auth: app } },
    '@/lib/passenger-profile-recovery': profileRequest,
    '@/lib/passengerReadModel': readModel,
    '@/lib/passenger-recovery-proof': proof,
  }, clock, { location: { origin: webOrigin } });
  const flow = new api.PassengerRecovery(profile ? owner : null);
  return Object.assign(s, { flow, api, proof,
    begin: (send = false) => flow.start(profile ? 'ignored@example.invalid' : `  ${email.toUpperCase()} `, send),
    confirm: () => flow.confirm(otp), save: () => flow.save(password, password),
  });
}

test('login público e Perfil pedem apenas um envio e mantêm o mesmo callback PKCE Android/web', async () => {
  for (const profile of [false, true]) for (const native of [false, true]) {
    const s = setup({ profile, native });
    const redirectTo = native ? 'br.com.apois.app://auth/corridas-reset' : `${origin}/#/redefinir-senha`;
    await s.begin(true);
    assert.deepEqual(s.sends, [[email, { redirectTo }]]);
    assert.deepEqual(s.proof.parseRecoveryCallback(`${redirectTo}?code=fixture&type=recovery`, origin), { code: 'fixture' });
    assert.equal(s.proof.recoveryGrant({ session: appSession() }), null);
    await s.begin(false);
    assert.equal(s.sends.length, 1);
    assert.equal(s.options.length, 0);
    s.flow.close();
  }
});

test('anônimo e usuário confirmado: prova isolada, sem substituir a sessão da corrida ou sair globalmente', async () => {
  for (const profile of [false, true]) {
    const s = setup({ profile });
    const main = s.main;
    await s.begin();
    await rejects(s.save(), 'expired');
    assert.equal(s.updates.length, 0);
    await s.confirm();
    assert.equal(s.sends.length, 0);
    assert.deepEqual(s.checks, [{ type: 'recovery', email, token: otp }]);
    const [options] = s.options;
    assert.equal(options.url, `${env.VITE_SUPABASE_URL}/auth/v1`);
    assert.equal(options.headers.apikey, env.VITE_SUPABASE_PUBLISHABLE_KEY);
    for (const key of ['persistSession', 'autoRefreshToken', 'detectSessionInUrl']) assert.equal(options[key], false);
    assert.equal(s.flow.expiresAt, s.now + 300_000);
    await rejects(s.confirm(), 'changed');
    await rejects(s.begin(true), 'changed');
    s.now += 299_999;
    await s.save();
    s.flow.close();
    await afterRelease();
    assert.deepEqual(s.updates, [{ password }]);
    assert.deepEqual(s.signouts, [{ scope: 'local' }]);
    assert.equal(s.rechecks, Number(profile));
    assert.deepEqual(s.appSignOuts, []);
    assert.equal(s.disposed, 1);
    assert.equal(s.main, main);
    await rejects(s.save(), 'changed');
  }
});

test('Perfil: apenas revogação explícita da mesma sessão pede reentrada; falha de rede ou rotação não desloga', async () => {
  for (const event of ['missing', 'expired', 'network', 'rotated', 'switched', 'sdk-signed-out']) {
    const s = setup({ profile: true });
    s.refreshError = { code: event === 'expired' ? 'session_expired' : 'refresh_token_not_found', status: 400 };
    s.beforeRefresh = () => {
      if (event === 'network') throw new TypeError('offline');
      if (event === 'rotated') s.main = appSession(owner, 'scope-a', 'next');
      if (event === 'switched') s.main = appSession('passenger-b');
      if (event === 'sdk-signed-out') s.main = null;
    };
    let reenter = 0;
    await s.begin();
    await s.confirm();
    assert.equal(s.rechecks, 0);
    await s.flow.save(password, password, () => { reenter++; });
    await afterRelease();
    assert.equal(s.rechecks, 1);
    assert.equal(s.updates.length, 1);
    assert.equal(reenter, Number(['missing', 'expired', 'sdk-signed-out'].includes(event)));
    assert.deepEqual(s.appSignOuts, ['missing', 'expired'].includes(event) ? [{ scope: 'local' }] : []);
    assert.deepEqual(s.signouts, [{ scope: 'local' }]);
  }
});

test('início inválido, conta não confirmada ou exclusivamente Google não disparam e-mail de recuperação', async () => {
  const anon = setup();
  for (const address of ['', 'no-address', 'a'.repeat(255) + '@example.invalid']) {
    await rejects(anon.flow.start(address, true), 'email');
  }
  assert.equal(anon.sends.length, 0);
  await rejects(setup({ native: false, webOrigin: 'http://example.invalid' }).begin(true), 'send');
  for (const patch of [{ email_confirmed_at: null }, { identities: [{ provider: 'google' }] }, { email: '' }]) {
    const s = setup({ profile: true });
    Object.assign(s.account, patch);
    for (const send of [true, false]) await rejects(s.begin(send), 'unsupported');
    assert.equal(s.sends.length, 0);
    await rejects(s.confirm(), 'changed');
  }
  const google = setup();
  await google.begin();
  google.verified.identities = [{ provider: 'google' }];
  await rejects(google.confirm(), 'unsupported');
  assert.equal(google.updates.length, 0);
});

test('sem sessão comum no fluxo anônimo e sem troca de identidade no Perfil, inclusive durante o envio', async () => {
  const anon = setup();
  anon.main = appSession();
  await rejects(anon.begin(true), 'changed');
  assert.equal(anon.sends.length, 0);
  for (const change of [null, appSession('passenger-b'), { user: user(), access_token: 'not-a-scope' }]) {
    const s = setup({ profile: true });
    s.main = change;
    await rejects(s.begin(true), 'changed');
    assert.equal(s.sends.length, 0);
  }
  const other = setup({ profile: true });
  other.beforeMainUser = () => { other.main = appSession('passenger-b'); };
  await rejects(other.begin(true), 'changed');
  assert.equal(other.sends.length, 0);
  for (const profile of [true, false]) {
    const s = setup({ profile });
    s.beforeSend = () => { s.main = appSession('passenger-b'); };
    await rejects(s.begin(true), 'changed');
    await rejects(s.confirm(), 'changed');
    assert.equal(s.checks.length, 0);
  }
});

test('mudança de sessão entre as etapas impede confirmar e salvar; renovar a mesma sessão é permitido', async () => {
  for (const profile of [false, true]) for (const stage of ['before', 'during', 'after']) {
    const s = setup({ profile });
    const change = () => { s.main = appSession(owner, 'other-scope'); };
    await s.begin();
    if (stage === 'before') change();
    if (stage === 'during') s.beforeVerify = change;
    if (stage === 'after') {
      await s.confirm();
      change();
      await rejects(s.save(), 'changed');
    } else {
      await rejects(s.confirm(), 'changed');
      if (stage === 'before') assert.equal(s.checks.length, 0);
    }
    s.flow.close();
    assert.equal(s.updates.length, 0);
  }
  const s = setup({ profile: true });
  await s.begin();
  s.main = appSession(owner, 'scope-a', 'renewed');
  await s.confirm();
  await s.save();
  assert.equal(s.updates.length, 1);
});

test('código malformado é rejeitado no aparelho e nenhuma sessão comum autoriza salvar', async () => {
  const s = setup({ profile: true });
  await rejects(s.confirm(), 'changed');
  await s.begin();
  for (const value of ['', '0'.repeat(5), '0'.repeat(11), ' 000000', '00x000', '000000\n']) {
    await rejects(s.flow.confirm(value), 'format');
  }
  assert.equal(s.options.length, 0);
  for (const length of [6, 8, 10]) assert.equal(s.api.validCode('0'.repeat(length)), true);
  await rejects(s.save(), 'expired');
  assert.equal(s.updates.length, 0);
});

test('código recusado, expirado ou vinculado a outro usuário: descarte local e sem alteração de senha', async () => {
  for (const failure of [
    { verifyError: { status: 403, code: 'otp_expired' } },
    { verifyError: { status: 400, code: 'invalid_credentials' } },
    { isolated: null },
    { verified: { ...user(), email: 'other@example.invalid' } },
    { verified: { ...user(), id: 'another' } },
  ]) {
    const s = setup({ profile: true });
    await s.begin();
    Object.assign(s, failure);
    await rejects(s.confirm(), 'invalid');
    assert.equal(s.flow.expiresAt, 0);
    await rejects(s.save(), 'expired');
    await afterRelease();
    assert.equal(s.updates.length, 0);
    assert.deepEqual(s.signouts, [{ scope: 'local' }]);
    assert.equal(s.disposed, 1);
  }
});

test('prova expira no limite de 300 segundos, inclusive no meio da revalidação ou após mudar a sessão temporária', async () => {
  for (const change of ['deadline', 'during', 'renewed', 'logout', 'server', 'clock']) {
    const s = setup();
    await s.begin();
    await s.confirm();
    assert.equal(s.api.confirmationMs, 300_000);
    if (change === 'deadline') s.now += 300_000;
    if (change === 'during') s.beforeUser = () => { s.now += 300_000; };
    if (change === 'clock') s.now--;
    if (change === 'renewed') s.isolated = { ...s.isolated, access_token: 'other-fixture' };
    if (change === 'logout') s.isolated = null;
    if (change === 'server') s.userError = { status: 401, code: 'session_expired' };
    await rejects(s.save(), 'expired');
    assert.equal(s.updates.length, 0);
    s.flow.close();
  }
});

test('erro de rede e 429 em cada etapa têm resposta específica, sem revelar detalhes nem repetir a ação', async () => {
  for (const profile of [false, true]) {
    for (const stage of ['send', 'verify', 'update']) {
      for (const [error, reason] of [
        [{ status: 429 }, 'limited'], [{ code: 'over_email_send_rate_limit' }, 'limited'],
        [new TypeError('fixture network failure'), 'network'], [{ status: 503 }, 'network'],
      ]) {
        const s = setup({ profile });
        s[stage + 'Error'] = error;
        if (stage !== 'send') await s.begin();
        if (stage === 'update') await s.confirm();
        await rejects(stage === 'send' ? s.begin(true) : stage === 'verify' ? s.confirm() : s.save(), reason);
        assert.equal(s.sends.length, Number(stage === 'send'));
        assert.equal(s.checks.length, Number(stage !== 'send'));
        assert.equal(s.updates.length, Number(stage === 'update'));
        s.flow.close();
      }
    }
  }
  const s = setup();
  s.sendError = { status: 404, code: 'user_not_found' };
  await s.begin(true); // Avoid account enumeration.
  s.beforeVerify = () => { throw new TypeError('fixture network failure'); };
  await rejects(s.confirm(), 'network');
  await afterRelease();
  assert.equal(s.disposed, 1);
});

test('senhas fracas ou reutilizadas, confirmação divergente e sessão revogada não são tratadas como sucesso', async () => {
  const s = setup();
  await s.begin();
  await s.confirm();
  await rejects(s.flow.save('short', 'short'), 'short');
  await rejects(s.flow.save(password, 'other'), 'mismatch');
  assert.equal(s.updates.length, 0);
  for (const [error, reason] of [
    [{ code: 'weak_password', status: 422 }, 'weak'], [{ code: 'same_password', status: 422 }, 'same'],
    [{ status: 400, code: 'validation_failed' }, 'save'], [{ status: 401 }, 'expired'],
  ]) {
    s.updateError = error;
    await rejects(s.save(), reason);
    assert.equal(s.checks.length, 1);
  }
  assert.equal(s.updates.length, 4);
  s.flow.close();
});

test('dois toques em enviar, confirmar ou salvar executam uma única ação em cada etapa', async () => {
  const s = setup();
  for (const action of [() => s.begin(true), s.confirm, s.save]) {
    const first = action();
    await rejects(action(), 'changed');
    await first;
  }
  assert.deepEqual([s.sends.length, s.checks.length, s.updates.length], [1, 1, 1]);
  assert.equal(s.flow.expiresAt, 0);
});

test('desmontar a tela durante o envio, verificação ou validação prévia impede continuar após a resposta', async () => {
  for (const stage of ['beforeSend', 'beforeVerify', 'beforeUser']) {
    const s = setup({ profile: true });
    if (stage !== 'beforeSend') await s.begin();
    if (stage === 'beforeUser') await s.confirm();
    const entered = Promise.withResolvers();
    const delay = Promise.withResolvers();
    s[stage] = () => { entered.resolve(); return delay.promise; };
    const pending = stage === 'beforeSend' ? s.begin(true) : stage === 'beforeVerify' ? s.confirm() : s.save();
    await entered.promise;
    s.flow.close();
    delay.resolve();
    await rejects(pending, 'changed');
    await afterRelease();
    assert.equal(s.flow.expiresAt, 0);
    assert.equal(s.updates.length, 0);
    assert.equal(s.disposed, Number(stage !== 'beforeSend'));
  }
});

test('SDK AuthClient instalado: verificação e troca em memória; sem sessão compartilhada, chamada externa ou logout global', async () => {
  const { AuthClient } = require('@supabase/supabase-js');
  const requests = [];
  const s = setup({ profile: true, sdk: options => new AuthClient({
    ...options,
    // All SDK traffic is intercepted at its transport. Never delegate to fetch.
    fetch: async (url, init) => {
      const { origin: host, pathname, search } = new URL(url);
      assert.equal(host, env.VITE_SUPABASE_URL);
      requests.push([init.method, pathname, search]);
      if (pathname === '/auth/v1/verify') {
        const input = JSON.parse(init.body);
        assert.equal(input.email, email);
        assert.equal(input.type, 'recovery');
        assert.equal(input.token, otp);
        return Response.json({
          ...appSession(owner, 'simulated'), token_type: 'bearer',
          refresh_token: 'not-used', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
        });
      }
      if (pathname === '/auth/v1/user') {
        if (init.method === 'PUT') assert.equal(JSON.parse(init.body).password, password);
        return Response.json(user());
      }
      if (pathname === '/auth/v1/logout') return new Response(null, { status: 204 });
      throw Error('Unexpected request');
    },
  }) });
  const primary = s.main;
  await s.begin();
  await s.confirm();
  await s.save();
  await afterRelease();
  assert.equal(s.main, primary);
  assert.deepEqual(requests, [
    ['POST', '/auth/v1/verify', ''], ['GET', '/auth/v1/user', ''], ['GET', '/auth/v1/user', ''],
    ['PUT', '/auth/v1/user', ''], ['POST', '/auth/v1/logout', '?scope=local'],
  ]);
});

function passenger89() {
  const prior = new Map(passengerChanges(root).map(({ file, after }) => [file, after]));
  const page = 'routes/_authenticated.corrida.$rideId.tsx';
  const trip = 'components/rides/active/ApoisTripInProgressPremium.tsx';
  const [active, inTrip] = passengerChat(prior.get(page) ?? source(page), prior.get(trip) ?? source(trip));
  prior.set(page, active);
  prior.set(trip, inTrip);
  for (const build of [pixChanges, profileChanges]) {
    for (const { file, after } of build(root, prior)) prior.set(file, after);
  }
  return prior;
}

test('receita 86 → chat → Pix → Perfil → recuperação: somente as duas entradas e os dois arquivos compartilhados', () => {
  const prior = passenger89();
  const original = new Map(prior);
  const edits = recoveryChanges(root, prior);
  assert.deepEqual(prior, original);
  const files = new Map(edits.map(({ file, after }) => [file, after]));
  assert.deepEqual(edits.filter(e => !e.create).map(e => e.file).sort(), [
    'components/profile/PassengerProfileRecovery.tsx', 'routes/_public.recuperar-senha.tsx',
  ]);
  assert.deepEqual(edits.filter(e => e.create).map(e => e.file).sort(), [
    'components/PassengerRecovery90.tsx', 'lib/passenger-recovery90.ts',
  ]);
  assert.equal(files.get('lib/passenger-recovery90.ts'), service);
  assert.match(files.get('components/profile/PassengerProfileRecovery.tsx'), /export \{ PassengerProfileRecovery \} from/);
  assert.match(files.get('routes/_public.recuperar-senha.tsx'), /createFileRoute\("\/_public\/recuperar-senha"\).*component: RecoverPasswordPage/);
  const ui = files.get('components/PassengerRecovery90.tsx');
  assert.match(ui, /<RecoveryForm owner=\{userId\} key=\{userId\}/);
  assert.match(ui, /<RecoveryForm owner=\{null\}/);
  assert.match(ui, /autoComplete="one-time-code"/);
  assert.doesNotMatch(service + ui, /localStorage|sessionStorage|console\.|signInWithOtp|exchangeCodeForSession|\.auth\.signOut\(/);
  for (const { file, after, path } of edits) {
    assert.equal(path, join(root, 'src', file));
    const out = ts.transpileModule(after, {
      fileName: file, reportDiagnostics: true,
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
    });
    assert.deepEqual(out.diagnostics, []);
  }
  assert.match(source('routes/_public.login.tsx'), /signInWithPassword/);
  assert.match(source('routes/_public.redefinir-senha.tsx'), /exchangeCodeForSession\(parsed.code[\s\S]+matchesRecoveryGrant/);
  assert.ok(!files.has('components/auth/AuthGuard.tsx'));
});

test('receita rejeita origem incorreta, inputs alterados, integração incompleta e tentativa de aplicar duas vezes', () => {
  const prior = passenger89();
  assert.throws(() => recoveryChanges(join(root, '..'), prior));
  for (const path of ['components/profile/PassengerProfileRecovery.tsx', 'routes/_public.recuperar-senha.tsx']) {
    assert.throws(() => recoveryChanges(root, new Map(prior).set(path, source(path) + '\n// drift')), /BHO1190_DRIFT/);
  }
  for (const path of ['components/profile/PassengerProfile89.tsx', 'routes/_public.login.tsx',
    'routes/_public.redefinir-senha.tsx', 'lib/passenger-profile-recovery.ts']) {
    assert.throws(() => recoveryChanges(root, new Map(prior).set(path, '')), assert.AssertionError);
  }
  for (const path of ['components/PassengerRecovery90.tsx', 'lib/passenger-recovery90.ts']) {
    assert.throws(() => recoveryChanges(root, new Map(prior).set(path, '')), /BHO1190_EXISTS/);
  }
  for (const { file, after } of recoveryChanges(root, prior)) prior.set(file, after);
  assert.throws(() => recoveryChanges(root, prior), /BHO1190_DRIFT/);
});
