import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';

// node driver-menu93-data.test.mjs <raiz do módulo Motorista com TypeScript>
const ts = createRequire(resolve(process.argv[2], 'package.json'))('typescript');
const source = readFileSync(new URL('./driver-menu93-data.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
});

const driver = 'driver-a';
const now = new Date(2026, 11, 31, 22, 40);
const payment = {
  ok: true, driver_id: driver,
  period: { settled_earnings_cents: 3575 },
  kpis: { today_cents: 900 },
};

function setup(rides = { count: 2 }, dashboard = { data: payment }) {
  const calls = [];
  const chain = {};
  for (const name of ['from', 'select', 'eq', 'gte', 'lt']) {
    chain[name] = (...args) => {
      calls.push([name, ...args]);
      if (name !== 'lt') return chain;
      if (rides instanceof Error) throw rides;
      return rides;
    };
  }
  chain.rpc = async (...args) => {
    calls.push(['rpc', ...args]);
    if (dashboard instanceof Error) throw dashboard;
    return dashboard;
  };
  const api = {};
  new Function('exports', 'require', outputText)(api, name => {
    assert.equal(name, '@/integrations/supabase/client');
    return { supabase: chain };
  });
  return { ...api, calls };
}

test('contagem exata sem baixar corridas; ganhos do dia local, não do KPI UTC, na virada do ano', async () => {
  const { loadDriverMenuToday, calls } = setup();
  const timestamp = now.getTime();
  assert.deepEqual(await loadDriverMenuToday(driver, now), { rides: 2, earningsCents: 3575 });
  assert.equal(now.getTime(), timestamp);
  const from = new Date(2026, 11, 31).toISOString();
  const to = new Date(2026, 11, 31, 23, 59, 59).toISOString().replace('.000Z', '.999999Z');
  assert.deepEqual(calls, [
    ['from', 'rides'], ['select', 'id', { count: 'exact', head: true }],
    ['eq', 'driver_id', driver], ['eq', 'status', 'finalizada'],
    ['gte', 'completed_at', from], ['lt', 'completed_at', new Date(2027, 0, 1).toISOString()],
    ['rpc', 'get_driver_financial_dashboard', { _from: from, _to: to }],
  ]);
});

test('não consulta sem motorista ou com data inválida', async () => {
  const { loadDriverMenuToday, calls } = setup();
  const missing = { rides: null, earningsCents: null };
  assert.deepEqual(await loadDriverMenuToday('  ', now), missing);
  assert.deepEqual(await loadDriverMenuToday(driver, new Date(NaN)), missing);
  assert.deepEqual(calls, []);
});

test('zeros confirmados são preservados; ausências, erros e outras contas não viram ganhos', async () => {
  const cents = value => ({ data: { ...payment, period: { settled_earnings_cents: value } } });
  assert.deepEqual(await setup({ count: 0 }, cents(0)).loadDriverMenuToday(driver, now), { rides: 0, earningsCents: 0 });
  for (const response of [
    new Error('offline'), { data: payment, error: {} }, { data: null },
    { data: { ...payment, driver_id: 'driver-b' } }, { data: { ...payment, ok: false } },
    { data: { ...payment, period: null } }, { data: { ...payment, period: {} } },
    ...[null, '', ' ', false, 5.5, -10, Infinity, Number.MAX_SAFE_INTEGER + 1].map(cents),
  ]) {
    assert.deepEqual(await setup(undefined, response).loadDriverMenuToday(driver, now), { rides: 2, earningsCents: null });
  }
});

test('contagem indisponível não oculta os ganhos confirmados', async () => {
  for (const response of [new Error('offline'), { count: 0, error: {} }, {}, { count: null }, { count: -1 }, { count: 1.2 }]) {
    assert.deepEqual(await setup(response).loadDriverMenuToday(driver, now), { rides: null, earningsCents: 3575 });
  }
});

test('avaliação requer nota válida e avaliações reais; aceita a média usada no Perfil', () => {
  const { driverMenuRating: rating } = setup();
  assert.deepEqual(rating(null), { rating: null, count: null });
  assert.deepEqual(rating({ rating: 5 }), { rating: null, count: null });
  assert.deepEqual(rating({ rating: 5, total_ratings: 0 }), { rating: null, count: 0 });
  assert.deepEqual(rating({ rating: '4.85', total_ratings: 12 }), { rating: 4.85, count: 12 });
  assert.deepEqual(rating({ average_rating: 4.5, rating: 5, total_ratings: 2 }), { rating: 4.5, count: 2 });
  for (const n of [false, '', ' ', '4,2', null, -1, 0, NaN, 5.2]) {
    assert.deepEqual(rating({ rating: n, total_ratings: 1 }), { rating: null, count: 1 });
  }
});
