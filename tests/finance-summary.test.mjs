import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ledgerSummary } from '../apps/finance/public/ledger-summary.mjs';

const data = {
  incomes: [{ month: '2026-01', amount: 1000 }, { month: '2026-03', amount: 500 }],
  personal: [{ date: '2026-01-02', amount: 100 }],
  family: [{ date: '2026-01-03', amount: 200 }],
  big: [{ date: '2026-03-02', amount: 50 }],
  deposits: [{ date: '2026-01-04', amount: 250, goalId: 'trip' }, { date: '2026-03-03', amount: 100, goalId: null }],
};
test('all-time totals include all expenses and savings once, with empty months carried forward', () => {
  const { rows, totals } = ledgerSummary(data);
  assert.deepEqual(totals, { income: 1500, expense: 350, savings: 350 });
  assert.deepEqual(rows.map(r => r.month), ['2026-01', '2026-02', '2026-03']);
  assert.deepEqual(rows[1].cumulative, { income: 1000, expense: 300, savings: 250 });
  assert.equal(rows[1].savings, 0);
});
test('date filtering recalculates cumulative values from the chosen start month', () => {
  assert.deepEqual(ledgerSummary(data, '2026-02', '2026-03').totals, { income: 500, expense: 50, savings: 100 });
});
test('surplus income is not treated as a savings deposit', () => {
  assert.equal(ledgerSummary({ incomes: data.incomes }).totals.savings, 0);
});
test('no records yields zeros, invalid dates and money are excluded', () => {
  assert.deepEqual(ledgerSummary({}).totals, { income: 0, expense: 0, savings: 0 });
  assert.equal(ledgerSummary({ incomes: [{ month: '2026-99', amount: 5 }, { month: '2026-01', amount: -5 }] }).rows.length, 0);
});
