import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

function terminal() {
  const window = { LP: { ui: {}, data: {} }, addEventListener() {} };
  for (const file of ['core', 'market', 'indicators', 'paper', 'practice', 'portfolio', 'lab']) {
    const source = readFileSync(new URL('../apps/investment/js/' + file + '.js', import.meta.url), 'utf8');
    runInNewContext(source, { window }, { filename: file });
  }
  const store = new Map();
  window.LP.LS.get = (key, fallback) => structuredClone(store.get(key) ?? fallback);
  window.LP.LS.set = (key, value) => store.set(key, structuredClone(value));
  return { ...window.LP, paper: window.PAPER, indicators: window.IND };
}

const buy = { type: 'buy', sym: 'FPT', date: '2025-01-06', qty: 100, price: 30, acct: 'A' };

test('realised gains and remaining cost use the account that sold the shares', () => {
  const { portfolio } = terminal();
  const ledger = portfolio.ledger([
    { ...buy, fee: 3000 },
    { ...buy, acct: 'B', price: 60 },
    { ...buy, type: 'sell', date: '2025-01-10', price: 35, fee: 3500, tax: 3500 },
  ]);
  assert.equal(ledger.realized, 490000);
  assert.equal(ledger.pos.FPT.avg, 60);
  assert.equal(ledger.pos.FPT.qty, 100);
});

test('broker CSV rejects bad or incomplete rows and preserves explicit zero costs', () => {
  const { portfolio } = terminal();
  const csv = [
    'Date,Type,Symbol,Quantity,Price,Fee,Tax',
    '06/01/2025,Buy,FPT,100,30000,0,0',
    '06/01/2025,Buy,FPT,100,30,,',
    '31/02/2025,Buy,FPT,100,30,0,0',
    '06/01/2025,Buy',
    '06/01/2025,Sell,FPT,2.5,40,0,0',
    '06/01/2025,Sell,FPT,100,40,-1,0',
    '06/01/2025,Sell,FPT,100,40,0,0',
  ].join('\n');
  const { items, errors } = portfolio.parseCsv(csv);
  assert.equal(errors.length, 4);
  assert.equal(items[0].fee, 0);
  assert.equal(items[1].fee, 4500);
  assert.equal(items[2].tax, 0);
  portfolio.markDuplicates(items, [buy], 'B');
  assert.deepEqual(Array.from(items, i => i.dup), [false, true, false]);
  portfolio.markDuplicates(items, [buy], 'A');
  assert.deepEqual(Array.from(items, i => i.dup), [true, true, false]);
});

test('transfers do not create returns and same-day flows have no annualized rate', async () => {
  const { portfolio, data, mkt } = terminal();
  data.history = async () => [6, 7, 8].map(d => ({ time: mkt.vnSec('2025-01-0' + d, 10), close: 100 }));
  const series = await portfolio.series([
    { type: 'deposit', amount: 500000, date: '2025-01-06' },
    { type: 'deposit', amount: 200000, date: '2025-01-07' },
    { type: 'withdraw', amount: 100000, date: '2025-01-08' },
  ]);
  assert.equal(series.at(-1).twr, 100);
  assert.equal(portfolio.xirr([{ d: buy.date, v: -100 }, { d: buy.date, v: 100 }]), null);
});

test('first funded session includes its change in value and fees', async () => {
  const { portfolio, data, mkt } = terminal();
  data.history = async () => [{ time: mkt.vnSec(buy.date, 10), close: 31 }];
  const [p] = await portfolio.series([
    { type: 'deposit', amount: 5000000, date: buy.date },
    { ...buy, fee: 5000 },
  ]);
  assert.equal(p.nav, 5095000);
  assert.ok(Math.abs(p.twr - 101.9) < 1e-9);
});

test('replay resumes by date and rejects an incomplete historical span', () => {
  const { practice, mkt } = terminal();
  const bars = [6, 7, 8, 9].map(d => ({ time: mkt.vnSec('2025-01-0' + d, 10) }));
  const saved = { startIdx: 4, idx: 6, startDay: buy.date, day: '2025-01-08',
    trades: [{ i: 5, day: '2025-01-07' }], queued: { side: 'S', q: 100 } };
  const aligned = practice.alignReplay(saved, bars);
  assert.equal(aligned.idx, 2);
  assert.equal(aligned.trades[0].i, 1);
  assert.equal(aligned.queued.q, 100);
  assert.equal(saved.trades[0].i, 5);
  assert.equal(practice.alignReplay(saved, bars.slice(1)), null);
  assert.equal(practice.alignReplay(saved, [bars[0], bars[2]]), null);
  assert.equal(practice.alignReplay({ ...saved, trades: [{ i: 5, day: buy.date }] }, bars), null);
});

test('paper shares settle separately and cannot change real balances', () => {
  const { paper, portfolio, mkt, LS } = terminal();
  LS.set('portfolio', { tx: [buy] });
  const virtual = { initial: 5000000, orders: [], trades: [
    { sym: buy.sym, t: mkt.vnSec(buy.date, 10), side: 'B', q: 100, px: 20, fee: 3000 },
  ] };
  assert.equal(paper.ledger(virtual, mkt.vnSec('2025-01-07', 14)).pos.FPT.settled, 0);
  assert.equal(paper.ledger(virtual, mkt.vnSec('2025-01-08', 14)).pos.FPT.settled, 100);
  assert.equal(portfolio.ledger(portfolio.load().tx).pos.FPT.avg, 30);
});

test('replay cannot see future fills and enforces the settlement delay', () => {
  const { practice } = terminal();
  const bars = [10, 12, 13, 14].map(close => ({ close }));
  const s = { startIdx: 0, capital: 2e6, trades: [{ i: 1, side: 'B', q: 100, px: 12, fee: 1800, tax: 0 }] };
  assert.equal(practice.simulate(s, bars, 0).equity, 2e6);
  const result = practice.simulate(s, bars, 2);
  assert.equal(result.sellable(2), 0);
  assert.equal(result.sellable(3), 100);
  assert.equal(result.equity, 2098200);
});

test('probabilities must be explicitly specified, bounded and sum to 100', () => {
  const { lab } = terminal();
  for (const values of [[null, 50, 50], [-10, 60, 50], [30, 40, 40]]) {
    assert.equal(lab.validProbabilities(values.map(prob => ({ prob }))), false);
  }
  assert.ok(lab.validProbabilities([0, 100, 0].map(prob => ({ prob }))));
});

test('forecast cannot resolve on an incomplete bar or before enough trading sessions', async () => {
  const { lab, LS, mkt, data } = terminal();
  const bars = [6, 7, 9].map((d, i) => ({ time: mkt.vnSec('2025-01-0' + d, 9), close: 30 + i }));
  data.ensure = async () => bars;
  LS.set('forecasts', [{
    id: 'f', sym: 'FPT', day0: buy.date, close0: 30, horizon: '2025-01-08', horizonN: 2,
    scenarios: [28, 30, 32].map((target, i) => ({ target, prob: i === 2 ? 100 : 0 })),
  }]);
  mkt.now = () => mkt.vnSec('2025-01-09', 12);
  assert.equal(await lab.resolveDue(), false);
  mkt.now = () => mkt.vnSec('2025-01-09', 16);
  assert.equal(await lab.resolveDue(), true);
  assert.equal(lab.forecasts()[0].resolved.brier, 0);
  assert.equal(lab.forecasts()[0].resolved.day, '2025-01-09');
  assert.equal(await lab.resolveDue(), false);
});

test('backtest executes at next open, excludes open trades and applies costs', () => {
  const { lab } = terminal();
  const bars = [20, 10, 11, 12].map(open => ({ open, close: open, low: open }));
  const options = { capital: 1500000, fee: 0, tax: 0 };
  const sig = [1, -1, 0, 0];
  const open = lab.run(bars, sig, 0, 2, options);
  assert.equal(open.stats.n, 0);
  assert.equal(open.eq.at(-1), 1600000);
  assert.equal(lab.run(bars, sig, 0, 2, { ...options, tax: 0.01 }).trades[0].pnl, 100000);
  const result = lab.run(bars, sig, 0, 3, options);
  assert.equal(result.trades[0].entry, 10);
  assert.equal(result.trades[0].out, 3);
  assert.equal(result.trades[0].pnl, 200000);
  assert.equal(lab.run(bars, sig, 0, 3, { ...options, tax: 0.01 }).trades[0].pnl, 188000);
});

test('historical signals do not change when later bars are appended', () => {
  const { lab, indicators } = terminal();
  const bars = Array.from({ length: 400 }, (_, i) => {
    const close = 100 + Math.sin(i / 8) * 10;
    return { high: close + 1, low: close - 1, close };
  });
  assert.equal(indicators.sma([1, 2, 3, 4], 3)[3], 3);
  for (const [name, spec] of Object.entries(lab.STRATS)) {
    const params = Object.fromEntries(spec.p.map(([key, , v]) => [key, v]));
    assert.deepEqual(lab.signals(bars, name, params).slice(0, 250),
      lab.signals(bars.slice(0, 250), name, params));
  }
});
