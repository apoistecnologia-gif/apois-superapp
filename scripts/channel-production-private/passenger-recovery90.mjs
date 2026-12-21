// Passenger only, after profile89. The link callback and its PKCE proof stay separate.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const profile = 'components/profile/PassengerProfileRecovery.tsx';
const request = 'routes/_public.recuperar-senha.tsx';
const preimages = {
  [profile]: '4bc82581f6ff440c0fbc002d6a0f14d4230d53477c05eb7a40c3ddfbc939a814',
  [request]: '33171c0aa0988192f383103c19c0670827bfc8b7f63c2b3cb5c325edfcb6feb3',
};

function read(path) {
  const s = lstatSync(path);
  assert.ok(s.isFile() && s.nlink === 1 && s.size < 4 * 1024 * 1024 && realpathSync(path) === path);
  return readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
}

export function recoveryChanges(dir, prior = new Map()) {
  const root = resolve(dir);
  assert.equal(realpathSync(root), root);
  assert.equal(basename(root), 'corridas');
  assert.equal(basename(dirname(root)), '.work');
  const src = file => join(root, 'src', file);
  const get = file => prior.get(file) ?? read(src(file));
  assert.match(get('components/profile/PassengerProfile89.tsx'), /<PassengerProfileRecovery key=\{user.id\} userId=\{user.id\}/);
  assert.match(get('routes/_public.login.tsx'), /to="\/recuperar-senha"[^>]*>Esqueci minha senha</);
  assert.match(get('routes/_public.redefinir-senha.tsx'), /exchangeCodeForSession\(parsed.code[\s\S]+matchesRecoveryGrant/);
  assert.match(get('lib/passenger-profile-recovery.ts'), /export async function requestProfileRecovery/);
  // These two legacy request UIs are replaced in full. Reject drift before any write.
  for (const [file, hash] of Object.entries(preimages)) {
    assert.equal(createHash('sha256').update(get(file)).digest('hex'), hash, `BHO1190_DRIFT ${file}`);
  }
  const changes = [
    { file: profile, after: `export { PassengerProfileRecovery } from "@/components/PassengerRecovery90";\n` },
    { file: request, after: `import { createFileRoute } from "@tanstack/react-router";
import { RecoverPasswordPage } from "@/components/PassengerRecovery90";
export const Route = createFileRoute("/_public/recuperar-senha")({ component: RecoverPasswordPage });
` },
  ];
  for (const file of ['components/PassengerRecovery90.tsx', 'lib/passenger-recovery90.ts']) {
    assert.equal(realpathSync(dirname(src(file))), dirname(src(file)));
    assert.ok(!existsSync(src(file)) && !prior.has(file), `BHO1190_EXISTS ${file}`);
    changes.push({ file, after: read(join(here, basename(file))) });
  }
  return changes.map(change => ({ ...change, path: src(change.file), create: !Object.hasOwn(preimages, change.file) }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 3);
  const changes = recoveryChanges(process.argv[2]);
  for (const { path, after, create } of changes) writeFileSync(path, after, { flag: create ? 'wx' : 'w' });
  console.log('BHO1190_PASSENGER_RECOVERY_BOUND', changes.length);
}
