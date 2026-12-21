// Browser QA only. Never copied to src or bundled in the app. Run on a new
// Playwright context with serviceWorkers:'block', before creating any pages.
import assert from 'node:assert/strict';

const id = n => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000089`;
const accountId = id(1), passengerId = id(2);
const name = 'Marina Teste', email = 'marina@example.test';
const user = { id: accountId, email, role: 'authenticated', aud: 'authenticated',
  app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {} };

// An inert, deliberately unsigned fixture. The UI parses the middle segment
// for account/session correlation; the fixture has no authority on any server.
function sessionFixture(apiOrigin) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: `${apiOrigin}/auth/v1`, sub: accountId, role: user.role,
    session_id: id(3), exp: now + 3600, iat: now, is_anonymous: false };
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return { user, access_token: `offline.${body}.not-a-signature`, refresh_token: 'offline-only',
    token_type: 'bearer', expires_in: 3600, expires_at: claims.exp };
}

function fixtures(empty, rideCount) {
  const timestamp = (i, minutes = 0) => new Date(Date.UTC(2026, 11, 20 - i, 15, minutes)).toISOString();
  const destinations = ['Praça Central', 'Estação de ônibus', 'Mercado Municipal', 'Parque da Cidade'];
  const completed = Array.from({ length: empty ? 0 : rideCount }, (_, i) => ({
    id: id(100 + i), passenger_id: passengerId, status: 'finalizada', category: 'carros',
    created_at: timestamp(i), started_at: timestamp(i, 2), completed_at: timestamp(i, 14),
    origin_name: `Rua das Flores, ${100 + i}`, destination_name: destinations[i % destinations.length],
    payment_method: i === 11 ? 'wallet' : i % 2 ? 'cash' : 'pix_direct_apois',
    final_price: 18.5 + i, estimated_price: 18.5 + i, distance_km: 4.5, duration_min: 12,
    driver_name: 'Condutor Teste', cancellation_fee: null, cancellation_reason: null,
  }));
  const cancelled = empty ? [] : [{ id: id(300), passenger_id: passengerId, status: 'cancelada_passageiro',
    category: 'carros', created_at: timestamp(1, 45), origin_name: 'Rua das Flores, 42',
    destination_name: 'Praça Central', payment_method: 'cash', final_price: null,
    cancellation_fee: 4.5, cancellation_reason: 'Cancelamento após o prazo' }];
  return {
    users: [{ id: passengerId, auth_user_id: accountId, name, email, avatar_url: null, deleted_at: null,
      average_rating: empty ? null : 4.8, total_ratings: empty ? 0 : 10, completed_rides: completed.length }],
    notifications: empty ? [] : [{ id: id(4), user_id: passengerId, title: 'Viagem concluída',
      body: 'O resumo está disponível em Corridas.', data: {}, read_at: null, created_at: timestamp(0, 14) }],
    ride_categories: [{ id: id(5), code: 'carros', name: 'Carro', sort_order: 1, is_active: true }],
    rides: [...completed, ...cancelled].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    cancellation_fees: cancelled.map(r => ({ id: id(6), ride_id: r.id, passenger_id: passengerId,
      amount: r.cancellation_fee, status: 'pending', reason: r.cancellation_reason, created_at: r.created_at })),
    // Two examples with evidence; other rides deliberately have no proof.
    ride_settlements: completed.slice(0, 2).map(r => ({ ride_id: r.id, passenger_id: passengerId,
      currency: 'BRL', passenger_charge: r.final_price, payment_method: r.payment_method,
      status: 'settled', settled_at: r.completed_at, payment_provider: null, provider_payment_id: null,
      payment_status: r.payment_method === 'cash' ? 'cash_confirmed' : 'confirmed',
      cash_amount: r.payment_method === 'cash' ? r.final_price : 0, wallet_amount: 0, refunded_amount: 0 })),
    ride_pix_payments: [], ride_ratings: [], passenger_wallets: [], passenger_support_tickets: [],
  };
}

function selectRows(rows, query) {
  return rows.filter(row => {
    for (const [key, filter] of query) {
      if (['select', 'limit', 'offset', 'order'].includes(key)) continue;
      if (filter.startsWith('eq.') && String(row[key]) === filter.slice(3)) continue;
      if (filter === 'is.null' && row[key] === null) continue;
      if (filter.startsWith('in.(') && filter.slice(4, -1).split(',').includes(row[key])) continue;
      return false;
    }
    return true;
  });
}

export async function offline89(context, origin, { pix = true, empty = false, signedIn = true, rideCount = 12 } = {}) {
  const local = new URL(origin);
  assert.ok(['127.0.0.1', '[::1]', 'localhost'].includes(local.hostname) && local.protocol === 'http:');
  assert.equal(context.pages().length, 0, 'Install routing on a fresh browser context');
  const calls = [], blocked = [];
  assert.ok(Number.isInteger(rideCount) && rideCount > 0 && rideCount < 100);
  const db = fixtures(empty, rideCount);
  const faults = new Set();
  let loggedIn = false, api = null, photoPath = null;
  // Never connect Playwright's WebSocket peer to a remote server. The app can
  // still load via HTTP, but these tests do not validate Realtime delivery.
  await context.routeWebSocket('**/*', () => {});
  await context.route('**/*', async route => {
    const request = route.request();
    const { origin: target, pathname: path, searchParams: query } = new URL(request.url());
    const method = request.method();
    const deny = () => {
      blocked.push(`${method} ${path.split('/').slice(0, 5).join('/')}`);
      return route.abort('blockedbyclient');
    };
    if (target === local.origin) {
      if (!['GET', 'HEAD'].includes(method)) return deny();
      // The loopback server serves only static files and never redirects. Let
      // Chromium own its favicon fetch, including cancellation during teardown.
      return route.continue();
    }
    // The home map may start its first range request before the user taps a tab.
    // Simulate service unavailability; never forward a tile call or invent a map.
    if (target === 'https://cartografia.apoisbrasil.com.br' && path === '/maps/v1/nordeste.pmtiles' &&
        (method === 'GET' || method === 'HEAD')) {
      calls.push('OFFLINE /maps/v1/nordeste.pmtiles');
      return route.fulfill({ status: 503, headers: { 'access-control-allow-origin': local.origin, 'cache-control': 'no-store' } });
    }
    if (!/^\/(auth|rest|storage)\/v1\//.test(path) || (api && target !== api)) return deny();
    const headers = {
      'access-control-allow-origin': local.origin, 'access-control-allow-headers': 'authorization, *',
      'access-control-allow-methods': 'GET,HEAD,OPTIONS,POST,PATCH',
      'access-control-expose-headers': 'Content-Range', 'cache-control': 'no-store',
    };
    const json = (value, status = 200) => route.fulfill({ status, headers, json: value });
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
    calls.push(`${method} ${path}`);
    if (method === 'POST' && path === '/auth/v1/token' && query.get('grant_type') === 'password') {
      if (!signedIn) return json({ message: 'Invalid login credentials' }, 400);
      api = target;
      loggedIn = true;
      return json(sessionFixture(target));
    }
    if (!loggedIn) return json({ message: 'Sign in required' }, 401);
    if (path === '/auth/v1/user' && method === 'GET') return json(user);
    if (path === '/auth/v1/logout' && method === 'POST') {
      loggedIn = false;
      return route.fulfill({ status: 204, headers });
    }
    if (path === '/rest/v1/rpc/get_passenger_payment_methods') {
      return json([{ id: id(7), code: 'cash', is_active: true, enabled: true, requires_balance: false }]);
    }
    if (path === '/rest/v1/rpc/apois_ride_pix_enabled_v1') return json(pix);

    const bucket = '/storage/v1/object/profile-photos/';
    if (method === 'POST' && path.startsWith(bucket + accountId + '/')) {
      photoPath = path.slice(bucket.length);
      return json({ Id: id(8), Key: 'profile-photos/' + photoPath });
    }
    if (method === 'POST' && photoPath && path === '/storage/v1/object/sign/profile-photos/' + photoPath) {
      return json({ signedURL: '/object/sign/profile-photos/' + photoPath });
    }
    if (method === 'GET' && photoPath && path === '/storage/v1/object/sign/profile-photos/' + photoPath) {
      // Represent a simulated object without reading or persisting uploaded bytes.
      return route.fulfill({ status: 200, headers, contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#ffe2e4"/><circle cx="40" cy="29" r="14" fill="#e51b23"/><circle cx="40" cy="79" r="30" fill="#e51b23"/></svg>' });
    }
    const table = /^\/rest\/v1\/(\w+)$/.exec(path)?.[1];
    if (!Object.hasOwn(db, table)) return deny();
    if (method === 'GET' && faults.has(table)) return json({ message: 'Offline QA: unavailable' }, 403);
    // Check the client sent the correct owner. This is not a database RLS test.
    const ownerColumn = { users: 'auth_user_id', notifications: 'user_id', ride_ratings: 'rater_user_id' }[table] ?? 'passenger_id';
    if (table !== 'ride_categories' && query.get(ownerColumn) !== `eq.${table === 'users' ? accountId : passengerId}`) {
      return json({ code: '42501', message: 'Expected own account filter' }, 403);
    }
    const rows = selectRows(db[table], query);
    if (method === 'PATCH' && table === 'users' && photoPath && rows.length === 1 && query.get('id') === `eq.${passengerId}`) {
      assert.deepEqual(request.postDataJSON(), { avatar_url: photoPath });
      db.users[0].avatar_url = photoPath;
      return json([{ id: passengerId }]);
    }
    if (method === 'PATCH' && table === 'notifications' && query.get('read_at') === 'is.null') {
      for (const row of rows) row.read_at = new Date().toISOString();
      return route.fulfill({ status: 204, headers });
    }
    if (!['GET', 'HEAD'].includes(method)) return deny();
    const offset = Number(query.get('offset') ?? 0), limit = Number(query.get('limit') ?? rows.length);
    const page = rows.slice(offset, offset + limit);
    const range = page.length ? `${offset}-${offset + page.length - 1}` : '*';
    headers['content-range'] = `${range}/${rows.length}`;
    if (method === 'HEAD') return route.fulfill({ status: 200, headers });
    const columns = query.get('select');
    return json(!columns || columns === '*' ? page : page.map(row =>
      Object.fromEntries(columns.split(',').map(k => [k, row[k] ?? null]))));
  });
  async function login(page, entry = '/index.html') {
    const url = new URL(entry, local);
    assert.equal(url.origin, local.origin);
    url.hash = '/login';
    await page.goto(url.href);
    await page.locator('#login-email').fill(email);
    await page.locator('#login-password').fill('offline-test-only');
    await page.locator('form button[type=submit]').click();
    if (signedIn) {
      await page.waitForURL('**#/inicio');
      await page.locator('nav').first().waitFor();
    } else await page.getByText('E-mail ou senha incorretos.').first().waitFor();
  }
  return { login, calls, blocked, name, email, passengerId, accountId, faults,
    setPix(value) { assert.equal(typeof value, 'boolean'); pix = value; } };
}
