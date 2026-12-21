// APOIS_CORRIDAS_WORKSPACE=<pre-86 .work/corridas> node --test passenger-profile89.test.mjs
// The release overlays are composed in memory. No writes, runtime Supabase client or device.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { passengerChanges } from './passenger-ride86.mjs';
import { passengerChat } from './ride-chat86.mjs';
import { pixChanges } from './passenger-pix88.mjs';
import { profileChanges } from './passenger-profile89.mjs';

const root = resolve(process.env.APOIS_CORRIDAS_WORKSPACE || '.work/corridas');
const require = createRequire(join(root, 'package.json'));
const ts = require('typescript');
const route = name => `routes/_authenticated.${name}.tsx`;
const page = route('corrida.$rideId');
const trip = 'components/rides/active/ApoisTripInProgressPremium.tsx';
const prior = new Map(passengerChanges(root).map(({ file, after }) => [file, after]));
const before = file => prior.get(file) ?? readFileSync(join(root, 'src', file), 'utf8').replaceAll('\r\n', '\n');
const [active, inTrip] = passengerChat(before(page), before(trip));
prior.set(page, active);
prior.set(trip, inTrip);
for (const { file, after } of pixChanges(root, prior)) prior.set(file, after);
const edits = profileChanges(root, prior);
const overlay = new Map(edits.map(({ file, after }) => [file, after]));
const get = file => overlay.get(file) ?? before(file);

// Simulate only the dependencies explicitly supplied here, never load a production client.
function evaluate(file, mocks = {}, globals = {}, append = '') {
  const out = ts.transpileModule(get(file) + append, {
    fileName: file, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  assert.deepEqual(out.diagnostics, []);
  const args = { exports: {}, require: name => name === 'react/jsx-runtime' ? require(name) : mocks[name] ?? {}, ...globals };
  new Function(...Object.keys(args), out.outputText)(...Object.values(args));
  return args.exports;
}

test('composição é posterior a Pix88 e rejeita fonte divergente, duplicada ou já alterada', () => {
  assert.throws(() => profileChanges(join(root, '..')));
  assert.throws(() => profileChanges(root));
  for (const [name, anchor] of [['perfil', 'component: PerfilPage,'], ['corridas', 'wallet:"Carteira"'], ['notificacoes', '      <PushStatusCard />']]) {
    const file = route(name);
    for (const replacement of ['', anchor + anchor]) {
      const changed = new Map(prior).set(file, before(file).replace(anchor, replacement));
      assert.throws(() => profileChanges(root, changed), /BHO1189_(SECONDARY_)?DRIFT/, `${file} ${replacement ? 'duplicate' : 'missing'}`);
    }
  }
  assert.throws(() => profileChanges(root, new Map([...prior, ...overlay])));
  assert.throws(() => profileChanges(root, new Map(prior).set(route('pagamentos'), '')), /BHO1189_TARGET_EXISTS/);
});

test('rotas de conta e pagamentos continuam privadas, aguardam a autenticação e redirecionam para login', () => {
  assert.equal(get('routes/_authenticated.tsx'), before('routes/_authenticated.tsx'));
  assert.match(get('routes/_authenticated.tsx'), /<AuthGuard>[\s\S]*<PaymentMethodsProvider>\s*<PricingProvider>\s*<WalletProvider>[\s\S]*<Outlet \/>/);
  let authState, pathname;
  const navigations = [];
  const { AuthGuard } = evaluate('components/auth/AuthGuard.tsx', {
    react: { useState: () => [null], useEffect: fn => fn() },
    '@/hooks/use-auth': { useAuth: () => ({ authState }) },
    '@tanstack/react-router': { useNavigate: () => to => navigations.push(to), useLocation: () => ({ pathname }) },
  }, { console: { log() {} } });
  const render = () => AuthGuard({ children: 'privado' });
  for (const tab of ['perfil', 'pagamentos']) {
    pathname = '/' + tab;
    assert.ok(get(route(tab)).includes(`createFileRoute("/_authenticated${pathname}")`));
    authState = 'initializing';
    assert.notEqual(render().props.children, 'privado');
    authState = 'unauthenticated';
    assert.equal(render(), null);
    assert.deepEqual(navigations.splice(0), [{ to: '/login' }]);
    authState = 'authenticated';
    assert.equal(render().props.children, 'privado');
    assert.deepEqual(navigations, []);
  }
});

test('recuperar corrida ativa sai das novas abas, sem navegar durante recuperação ou dentro da mesma viagem', () => {
  let pathname, isRecovering, screenState;
  const destinations = [];
  const { ActiveRideRecovery } = evaluate('routes/_authenticated.tsx', {
    '@tanstack/react-router': {
      createFileRoute: () => () => ({}), useRouterState: () => pathname,
      useNavigate: () => async to => { destinations.push(to); },
    },
    react: { useRef: current => ({ current }), useEffect: fn => fn() },
    '@/hooks/rides/use-active-ride': { useActiveRide: () => ({ isRecovering, screenState, ride: { id: 'ongoing' } }) },
  }, { window: { addEventListener() {} } }, '\nexport { ActiveRideRecovery };');
  for (pathname of ['/pagamentos', '/perfil']) {
    isRecovering = true;
    screenState = 'active';
    ActiveRideRecovery();
    isRecovering = false;
    screenState = 'idle';
    ActiveRideRecovery();
    assert.deepEqual(destinations, []);
    screenState = 'active';
    ActiveRideRecovery();
    assert.deepEqual(destinations.splice(0), [{ to: '/corrida/$rideId', params: { rideId: 'ongoing' }, replace: true }]);
  }
  pathname = '/corrida/ongoing';
  ActiveRideRecovery();
  assert.deepEqual(destinations, []);
});

test('viagem/PIN/chat intactos exceto pelo rótulo legado; mapa e GPS de Início sem alterações funcionais', () => {
  for (const file of [page, trip]) {
    assert.equal(get(file), before(file).replace('"Carteira APOIS"', '"Pagamento legado"'));
    assert.match(get(file), /<RideChat86\b/);
  }
  assert.match(get(page), /if\(!scope1012\|\|!allowedPin88\)return;/);
  assert.match(get(page), /const passengerPin=allowedPin88 && scope1012/);
  assert.match(get(page), /<PassengerPix88\b/);
  assert.ok([...overlay.keys()].every(file => !/^(?:hooks\/|integrations\/|components\/(?:map|auth)\/|services\/(?!push\/push-events\.ts$))/.test(file)));
  const relevant = text => text.split('\n').filter(line =>
    /refreshLocation|useLocation\(|refreshAddress|manualPickup|pickupIntent|gpsRead86|mapRecenterNonce|deviceOffline|routeError|checkout\.readiness/.test(line));
  const mapBlock = text => text.match(/<PassengerMap\b[\s\S]*?<PassengerDemandSharing\b[\s\S]*?\/>/)?.[0];
  const home = route('inicio');
  assert.ok(relevant(before(home)).length > 10 && mapBlock(before(home)));
  // Permit exactly the new disabled-button contrast; preserve the entire
  // expression that gates checkout on the connection, price and route.
  const contrasted = before(home).replace('bg-[#E6E8EB] text-[#9AA0A8]', 'bg-[#ECEEF1] text-[#5D626C]');
  assert.notEqual(contrasted, before(home));
  assert.deepEqual(relevant(get(home)), relevant(contrasted));
  assert.ok(get(home).includes('<div hidden={!location} data-apois-qa217-nearby-label="true"'));
  assert.equal(mapBlock(get(home)), mapBlock(before(home)));
});

test('bloqueio interno de pendência, elegibilidade, cotação e confirmação de valor permanecem independentes da interface', () => {
  const review = route('revisar-solicitacao');
  const confirmation = text => text.match(/if \(confirmationInFlightRef\.current[\s\S]*?const canSubmit = .*?;/)?.[0];
  assert.ok(confirmation(before(review)));
  assert.equal(confirmation(get(review)), confirmation(before(review)));
  assert.match(get(review), /confirmRide\(comfort, reviewedCents\(checkout\.finalTotal\)\)/);
  assert.match(get('hooks/rides/use-ride-request.tsx'), /verifiedRide\.payment_method!==selectedMethod/);
  assert.match(get('hooks/use-wallet.tsx'), /table: "passenger_wallets"/);
  let state, selectedMethod, isCurrent;
  const { CheckoutPreparationProvider } = evaluate('hooks/use-checkout-preparation.tsx', {
    react: { createContext: () => ({ Provider: 'provider' }), useMemo: fn => fn() },
    '@/hooks/use-auth': { useAuth: () => ({ user: {} }) },
    '@/hooks/use-route': { useRoute: () => ({ route: {}, isCurrent: true }) },
    '@/hooks/use-ride-categories': { useRideCategories: () => ({ selectedCategory: {} }) },
    '@/hooks/use-pricing': { usePricing: () => ({ status: 'success', isCurrent, estimate: { available: true, estimatedPrice: 13.27 } }) },
    '@/hooks/use-payment-methods': { usePaymentMethods: () => ({ selectedMethod }) },
    '@/hooks/use-wallet': { useWallet: () => ({ state }) },
  });
  const read = () => CheckoutPreparationProvider({}).props.value.checkout;
  for (selectedMethod of ['cash', 'pix_direct_apois']) {
    isCurrent = true;
    state = 'available';
    assert.equal(read().finalTotal, 13.27);
    assert.equal(read().readiness, true);
    state = 'blocked';
    assert.equal(read().readiness, false);
    assert.deepEqual(read().blockingReasons, ['passenger_debt_block']);
    state = 'available';
    isCurrent = false;
    assert.deepEqual(read().blockingReasons, ['pricing_invalid']);
  }
  isCurrent = true;
  for (selectedMethod of ['wallet', 'pix', 'credit']) assert.ok(read().blockingReasons.includes('payment_method_unavailable'));
});

test('links de push atuais e legados respeitam os destinos internos e abrem Pagamentos', () => {
  const { resolvePushTarget } = evaluate('services/push/push-events.ts');
  for (const key of ['path', 'url', 'deeplink']) {
    for (const value of ['/carteira', '/pagamentos', '#/carteira/', '#/pagamentos?tab=historico']) {
      assert.equal(resolvePushTarget({ [key]: value }).path, '/pagamentos');
    }
    for (const value of ['/conta', 'https://example.invalid/carteira', '//pagamentos', 'javascript:0']) {
      assert.equal(resolvePushTarget({ [key]: value }).path, '/notificacoes');
    }
  }
  const rideId = '12345678-abcd-4000-a000-123456789abc';
  assert.equal(resolvePushTarget({ event: 'ride.accepted', ride_id: rideId }).path, '/corrida/' + rideId);
  assert.equal(resolvePushTarget({ event: 'ride.cancelled' }).path, '/corridas');
  assert.equal(resolvePushTarget({ event: 'ride.cancellation_fee_created' }).path, '/pagamentos');
  const { Route } = evaluate(route('carteira'), {
    '@tanstack/react-router': { createFileRoute: () => handlers => handlers, redirect: to => to },
  });
  assert.throws(Route.beforeLoad, { to: '/pagamentos', replace: true });
  assert.equal(Route.component, undefined);
  assert.doesNotMatch(get(route('carteira')), /useWallet|supabase|[Bb]alance/);
});

// A small state recorder runs the real select, save and review handlers. Each
// instance represents a separate mount; only the explicitly supplied store is shared.
function preferences(storage, owner) {
  const slots = [];
  let index = 0;
  function useState(initial) {
    const i = index++;
    if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
    return [slots[i], change => { slots[i] = typeof change === 'function' ? change(slots[i]) : change; }];
  }
  const { useRideComfort89, RidePreferences89 } = evaluate('components/profile/PassengerPreferences89.tsx', {
    react: { useState },
    '@/hooks/use-auth': { useAuth: () => ({ user: { id: owner.current } }) },
    '@/services/destinations/destination-storage': { default: { owns: id => id === owner.current } },
  }, { localStorage: storage });
  return {
    profile() { index = 0; return RidePreferences89(); },
    review(id = owner.current) { index = 0; return useRideComfort89(id); },
  };
}

function elements(tree, tag) {
  if (Array.isArray(tree)) return tree.flatMap(child => elements(child, tag));
  if (!tree?.props) return [];
  return [...(tree.type === tag ? [tree.props] : []), ...elements(tree.props.children, tag)];
}

const neutral = { conversation: 'no_preference', music: 'no_preference', air_conditioning: 'no_preference' };
test('preferências: só Salvar persiste, a revisão não grava, mudança de conta invalida o rascunho anterior', () => {
  assert.match(get(route('revisar-solicitacao')), /useRideComfort89\(user967\?\.id\)/);
  const map = new Map(), owner = { current: 'pessoa-a' };
  const storage = { getItem: key => map.get(key), setItem: (key, value) => map.set(key, value) };
  const profile = preferences(storage, owner);
  const values = ['quiet', 'yes', 'no'];
  const selects = elements(profile.profile(), 'select');
  assert.equal(selects.length, 3);
  selects.forEach(({ onChange }, i) => onChange({ target: { value: values[i] } }));
  assert.equal(map.size, 0);
  elements(profile.profile(), 'button')[0].onClick();
  assert.equal(map.size, 1);
  const ride = preferences(storage, owner);
  const [saved, edit] = ride.review();
  assert.deepEqual(saved, { conversation: 'quiet', music: 'yes', air_conditioning: 'no' });
  edit(previous => ({ ...previous, conversation: 'talk' }));
  assert.equal(ride.review()[0].conversation, 'talk');
  assert.deepEqual(preferences(storage, owner).review()[0], saved);
  owner.current = 'pessoa-b';
  assert.deepEqual(ride.review()[0], neutral);
  edit(saved);
  assert.deepEqual(ride.review()[0], neutral);
  assert.deepEqual(preferences(storage, owner).review('pessoa-a')[0], neutral);
  elements(profile.profile(), 'button')[0].onClick();
  assert.equal(map.size, 2);
  owner.current = 'pessoa-a';
  assert.deepEqual(preferences(storage, owner).review()[0], saved);
});

test('preferências: sem storage, conteúdo inválido ou campos extras nunca alteram a tarifa nem bloqueiam a revisão', () => {
  const owner = { current: 'pessoa' };
  for (const storage of [undefined, { getItem() { throw Error(); } }, { getItem: () => '{' }, {
    getItem: () => JSON.stringify({ music: 'other', conversation: 'unknown', air_conditioning: true, finalTotal: 0 }),
  }]) {
    const account = preferences(storage, owner);
    assert.deepEqual(account.review()[0], neutral);
    const screen = preferences(storage, owner);
    elements(screen.profile(), 'button')[0].onClick();
    assert.ok(elements(screen.profile(), 'p').some(props => props.role === 'alert'));
    const [, update] = account.review();
    update({ ...neutral, conversation: 'talk', amount: 1 });
    assert.deepEqual(account.review()[0], { ...neutral, conversation: 'talk' });
  }
});

test('avisos anteriores não apresentam saldo ou confirmação financeira; títulos comuns e estornos permanecem intactos', () => {
  const { notice89 } = evaluate(route('notificacoes'), {
    '@tanstack/react-router': { createFileRoute: () => () => ({}) },
    '@/lib/passengerReadModel': evaluate('lib/passengerReadModel.ts'),
  }, {}, '\nexport { notice89 };');
  const fee = Object.freeze({ category: 'payment', fee_id: 'ac45678b-abcd-4000-a000-123456789abc' });
  const old = Object.freeze({ title: 'Pagamento confirmado', body: 'A multa foi paga e sua carteira foi atualizada.', data: fee });
  assert.equal(notice89(old).reference, 'AC45678B');
  for (const item of [old, { title: 'Sua CARTEIRA' }, { body: 'Ver minha carteira' }, { title: 'Pagamento confirmado' }]) {
    const result = notice89(item);
    assert.equal(result.advisory, true);
    assert.doesNotMatch(result.title + result.body, /carteira|pagamento confirmado/i);
  }
  for (const body of ['Seu motorista chegou', 'Estorno confirmado', 'Pagamento não confirmado']) {
    assert.equal(notice89({ title: 'Aviso', body }).body, body);
  }
  assert.match(get(route('notificacoes')), /Não é comprovante de pagamento/);
});

test('Corridas e Pagamentos consultam o mesmo modelo financeiro, sem converter declarações ou divergências em quitação', () => {
  const history = route('corridas');
  assert.ok(get(history).includes('import { historyFinancialEvidence } from "@/lib/passenger-payments89"'));
  assert.match(get(history), /historyFinancialEvidence\(item,/);
  assert.match(get(history), /row\.passenger_id!==passengerId/);
  const { historyFinancialEvidence: evidence } = evaluate('lib/passenger-payments89.ts');
  const ride = { id: 'ref', passenger_id: 'user', status: 'finalizada', payment_method: 'pix_direct_apois', final_price: 12.75 };
  const proof = {
    ride_id: ride.id, passenger_id: ride.passenger_id, currency: 'BRL', payment_method: ride.payment_method,
    payment_status: 'confirmed', status: 'settled', settled_at: '2026-11-01T14:00:00Z', passenger_charge: 12.75,
    cash_amount: 0, wallet_amount: 0, refunded_amount: 0, payment_provider: null, provider_payment_id: null,
  };
  const result = entries => evidence(ride, entries, [], []);
  assert.match(result([proof]), /informado pelo motorista/);
  assert.doesNotMatch(result([proof]), /pagamento confirmado/i);
  for (const records of [[], [proof, proof], [{ ...proof, passenger_id: 'other' }], [{ ...proof, passenger_charge: 12.74 }]]) {
    assert.doesNotMatch(result(records), /pagamento confirmado|informado pelo motorista/i);
  }
  assert.match(result([{ ...proof, refunded_amount: 0.10 }]), /reembolso/);
  assert.match(get(history), /wallet:"Pagamento legado"/);
  assert.match(get(history), /Este resumo não comprova pagamento ou quitação/);
});

test('produção recebe apenas componentes, sem fixtures, capturas, APK nem números de exemplo', () => {
  assert.equal(overlay.size, edits.length);
  for (const { file, after } of edits.filter(item => item.create)) {
    assert.match(file, /^(?:components|lib|routes)\/[\w./-]+\.(?:tsx?|css)$/);
    assert.doesNotMatch(file, /test|fixture|browser|offline/i);
    assert.doesNotMatch(after, /APOIS_CORRIDAS_WORKSPACE|BHO1189_OFFLINE|@example\.|R\$\s*\d|data:image\/|["']fixture["']/i, file);
  }
  const profile = get('components/profile/PassengerProfile89.tsx');
  assert.match(profile, /passengerRating\(profile\?\.average_rating, profile\?\.total_ratings\)/);
  assert.match(profile, /<PassengerCompletedRideCount passengerId=\{profile\?\.id \?\? null\}/);
  assert.match(profile, /<PassengerProfilePhoto avatarSource=\{avatar\}/);
  for (const component of ['PassengerAccountDeletion', 'PassengerProfileRecovery', 'PassengerProfileEditor']) {
    assert.ok(profile.includes('<' + component), component);
  }
  const menu = evaluate('components/PassengerChrome89.tsx', {
    '@tanstack/react-router': { Link: 'a', useLocation: () => ({ pathname: '/pagamentos' }) },
  }).BottomNavigation();
  const actions = elements(menu, 'a');
  assert.deepEqual(actions.map(action => action.to), ['/inicio', '/corridas', '/pagamentos', '/notificacoes', '/perfil']);
  assert.deepEqual(actions.filter(action => action['aria-current'] === 'page').map(action => action.to), ['/pagamentos']);
});
