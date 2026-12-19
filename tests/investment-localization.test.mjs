import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const window = { LP: {}, addEventListener() {} };
for (const file of ['core', 'market']) {
  const source = readFileSync(new URL(`../apps/investment/js/${file}.js`, import.meta.url), 'utf8');
  runInNewContext(source, { window }, { filename: file });
}
const { F, mkt } = window.LP;

test('sector display names leave stored filter and alert keys intact', () => {
  const bank = mkt.UNIVERSE.find((stock) => stock.sym === 'VCB');
  assert.equal(bank.sector, 'Ngân hàng');
  assert.equal(mkt.sectorLabel(bank.sector), 'Banking');
  assert.equal(mkt.sectorLabel('custom'), 'custom');
  for (const { sector } of mkt.UNIVERSE) {
    assert.doesNotMatch(mkt.sectorLabel(sector), /[^\x00-\x7F]/);
  }
});

test('English market labels preserve Vietnamese trading hours and price units', () => {
  const weekend = mkt.sessionStatus(mkt.vnSec('2026-12-19', 10, 0));
  assert.equal(weekend.label, 'Closed for the weekend');
  assert.equal(weekend.live, false);
  assert.equal(mkt.sessionStatus(mkt.vnSec('2026-12-18', 10, 0)).live, true);
  assert.equal(F.n(1643.33, 2), '1,643.33');
  assert.equal(F.vk(486430000), '486.43 M');
  assert.equal(F.vnd(1500000), '1,500,000 ₫');
});
