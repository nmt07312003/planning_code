import { test } from 'node:test';
import assert from 'node:assert/strict';
import { budgetProgress, financialInsights, monthlyTrend, spendingCalendar, validDate, weekBounds, weeklyReport } from '../apps/finance/public/finance-analysis.mjs';
const data = {
  templates: [{ id: 'shop', name: 'Mua sắm', scope: 'ca-nhan', icon: '👕' }],
  personal: [
    { id: 'old1', date: '2026-11-01', name: 'Mua sắm', activityId: 'shop', amount: 200 },
    { id: 'old2', date: '2026-11-10', name: 'Mua sắm', activityId: 'shop', amount: 300 },
    { id: 'old3', date: '2026-11-20', name: 'Mua sắm', activityId: 'shop', amount: 900 },
    { id: 'a', date: '2026-12-01', name: 'Mua sắm', activityId: 'shop', amount: 100 },
    { id: 'b', date: '2026-12-05', name: 'Mua sắm', activityId: 'shop', amount: 200 },
    { id: 'c', date: '2026-12-06', name: 'Mua sắm', activityId: 'shop', amount: 300 },
    { id: 'pending', date: '2026-12-11', name: 'Ăn sáng', amount: 0 },
  ],
  family: [{ id: 'f', date: '2026-12-03', name: 'Đi chợ', amount: 100 }],
  big: [{ id: 'big', date: '2026-12-10', name: 'Học', category: 'hoc', amount: 400 }],
  incomes: [{ month: '2026-12', amount: 2000 }],
  monthlyBudgets: [{ id: 'budget', month: '2026-12', categoryKey: 'ca-nhan:t:shop', name: 'Shopping', amount: 500 }],
  noSpendDays: [{ id: 'n', date: '2026-12-02' }, { id: 'conflict', date: '2026-12-03' }],
};
test('calendar handles weekday alignment, pending money, explicit zero days and future dates', () => {
  const c = spendingCalendar(data, '2026-12', '2026-12-11');
  assert.equal(c.offset, 1); assert.equal(c.days.length, 31); assert.equal(c.total, 1100);
  assert.equal(c.days[0].status, 'low'); assert.equal(c.days[1].status, 'no-spend');
  assert.equal(c.days[2].status, 'low'); assert.equal(c.days[3].status, 'unrecorded');
  assert.equal(c.days[10].status, 'pending'); assert.equal(c.days[11].future, true); assert.equal(c.days[11].canConfirm, false);
  assert.equal(spendingCalendar(data, '2026-12', '2026-12-11', 'ca-nhan').days[2].canConfirm, false);
});
test('leap days and Monday boundaries do not depend on machine timezone', () => {
  assert.equal(validDate('2024-02-29'), true); assert.equal(validDate('2026-02-29'), false);
  assert.equal(spendingCalendar({}, '2024-02', '2024-02-29').days.length, 29);
  assert.deepEqual(weekBounds('2026-12-06'), { from: '2026-11-30', to: '2026-12-06' });
});
test('weekly sums include all kinds once and average is explicitly over seven days', () => {
  const r = weeklyReport(data, '2026-12-06');
  assert.equal(r.total, 700); assert.equal(r.average, 100); assert.equal(r.peak.date, '2026-12-06');
});
test('monthly trend leaves absent records null instead of drawing invented zero income', () => {
  const r = monthlyTrend(data, '2026-12', 6);
  assert.equal(r.length, 6); assert.equal(r[0].month, '2026-07'); assert.equal(r[0].expense, null);
  assert.equal(r[4].expense, 1400); assert.equal(r[4].income, null); assert.equal(r[5].income, 2000);
});
test('budget matching uses stable activity IDs even after template deletion', () => {
  assert.equal(budgetProgress(data, '2026-12', '2026-12-11')[0].remaining, -100);
  assert.equal(budgetProgress({ ...data, templates: [] }, '2026-12', '2026-12-11')[0].spent, 600);
});
test('current-month comparison is aligned to elapsed days and never calls surplus savings', () => {
  const facts = financialInsights(data, '2026-12-11', '2026-12-11');
  const compare = facts.find(f => f.change !== undefined);
  assert.equal(compare.change, 120); assert.equal(compare.comparison.to, '2026-11-11');
  assert.equal(facts.find(f => f.remaining !== undefined).remaining, 900);
  assert.equal(facts.find(f => f.budget).budget.remaining, -100);
  assert.ok(facts.some(f => f.title.includes('chưa điền')));
});
test('weekend share uses only actual recorded expenses in the selected week', () => {
  const fact = financialInsights(data, '2026-12-06', '2026-12-11').find(f => f.share !== undefined);
  assert.equal(fact.share, 5 / 7);
});
test('missing baselines and zero income never manufacture percentages', () => {
  const facts = financialInsights({}, '2026-12-11', '2026-12-11');
  assert.ok(!facts.some(f => f.change !== undefined || f.remaining !== undefined));
  assert.ok(facts.some(f => f.title.includes('Chưa đủ')));
  assert.equal(financialInsights(data, '2027-01-01', '2026-12-11').length, 1);
});
