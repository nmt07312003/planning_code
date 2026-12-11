import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { once } from 'node:events';

test('savings persist across restart and survive goal deletion; nbtea migration keeps its ID', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'planner-finance-test-'));
  await writeFile(join(directory, 'hoat-dong.json'), JSON.stringify([{ id: 'old-tea', name: 'nbteaa', icon: '🍜', scope: 'ca-nhan' }]));
  let child;
  async function start() {
    child = spawn(process.execPath, [resolve('apps/finance/server.mjs')], { env: { ...process.env, PORT: '46126', HOST: '127.0.0.1', DATA_DIR: directory }, stdio: ['ignore', 'pipe', 'pipe'] });
    await Promise.race([once(child.stdout, 'data'), once(child, 'exit').then(() => { throw new Error('Finance service exited'); }), new Promise((_, reject) => { const timeout = setTimeout(() => reject(new Error('Finance service timeout')), 8000); timeout.unref(); })]);
  }
  async function stop() { if (child && child.exitCode === null) { const ended = once(child, 'exit'); child.kill(); await ended; } }
  async function api(method, path, body) {
    const res = await fetch(`http://127.0.0.1:46126/api/${path}`, { method, headers: { 'Content-Type': 'application/json', Origin: 'http://127.0.0.1:46126' }, body: body ? JSON.stringify(body) : undefined });
    assert.ok(res.ok, `${method} ${path}: ${res.status}`);
    return res.json();
  }
  try {
    await start();
    const tea = (await api('GET', 'hoat-dong')).find(x => x.name === 'nbtea');
    assert.equal(tea.id, 'old-tea'); assert.equal(tea.icon, '🍵');
    const goal = await api('POST', 'muc-tieu', { name: 'Fixture trip', target: 5000000 });
    const deposit = await api('POST', 'gop-tiet-kiem', { date: '2026-12-11', amount: 300000, goalId: goal.id });
    await api('POST', 'muc-tieu-thang', { month: '2026-12', amount: 1000000 });
    await api('DELETE', `muc-tieu/${goal.id}`);
    const budget = await api('POST', 'ngan-sach-thang', { month: '2026-12', categoryKey: 'all', name: 'Tất cả chi tiêu', amount: 1000000 });
    await api('PUT', `ngan-sach-thang/${budget.id}`, { amount: 2000000 });
    await api('POST', 'ngan-sach-thang', { month: '2026-12', categoryKey: 'scope:ca-nhan', name: 'Cá nhân', amount: 1500000 });
    await api('POST', 'ngan-sach-thang', { month: '2026-12', categoryKey: 'scope:gia-dinh', name: 'Thiết yếu', amount: 3000000 });
    const duplicateGroup = await fetch('http://127.0.0.1:46126/api/ngan-sach-thang', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month: '2026-12', categoryKey: 'scope:ca-nhan', name: 'Cá nhân', amount: 900000 }) });
    assert.equal(duplicateGroup.status, 409);
    const invalidGroup = await fetch('http://127.0.0.1:46126/api/ngan-sach-thang', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month: '2026-12', categoryKey: 'scope:unknown', name: 'Invalid', amount: 900000 }) });
    assert.equal(invalidGroup.status, 400);
    const noSpend = await api('POST', 'ngay-khong-chi', { date: '2020-01-02' });
    assert.ok(noSpend.id);
    await api('POST', 'chi', { date: '2020-01-02', name: 'Fixture pending expense', amount: 0 });
    assert.equal((await api('GET', 'ngay-khong-chi')).length, 0);
    const invalid = await fetch('http://127.0.0.1:46126/api/ngay-khong-chi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date: '2026-02-30' }) });
    assert.equal(invalid.status, 400);
    await stop(); await start();
    const deposits = await api('GET', 'gop-tiet-kiem');
    assert.equal(deposits.length, 1); assert.equal(deposits[0].id, deposit.id); assert.equal(deposits[0].amount, 300000); assert.equal(deposits[0].goalId, null);
    assert.equal((await api('GET', 'muc-tieu-thang'))[0].amount, 1000000);
    assert.equal((await api('GET', 'ngan-sach-thang'))[0].amount, 2000000);
    const savedBudgets = await api('GET', 'ngan-sach-thang');
    assert.equal(savedBudgets.find(b => b.categoryKey === 'scope:ca-nhan').amount, 1500000);
    assert.equal(savedBudgets.find(b => b.categoryKey === 'scope:gia-dinh').amount, 3000000);
    assert.equal((await api('GET', 'hoat-dong')).filter(x => x.name === 'nbtea').length, 1);
  } finally { await stop(); }
});
