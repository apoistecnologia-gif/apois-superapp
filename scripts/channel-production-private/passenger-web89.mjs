// Local, web-only QA. Input: the pre-profiled, pre-ride86 baseline/.work/corridas.
// Never serve this synthetic bundle, run the app, invoke Capacitor or issue a package.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, isAbsolute, join, parse, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scripts = dirname(fileURLToPath(import.meta.url));
const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
assert.ok(process.argv.length === 3 && isAbsolute(process.argv[2]), 'node passenger-web89.mjs <absolute baseline/.work/corridas>');
const src = resolve(process.argv[2]);
const work = resolve(src, '../../..');
assert.ok(process.platform === 'win32' && parse(work).root.toUpperCase() === 'D:\\' && basename(work) === 'pax86', 'BHO1189_WORK_VOLUME');
assert.equal(src, join(work, 'baseline', '.work', 'corridas'));
assert.equal(realpathSync(src), src, 'BHO1189_BASELINE_ALIAS');
const profile = join(scripts, 'profile.py');
// Embed only the origin expected by the same static verifier used by the recipe.
const origin = read(profile).match(/^AUTH = '(https:\/\/[a-z0-9]{20}\.supabase\.co)'$/m)?.[1];
assert.ok(origin, 'BHO1189_EXPECTED_AUTH_ORIGIN');
const python = process.env.APOIS_WEB89_PYTHON || 'python';
assert.ok(python === 'python' || isAbsolute(python), 'BHO1189_PYTHON');

const scratch = mkdtempSync(join(work, 'verify89-'));
const root = join(scratch, '.work', 'corridas');
const temp = join(scratch, 'tmp');
mkdirSync(root, { recursive: true });
mkdirSync(temp);
console.log('BHO1189_DISPOSABLE_WEB_ROOT', root);
const copy = (from, to) => cpSync(from, to, {
  recursive: true, force: false, errorOnExist: true,
  filter(path) {
    assert.equal(realpathSync(path), path, 'BHO1189_SOURCE_ALIAS');
    assert.ok(!/^\.env(?:\.|$)/i.test(basename(path)), 'BHO1189_ENV_FILE');
    return true;
  },
});
for (const name of ['src', 'index.html', 'public', 'package.json', 'tsconfig.json', 'vite.config.ts', 'eslint.config.js']) {
  copy(join(src, name), join(root, name));
}
// Reuse installed dependencies only. Keep Vite's .vite-temp and other caches local.
mkdirSync(join(root, 'node_modules'));
for (const entry of readdirSync(join(src, 'node_modules'), { withFileTypes: true })) {
  if (entry.name.startsWith('.') || !entry.isDirectory()) continue;
  const pkg = join(src, 'node_modules', entry.name);
  assert.equal(realpathSync(pkg), pkg, 'BHO1189_DEPENDENCY_ALIAS');
  symlinkSync(pkg, join(root, 'node_modules', entry.name), 'junction');
}

const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(PATH|PATHEXT|ProgramFiles|ProgramW6432|SystemRoot|windir|ComSpec|LOCALAPPDATA|APPDATA|USERPROFILE)$/i.test(key)));
Object.assign(env, {
  TEMP: temp, TMP: temp, TMPDIR: temp, npm_config_cache: join(temp, 'npm-cache'), npm_config_offline: 'true',
  VITE_APOIS_RIDE_QUOTE_HML: 'true', VITE_APOIS_RIDE_QUOTE_CASH_CAR_PILOT: 'false',
  VITE_APOIS_NATIONAL_ADDRESS_HML: 'true', VITE_APOIS_PROFILE_MUNICIPALITY_HML: 'false',
  VITE_APOIS_NAVIGATION_PILOT: '0', VITE_APOIS_CNEFE_HML: 'true', VITE_APOIS_OSM_SEARCH_V2: 'true',
  VITE_APOIS_SUPERAPP_RIDES_PUSH_ENABLED: '1', VITE_PUBLIC_APP_URL: origin + '/functions/v1/public-ride-tracker',
  VITE_SUPABASE_URL: origin, VITE_SUPABASE_PUBLISHABLE_KEY: 'OFFLINE_SYNTHETIC_BHO1189_NOT_A_KEY',
  VITE_GOOGLE_MAPS_API_KEY: '', VITE_GOOGLE_MAPS_NATIVE_API_KEY: '',
});

function run(name, command, args) {
  console.log('BHO1189_WEB_BEGIN', name);
  const result = spawnSync(command, args, { env, cwd: root, windowsHide: true, encoding: 'utf8', timeout: 780_000, maxBuffer: 5_000_000 });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    console.error(result.stdout.slice(-3200), result.stderr.slice(-1400));
    throw Error('BHO1189_WEB_FAILED ' + name);
  }
  console.log('BHO1189_WEB_OK', name);
}

// No dev server or runtime imports. Also refuse network requests by the Node build tools.
const offline = 'data:text/javascript,' + encodeURIComponent(`
  import { Socket } from 'node:net';
  const deny = () => { throw Error('BHO1189_OFFLINE_BUILD'); };
  globalThis.fetch = deny;
  Socket.prototype.connect = deny;
`);
const node = (file, ...args) => run(basename(file), process.execPath, ['--import', offline, file, ...args]);
node(join(scripts, 'passenger-ride86.mjs'), root);
node(join(scripts, 'ride-chat86.mjs'), 'passenger', root);
node(join(scripts, 'passenger-pix88.mjs'), root);
node(join(scripts, 'passenger-profile89.mjs'), root);
node(join(scripts, 'passenger-recovery90.mjs'), root);
node('node_modules/typescript/bin/tsc', '--noEmit', '--pretty', 'false');
node('node_modules/vite/bin/vite.js', 'build', '--mode', 'capacitor');

const moduleDir = join(scratch, 'modules', 'corridas');
copy(join(root, 'dist'), moduleDir);
run('profile.py bundle passenger', python, ['-I', '-B', profile, 'bundle', 'passenger', moduleDir]);
const license = 'qrcode-generator-2.0.4.LICENSE.txt';
assert.equal(read(join(moduleDir, license)), read(join(scripts, 'vendor', license)));

const needed = new Set([
  'request-ride-pix', 'passenger-pricing-estimate-pix', 'apois_ride_pix_enabled_v1', 'apois_ride_pix_v1',
  'data-apois-passenger-pix88', 'apois_ride_chat_v1', 'data-apois-ride-chat86', 'data-apois-rating86',
  'apois-passenger-fix86', '/maps/v3/reverse', '/maps/v2/search', 'Continuar com Google',
  'UF e código IBGE ainda não confirmados no cadastro.', 'Verificar pedido', 'Definir localização no mapa',
  'data-apois-profile89', 'data-apois-payments89', 'data-apois-tabs89', 'Meu Perfil', 'Meus Pagamentos',
  'data-apois-recovery90', 'apois-recovery-code', 'apois-confirm-password', 'Já tenho um código', 'Confirmar código',
  'Esqueci minha senha', 'br.com.apois.app://auth/corridas-reset', 'Link inválido, expirado ou já utilizado',
  'Minhas Corridas', 'Início', 'Corridas', 'Pagamentos', 'Avisos', 'Perfil', '/pagamentos', 'Endereços favoritos',
  env.VITE_SUPABASE_PUBLISHABLE_KEY,
]);
// Do not reject legacy financial columns, incoming route aliases or the regexes
// that sanitize old notices. Reject the former visible labels in emitted strings.
const ts = createRequire(join(root, 'package.json'))('typescript');
const assets = join(moduleDir, 'assets');
const chunks = readdirSync(assets).filter(file => file.endsWith('.js'));
for (const file of chunks) {
  const js = read(join(assets, file));
  for (const marker of needed) if (js.includes(marker)) needed.delete(marker);
  assert.ok(!js.includes('Município residencial (opcional)'), 'BHO1189_SIGNUP_CHANGED');
  assert.ok(!js.includes('Solicitar link para alterar senha'), 'BHO1190_OLD_REQUEST_ONLY');
  if (!/carteira/i.test(js)) continue;
  const tree = ts.createSourceFile(file, js, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  function visit(node) {
    if ((ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) && /\bcarteira\b/i.test(node.text)) {
      const text = node.text;
      if (!text.startsWith('/') && !text.startsWith('./') && text !== 'A multa foi paga e sua carteira foi atualizada.') {
        throw Error('BHO1189_LEGACY_LABEL ' + file + ':' + (tree.getLineAndCharacterOfPosition(node.pos).line + 1));
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
}
assert.deepEqual([...needed], [], 'BHO1189_MISSING_BUNDLE_MARKERS');
console.log('BHO1189_PASSENGER_WEB_OK_NO_APK', moduleDir, 'chunks=' + chunks.length);
