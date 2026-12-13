import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { once } from 'node:events';
import { budgetProgress, monthlyTrend, spendingCalendar, weeklyReport } from '../apps/finance/public/finance-analysis.mjs';
import { ledgerSummary } from '../apps/finance/public/ledger-summary.mjs';

test('expense edits, month moves and deletes reconcile across budgets, calendar and reports after restart', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'planner-finance-flow-'));
  let child;
  async function start() {
    child = spawn(process.execPath, [resolve('apps/finance/server.mjs')], { env: { ...process.env, PORT: '46127', HOST: '127.0.0.1', DATA_DIR: directory }, stdio: ['ignore', 'pipe', 'pipe'] });
    await Promise.race([once(child.stdout, 'data'), once(child, 'exit').then(() => { throw new Error('Finance service exited'); }), new Promise((_, reject) => { const timeout = setTimeout(() => reject(new Error('Finance service timeout')), 8000); timeout.unref(); })]);
  }
  async function stop() { if (child && child.exitCode === null) { const ended = once(child, 'exit'); child.kill(); await ended; } }
  async function api(method, path, body, status = 200) {
    const res = await fetch(`http://127.0.0.1:46127/api/${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    assert.equal(res.status, status, `${method} ${path}`);
    return res.json();
  }
  const create = (path, body) => api('POST', path, body, 201);
  async function snapshot() {
    const map = { templates: 'hoat-dong', personal: 'chi', family: 'chi-gia-dinh', big: 'chi-lon', incomes: 'thu', deposits: 'gop-tiet-kiem', monthlyBudgets: 'ngan-sach-thang', noSpendDays: 'ngay-khong-chi' };
    return Object.fromEntries(await Promise.all(Object.entries(map).map(async ([key, path]) => [key, await api('GET', path)])));
  }
  try {
    await start();
    const template = await create('hoat-dong', { name: 'Hoạt động thử', scope: 'ca-nhan' });
    for (const categoryKey of ['all', 'scope:ca-nhan', 'scope:gia-dinh', `ca-nhan:t:${template.id}`]) await create('ngan-sach-thang', { month: '2026-12', categoryKey, name: categoryKey, amount: 1000000 });
    const personal = await create('chi', { date: '2026-12-07', name: template.name, activityId: template.id, amount: 100000 });
    await create('chi-gia-dinh', { date: '2026-12-08', name: 'Thiết yếu thử', amount: 200000 });
    await create('chi-lon', { date: '2026-12-09', category: 'hoc', name: 'Học thử', amount: 300000 });
    const pending = await create('chi', { date: '2026-12-10', name: 'Chưa điền', amount: 0 });
    await create('thu', { month: '2026-12', name: 'Thu thử', amount: 2000000 });
    await create('gop-tiet-kiem', { date: '2026-12-10', amount: 400000 });
    let data = await snapshot();
    assert.deepEqual(ledgerSummary(data).totals, { income: 2000000, expense: 600000, savings: 400000 });
    assert.equal(weeklyReport(data, '2026-12-13').total, 600000);
    assert.equal(spendingCalendar(data, '2026-12', '2026-12-13').total, 600000);
    assert.equal(budgetProgress(data, '2026-12', '2026-12-13').find(b => b.categoryKey === 'scope:ca-nhan').pending, 1);
    await api('PUT', `chi/${personal.id}`, { name: 'Đổi tên thử', amount: 150000 });
    await api('PUT', `hoat-dong/${template.id}`, { name: 'Tên mới' });
    data = await snapshot();
    assert.equal(budgetProgress(data, '2026-12', '2026-12-13').find(b => b.categoryKey === `ca-nhan:t:${template.id}`).spent, 150000);
    await api('PUT', `chi/${personal.id}`, { date: '2027-01-01' });
    await api('DELETE', `chi/${pending.id}`);
    // Invalid writes cannot change stored money or create an impossible date.
    await api('PUT', `chi/${personal.id}`, { amount: -1 }, 400);
    await api('POST', 'chi', { date: '2026-02-30', name: 'Invalid', amount: 999 }, 400);
    // Rapid additions must survive the queued file writes and a real restart.
    await Promise.all(Array.from({ length: 5 }, (_, i) => create('chi', { date: '2026-12-11', name: `Thử ${i}`, amount: 1000 })));
    await stop(); await start();
    data = await snapshot();
    assert.equal(data.personal.find(x => x.id === personal.id).amount, 150000);
    assert.equal(weeklyReport(data, '2026-12-13').total, 505000);
    assert.equal(spendingCalendar(data, '2026-12', '2026-12-13').total, 505000);
    assert.equal(budgetProgress(data, '2026-12', '2026-12-13').find(b => b.categoryKey === 'all').spent, 505000);
    assert.equal(budgetProgress(data, '2026-12', '2026-12-13').find(b => b.categoryKey === 'scope:ca-nhan').spent, 5000);
    assert.equal(monthlyTrend(data, '2027-01', 3).at(-1).expense, 150000);
    assert.deepEqual(ledgerSummary(data).totals, { income: 2000000, expense: 655000, savings: 400000 });
    await api('DELETE', `chi/${personal.id}`);
    assert.deepEqual(ledgerSummary(await snapshot()).totals, { income: 2000000, expense: 505000, savings: 400000 });
  } finally { await stop(); }
});
