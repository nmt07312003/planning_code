/* V4 · Real portfolio: trades executed at your broker, cash in/out, dividends, fees – recorded by you.
   - Event-sourced like Paper trading: only transactions are stored; holdings, cash, cost and P&L are derived.
   - Weighted-average cost including buy fees; stock dividends add shares at zero cost.
   - Performance: time-weighted return (deposits/withdrawals neutralised) vs VN-Index, and money-weighted return (XIRR).
   - Strictly separate from virtual (paper/replay) money. Nothing here ever sends an order anywhere.
   - Finance link: transfers to the broker are not spending; dividends are income – the reconciliation
     shows what is (not) recorded in Finance and flags likely double counting. */
(function () {
  const LP = window.LP, D = LP.data, M = LP.mkt, F = LP.F, U = LP.ui, esc = LP.esc, cls = LP.cls, LS = LP.LS;
  const $ = U.$, FEE = 0.0015, TAX = 0.001, DIV_TAX = 0.05;
  const tile = (l, v, s = '') => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
  const today = () => M.dayKey(M.now());
  const num = v => { const x = parseFloat(String(v).replace(/,/g, '')); return Number.isFinite(x) ? x : null; };
  const TYPES = { deposit: 'Deposit', withdraw: 'Withdrawal', buy: 'Buy', sell: 'Sell', cash_div: 'Cash dividend', stock_div: 'Stock dividend / bonus', fee: 'Account fee', interest: 'Interest' };
  const RANK = { deposit: 0, interest: 1, cash_div: 2, stock_div: 3, buy: 4, sell: 5, fee: 6, withdraw: 7 };
  const CASH_TYPES = new Set(['deposit', 'withdraw', 'cash_div', 'fee', 'interest']);

  const P = {
    load() { const p = LS.get('portfolio', null); return p && Array.isArray(p.tx) ? p : { accounts: [{ id: 'a1', name: 'My brokerage account', broker: '' }], active: 'all', tx: [] }; },
    save(p) { LS.set('portfolio', p); }
  };
  const inScope = (p, t) => p.active === 'all' || !p.active || t.acct === p.active;
  const sorted = tx => tx.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (RANK[a.type] - RANK[b.type]) || (a.createdAt || 0) - (b.createdAt || 0));

  // ---------- Ledger ----------
  function ledger(txs, upto) {
    let cash = 0, deposits = 0, withdrawals = 0, realized = 0, divs = 0, fees = 0, interest = 0; // Compute cost basis per brokerage account before consolidating holdings.
    const positions = new Map(), pos = {}, closed = [], warn = [];
    const position = t => {
      const key = JSON.stringify([t.acct, t.sym]);
      if (!positions.has(key)) positions.set(key, { sym: t.sym, qty: 0, cost: 0 });
      return positions.get(key);
    };
    for (const t of sorted(txs)) {
      if (upto && t.date > upto) break;
      if (t.type === 'deposit') { cash += t.amount; deposits += t.amount; }
      else if (t.type === 'withdraw') { cash -= t.amount; withdrawals += t.amount; }
      else if (t.type === 'interest') { cash += t.amount; interest += t.amount; }
      else if (t.type === 'fee') { cash -= t.amount; fees += t.amount; }
      else if (t.type === 'cash_div') { cash += t.amount; divs += t.amount; }
      else if (t.type === 'stock_div') { const p = position(t); p.qty += t.qty; }
      else if (t.type === 'buy') {
        const v = t.price * t.qty * 1000, p = position(t);
        cash -= v + (t.fee || 0); fees += t.fee || 0; p.qty += t.qty; p.cost += v + (t.fee || 0);
      } else if (t.type === 'sell') {
        const p = position(t), v = t.price * t.qty * 1000, held = p ? p.qty : 0;
        if (held < t.qty) warn.push(`${F.day(t.date)}: sold ${F.v(t.qty)} ${t.sym} but only ${F.v(held)} were recorded as held`);
        const q = Math.min(t.qty, held), basis = held ? p.cost / held * q : 0, net = v - (t.fee || 0) - (t.tax || 0);
        cash += net; fees += (t.fee || 0) + (t.tax || 0);
        if (q > 0) { realized += net * q / t.qty - basis; closed.push({ id: t.id, date: t.date, sym: t.sym, q, px: t.price, avg: basis / q / 1000, pnl: net * q / t.qty - basis, note: t.note }); p.qty -= q; p.cost -= basis; if (!p.qty) p.cost = 0; }
      }
    }
    for (const p of positions.values()) {
      if (!p.qty) continue;
      const total = pos[p.sym] ||= { sym: p.sym, qty: 0, cost: 0 };
      total.qty += p.qty;
      total.cost += p.cost;
    }
    for (const p of Object.values(pos)) p.avg = p.qty ? p.cost / p.qty / 1000 : null;
    if (cash < -1) warn.push(`Cash is negative (${F.money(cash)}): record the deposits that paid for your purchases`);
    return { cash, deposits, withdrawals, netInvested: deposits - withdrawals, realized, divs, interest, fees, pos, closed, warn };
  }
  function valuation(L) {
    let mv = 0, cost = 0; const rows = [];
    for (const p of Object.values(L.pos)) {
      const s = D.snapOf(p.sym), px = s ? s.close : p.avg, v = (px || 0) * p.qty * 1000; mv += v; cost += p.cost;
      rows.push({ sym: p.sym, name: (D.metaOf(p.sym) || {}).name, sector: (D.metaOf(p.sym) || {}).sector, qty: p.qty, avg: p.avg, px, mv: v, pnl: v - p.cost, pct: p.cost ? (v / p.cost - 1) * 100 : null, day: s && !s.noTrade ? s.pct : 0, cls: s ? M.priceClass(px, s) : '', noPrice: !s });
    }
    return { mv, cost, rows, nav: L.cash + mv };
  }

  // ---------- Performance ----------
  async function series(txs) {
    if (!txs.length) return [];
    const start = sorted(txs)[0].date, vni = (await D.history('VNINDEX').catch(() => D.bars('VNINDEX') || [])) || [];
    const days = vni.map(b => M.dayKey(b.time)).filter(d => d >= start);
    const syms = [...new Set(txs.filter(t => t.sym).map(t => t.sym))], closes = {};
    await Promise.all(syms.map(async s => { let b = []; try { b = await D.history(s); } catch { b = D.bars(s) || []; } closes[s] = new Map(b.map(x => [M.dayKey(x.time), x.close])); }));
    const vmap = new Map(vni.map(b => [M.dayKey(b.time), b.close])), last = {}, ord = sorted(txs);
    let cash = 0, k = 0; const pos = {}, out = [];
    for (const d of days) {
      let flow = 0;
      while (k < ord.length && ord[k].date <= d) {
        const t = ord[k++];
        if (t.type === 'deposit') { cash += t.amount; flow += t.amount; } else if (t.type === 'withdraw') { cash -= t.amount; flow -= t.amount; }
        else if (t.type === 'interest' || t.type === 'cash_div') cash += t.amount; else if (t.type === 'fee') cash -= t.amount;
        else if (t.type === 'stock_div') pos[t.sym] = (pos[t.sym] || 0) + t.qty;
        else if (t.type === 'buy') { cash -= t.price * t.qty * 1000 + (t.fee || 0); pos[t.sym] = (pos[t.sym] || 0) + t.qty; last[t.sym] = last[t.sym] || t.price; }
        else if (t.type === 'sell') { cash += t.price * t.qty * 1000 - (t.fee || 0) - (t.tax || 0); pos[t.sym] = (pos[t.sym] || 0) - t.qty; }
      }
      let mv = 0; for (const [s, q] of Object.entries(pos)) { const c = closes[s] && closes[s].get(d); if (c != null) last[s] = c; mv += q * (last[s] || 0) * 1000; }
      out.push({ day: d, nav: cash + mv, flow, vni: vmap.get(d) });
    }
    // time-weighted index: each day's return excludes that day's external flow
    let idx = 100, v0 = null;
    out.forEach((p, i) => {
      const prev = i ? out[i - 1].nav : 0;
      if (prev > 0) idx *= (p.nav - p.flow) / prev;
      else if (prev === 0 && p.flow > 0) idx *= p.nav / p.flow;
      p.twr = idx;
      if (p.vni && v0 == null) v0 = p.vni;
      p.vidx = p.vni && v0 ? p.vni / v0 * 100 : null;
    });
    return out;
  }
  // Money-weighted return: the annual rate that makes all flows (deposits −, withdrawals +, final NAV +) sum to zero
  function xirr(flows) {
    if (new Set(flows.map(f => f.d)).size < 2 || !flows.some(f => f.v > 0) || !flows.some(f => f.v < 0)) return null;
    const t0 = Date.parse(flows[0].d), yf = f => (Date.parse(f.d) - t0) / 365.25 / 864e5;
    const npv = r => flows.reduce((a, f) => a + f.v / Math.pow(1 + r, yf(f)), 0);
    let lo = -0.99, hi = 10, flo = npv(lo), fhi = npv(hi); if (flo * fhi > 0) return null;
    for (let i = 0; i < 120; i++) { const m = (lo + hi) / 2, fm = npv(m); if (Math.abs(fm) < 1e-7) return m * 100; if (flo * fm < 0) { hi = m; fhi = fm; } else { lo = m; flo = fm; } }
    return (lo + hi) / 2 * 100;
  }

  // ---------- Dividend entitlements from corporate actions ----------
  const heldOn = (txs, sym, day) => { let q = 0; for (const t of sorted(txs)) { if (t.date >= day) break; if (t.sym !== sym) continue; if (t.type === 'buy' || t.type === 'stock_div') q += t.qty; else if (t.type === 'sell') q -= t.qty; } return Math.max(0, q); };
  async function dividendSuggestions(p) {
    const txs = p.tx.filter(t => inScope(p, t)), syms = [...new Set(txs.filter(t => t.sym).map(t => t.sym))];
    if (!syms.length || !LP.fund.available()) return { items: [], err: LP.fund.available() ? null : 'docker' };
    const from = sorted(txs)[0].date, list = await LP.fund.events(syms, from, M.addDays(today(), 60));
    const out = [];
    for (const e of list) {
      if (!['DIVIDEND', 'STOCKDIV', 'BONUS'].includes(e.type) || !e.ex) continue;
      for (const account of p.accounts) {
        const accountTx = txs.filter(t => t.acct === account.id);
        const q = heldOn(accountTx, e.code, e.ex); if (!q) continue;
        const it = { evt: String(e.id), sym: e.code, type: e.type, ex: e.ex, pay: e.pay, qty: q, acct: account.id, done: accountTx.some(t => t.evt === String(e.id)), upcoming: e.ex > today(), note: e.note };
        if (e.type === 'DIVIDEND') { if (!(e.div > 0)) continue; it.gross = q * e.div; it.tax = it.gross * DIV_TAX; it.net = it.gross - it.tax; it.dps = e.div; }
        else { if (!(e.ratio > 0)) continue; it.bonus = Math.floor(q * e.ratio / 100); it.ratio = e.ratio; if (!it.bonus) continue; }
        out.push(it);
      }
    }
    return { items: out.sort((a, b) => a.ex < b.ex ? 1 : -1), err: null };
  }

  // ---------- Finance reconciliation ----------
  async function moneyData(from) {
    if (!/^\/investment(\/|$)/.test(location.pathname)) return null; // only inside Life Planner, where Finance lives at /finance/
    const get = async u => {
      const response = await fetch(u, { cache: 'no-store' });
      if (!response.ok) throw new Error('Finance unavailable');
      const rows = await response.json();
      if (!Array.isArray(rows)) throw new Error('Unexpected Finance response');
      return rows;
    };
    from = M.addDays(from, -3);
    const [chi, chiL, chiG, thu] = await Promise.all([get(`/finance/api/chi?from=${from}`), get(`/finance/api/chi-lon?from=${from}`), get(`/finance/api/chi-gia-dinh?from=${from}`), get('/finance/api/thu')]);
    return { spend: [...chi.map(x => ({ ...x, list: 'Daily spending' })), ...chiL.map(x => ({ ...x, list: 'Big expenses' })), ...chiG.map(x => ({ ...x, list: 'Family spending' }))], income: thu };
  }
  const dayDiff = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;

  // ---------- CSV import (broker statements) ----------
  const ALIAS = { date: ['date', 'trade date', 'ngày', 'ngay', 'ngày gd', 'ngày giao dịch'], type: ['type', 'side', 'action', 'loại', 'loai', 'lệnh', 'mua/bán', 'loại lệnh'], sym: ['symbol', 'ticker', 'code', 'mã', 'ma', 'mã ck', 'mã cp'], qty: ['qty', 'quantity', 'volume', 'shares', 'kl', 'khối lượng', 'kl khớp', 'số lượng'], price: ['price', 'giá', 'gia', 'giá khớp'], fee: ['fee', 'commission', 'phí', 'phi', 'phí gd'], tax: ['tax', 'thuế', 'thue'] };
  function parseCsv(text) {
    const rows = text.replace(/\r/g, '').split('\n').filter(l => l.trim());
    if (rows.length < 2) return { items: [], errors: ['Need a header row and at least one data row'] };
    const sep = (rows[0].match(/;/g) || []).length > (rows[0].match(/,/g) || []).length ? ';' : rows[0].includes('\t') ? '\t' : ',';
    const split = l => { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(s => s.trim()); };
    const head = split(rows[0]).map(h => h.toLowerCase().replace(/^﻿/, '')), col = {};
    for (const [k, names] of Object.entries(ALIAS)) { const i = head.findIndex(h => names.includes(h)); if (i >= 0) col[k] = i; }
    const miss = ['date', 'type', 'sym', 'qty', 'price'].filter(k => col[k] == null);
    if (miss.length) return { items: [], errors: [`Missing columns: ${miss.join(', ')}. Expected headers like Date, Type (Buy/Sell), Symbol, Quantity, Price, Fee, Tax.`] };
    const items = [], errors = [];
    rows.slice(1).forEach((l, n) => {
      const c = split(l), raw = k => col[k] != null ? (c[col[k]] ?? '') : '';
      let d = raw('date'); const m1 = d.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/), m2 = d.match(/^(\d{4})-(\d{2})-(\d{2})/);
      d = m2 ? `${m2[1]}-${m2[2]}-${m2[3]}` : m1 ? `${m1[3]}-${m1[2].padStart(2, '0')}-${m1[1].padStart(2, '0')}` : null;
      // "B" alone is ambiguous (Buy in English, Bán = sell in Vietnamese), so only full words or M/S are accepted
      const ty = raw('type').toLowerCase().trim(), side = ty === 'm' || ty === 'buy' || ty === 'mua' ? 'buy' : ty === 's' || ty === 'sell' || ty === 'bán' || ty === 'ban' ? 'sell' : null;
      const numeric = v => {
        if (!v) return null;
        return /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(v) ? Number(v.replace(/,/g, '')) : NaN;
      };
      const sym = raw('sym').toUpperCase(), qty = numeric(raw('qty')); let price = numeric(raw('price'));
      if (price > 1000) price = price / 1000; // VND per share → thousand VND
      const value = price * qty * 1000;
      const fee = numeric(raw('fee')) ?? Math.round(value * FEE);
      const tax = numeric(raw('tax')) ?? Math.round(value * TAX);
      if (!d || !Number.isFinite(Date.parse(d)) || M.addDays(d, 0) !== d || d > today() ||
          !Number.isSafeInteger(qty) || ![price, value, fee, tax].every(Number.isFinite) ||
          fee < 0 || tax < 0 || !side || !/^[A-Z0-9]{3,10}$/.test(sym) || !(qty > 0) || !(price > 0)) { errors.push(`Row ${n + 2}: could not read "${l.slice(0, 80)}"`); return; }
      items.push({ date: d, type: side, sym, qty, price, fee, tax: side === 'sell' ? tax : 0 });
    });
    return { items, errors };
  }

  function markDuplicates(items, txs, account) {
    const key = t => [t.date, t.type, t.sym, t.qty, t.price].join('|');
    const seen = new Set(txs.filter(t => t.acct === account).map(key));
    for (const item of items) {
      item.dup = seen.has(key(item));
      seen.add(key(item));
    }
  }

  // ---------- Page ----------
  const view = { tab: LS.get('pfTab', 'hold'), adding: false, importing: false };
  LP.pages.portfolio = {
    title: 'Real portfolio',
    render(main) {
      const ctx = { alive: true, chart: null, chart2: null };
      const draw = async () => {
        const p = P.load(), txs = p.tx.filter(t => inScope(p, t)), L = ledger(txs), V = valuation(L);
        const gain = V.nav - L.netInvested, acctName = id => (p.accounts.find(a => a.id === id) || {}).name || '—';
        main.innerHTML = `${U.pageHead('Real portfolio', 'Your real holdings, recorded from your broker\'s confirmations. Kept fully separate from paper trading and replay.', `
            <select id="pfAcct" aria-label="Brokerage account"><option value="all" ${p.active === 'all' ? 'selected' : ''}>All accounts</option>${p.accounts.map(a => `<option value="${a.id}" ${p.active === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
            <button class="btn" id="pfNewAcct">New account</button><button class="btn" id="pfImp">Import CSV</button><button class="btn pri" id="pfAdd">${U.icon('plus')} Add transaction</button>`)}
          ${L.warn.length ? U.note(L.warn.slice(0, 4).map(esc).join('<br>'), 'warn') : ''}
          <div id="pfForm"></div>
          <div class="kpis mt">${tile('Net asset value', F.money(V.nav), `cash ${F.money(L.cash)} · stocks ${F.money(V.mv)}`)}
            ${tile('Net invested', F.money(L.netInvested), `deposits ${F.money(L.deposits)} · withdrawals ${F.money(L.withdrawals)}`)}
            ${tile('Total gain', `<span class="${cls(gain)}">${F.money(gain)}</span>`, `unrealised ${F.money(V.mv - V.cost)} · realised ${F.money(L.realized)}`)}
            ${tile('Return (TWR · XIRR)', '<span id="pfTwr">…</span>', '<span id="pfTwrS">vs VN-Index</span>')}
            ${tile('Dividends & interest', F.money(L.divs + L.interest), `after 5% dividend tax · fees + tax ${F.money(L.fees)}`)}</div>
          <section class="card mt"><header class="card-h">${U.seg('pft', [['hold', 'Holdings'], ['perf', 'Performance'], ['tx', 'Transactions'], ['div', 'Dividends'], ['money', 'Finance link']], view.tab)}</header><div class="card-b" id="pfBody"></div></section>
          <div class="mt">${U.note('Record each trade from your broker\'s confirmation (price in thousand VND per share, fees and tax in ₫). Holdings, cost, cash and returns are calculated from these records; check them against your broker statement. This page never connects to or trades with a broker.')}</div>`;
        $('#pfAcct').onchange = e => { const x = P.load(); x.active = e.target.value; P.save(x); draw(); };
        $('#pfNewAcct').onclick = () => { const n = prompt('Account name (e.g. broker name):'); if (!n) return; const x = P.load(), id = LP.uid('a'); x.accounts.push({ id, name: n.trim(), broker: n.trim() }); x.active = id; P.save(x); draw(); };
        $('#pfAdd').onclick = () => { view.adding = !view.adding; view.importing = false; form(); };
        $('#pfImp').onclick = () => { view.importing = !view.importing; view.adding = false; form(); };
        U.onSeg(main, 'pft', v => { view.tab = v; LS.set('pfTab', v); body(); });
        const form = () => {
          const box = $('#pfForm'), x = P.load(), acct = x.active !== 'all' ? x.active : x.accounts[0].id;
          if (view.adding) {
            box.innerHTML = U.card('Add a transaction', `<div class="grid g4" id="pfF">
              <div class="field"><label>Type</label><select data-t="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
              <div class="field"><label>Date</label><input data-t="date" type="date" value="${today()}" max="${today()}"></div>
              <div class="field"><label>Account</label><select data-t="acct">${x.accounts.map(a => `<option value="${a.id}" ${a.id === acct ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>
              <div class="field" data-for="sym"><label>Symbol</label><input data-t="sym" list="pfSyms" style="text-transform:uppercase"><datalist id="pfSyms">${M.UNIVERSE.map(m => `<option value="${m.sym}">`).join('')}</datalist></div>
              <div class="field" data-for="qty"><label>Quantity (shares)</label><input data-t="qty" type="number" step="1"></div>
              <div class="field" data-for="price"><label>Price (k₫ per share)</label><input data-t="price" type="number" step="0.05"></div>
              <div class="field" data-for="fee"><label>Fee (₫)</label><input data-t="fee" type="number" step="1" placeholder="auto ${F.n(FEE * 100, 2)}%"></div>
              <div class="field" data-for="tax"><label>Sales tax (₫)</label><input data-t="tax" type="number" step="1" placeholder="auto ${F.n(TAX * 100, 1)}%"></div>
              <div class="field" data-for="amount"><label>Amount (₫)</label><input data-t="amount" type="number" step="1000"></div>
              <div class="field" style="grid-column:span 2"><label>Note</label><input data-t="note" placeholder="Order number, reason…"></div>
              <label class="row small" data-for="thuChi"><input type="checkbox" data-t="thuChi"> Already recorded in Finance</label>
            </div><div class="row mt-s"><span class="small mute2" id="pfHint"></span><span class="spacer"></span><button class="btn" id="pfCancel">Close</button><button class="btn pri" id="pfSave">Save</button></div>`);
            const show = () => {
              const ty = box.querySelector('[data-t="type"]').value, trade = ty === 'buy' || ty === 'sell';
              const vis = { sym: trade || ty === 'cash_div' || ty === 'stock_div', qty: trade || ty === 'stock_div', price: trade, fee: trade, tax: ty === 'sell', amount: CASH_TYPES.has(ty), thuChi: CASH_TYPES.has(ty) };
              box.querySelectorAll('[data-for]').forEach(e => { e.hidden = !vis[e.dataset.for]; });
              $('#pfHint').textContent = { deposit: 'Money moved from your bank to the broker account.', withdraw: 'Money moved from the broker back to your bank.', cash_div: 'Net amount received (after the 5% tax withheld).', stock_div: 'Bonus or dividend shares received.', fee: 'Custody, margin interest or other account charges.', interest: 'Interest paid on idle cash.', buy: 'Leave fee empty to use 0.15%.', sell: 'Leave fee/tax empty to use 0.15% and 0.1%.' }[ty] || '';
            };
            box.querySelector('[data-t="type"]').onchange = show; show();
            $('#pfCancel').onclick = () => { view.adding = false; form(); };
            $('#pfSave').onclick = () => {
              const g = k => { const e = box.querySelector(`[data-t="${k}"]`); return e.type === 'checkbox' ? e.checked : e.value; };
              const t = { id: LP.uid('t'), acct: g('acct'), type: g('type'), date: g('date'), note: g('note').trim(), createdAt: Date.now(), src: 'manual' };
              if (!/^\d{4}-\d{2}-\d{2}$/.test(t.date) || t.date > today()) return U.toast('Pick a valid date (not in the future)', 'err');
              if (t.type === 'buy' || t.type === 'sell') {
                t.sym = g('sym').trim().toUpperCase(); t.qty = num(g('qty')); t.price = num(g('price'));
                if (!/^[A-Z0-9]{3,10}$/.test(t.sym) || !(Number.isSafeInteger(t.qty) && t.qty > 0) || !(t.price > 0)) return U.toast('Enter symbol, quantity and price', 'err');
                const v = t.price * t.qty * 1000; t.fee = num(g('fee')) ?? Math.round(v * FEE); t.tax = t.type === 'sell' ? (num(g('tax')) ?? Math.round(v * TAX)) : 0;
                if (t.fee < 0 || t.tax < 0) return U.toast('Fees and taxes cannot be negative.', 'err');
                if (t.type === 'sell') { const held = heldOn(P.load().tx.filter(z => z.acct === t.acct), t.sym, M.addDays(t.date, 1)); if (held < t.qty && !confirm(`Only ${F.v(held)} ${t.sym} are recorded in this account on that date. Save the sale anyway?`)) return; }
              } else if (t.type === 'stock_div') { t.sym = g('sym').trim().toUpperCase(); t.qty = num(g('qty')); if (!/^[A-Z0-9]{3,10}$/.test(t.sym) || !(t.qty > 0)) return U.toast('Enter symbol and number of shares', 'err'); }
              else { t.amount = num(g('amount')); t.thuChi = g('thuChi'); if (t.type === 'cash_div') t.sym = g('sym').trim().toUpperCase() || null; if (!(t.amount > 0)) return U.toast('Enter a positive amount', 'err'); }
              const x2 = P.load(); x2.tx.push(t); P.save(x2); if (t.sym) D.track(t.sym); view.adding = false; U.toast(`${TYPES[t.type]} saved`, 'ok'); draw();
            };
          } else if (view.importing) {
            box.innerHTML = U.card('Import trades from a CSV file', `<div class="small mute2">Export the order/trade history from your broker as CSV, or type it. Headers can be English or Vietnamese: <b>Date, Type (Buy/Sell), Symbol, Quantity, Price, Fee, Tax</b> (also Ngày, Loại/Mua/Bán, Mã, KL, Giá, Phí, Thuế). Use a decimal point. Prices above 1,000 are read as VND. Blank fees and taxes use estimates. Identical trades in this account or file are skipped. Add distinct identical fills manually.</div>
              <div class="row mt-s"><select id="pfImpAcct" aria-label="Import into account">${x.accounts.map(a => `<option value="${a.id}" ${a.id === acct ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select><label class="btn" for="pfFile">Choose CSV file…</label><input type="file" id="pfFile" accept=".csv,text/csv,.txt" hidden></div>
              <textarea id="pfCsv" aria-label="Trade CSV" rows="5" class="mt-s" style="width:100%" placeholder="Date,Type,Symbol,Quantity,Price,Fee,Tax&#10;2026-03-02,Buy,FPT,500,118.5,88875,0"></textarea>
              <div id="pfPrev" class="mt-s"></div><div class="row mt-s"><span class="spacer"></span><button class="btn" id="pfCancel">Close</button><button class="btn pri" id="pfDoImp" disabled>Import</button></div>`);
            let parsed = { items: [] };
            const preview = () => {
              parsed = parseCsv($('#pfCsv').value);
              markDuplicates(parsed.items, P.load().tx, $('#pfImpAcct').value);
              $('#pfPrev').innerHTML = (parsed.errors.length ? `<div class="terr">${parsed.errors.slice(0, 6).map(e => `<div>• ${esc(e)}</div>`).join('')}</div>` : '') + (parsed.items.length ? U.table([
                { k: 'date', t: 'Date', f: r => F.day(r.date) }, { k: 'type', t: 'Type', cls: r => r.type === 'buy' ? 'up' : 'down', f: r => TYPES[r.type] }, { k: 'sym', t: 'Symbol', cls: () => 'sym' },
                { k: 'qty', t: 'Qty', n: 1, f: r => F.v(r.qty) }, { k: 'price', t: 'Price (k₫)', n: 1, f: r => F.p(r.price) }, { k: 'fee', t: 'Fee', n: 1, f: r => F.vnd(r.fee) }, { k: 'tax', t: 'Tax', n: 1, f: r => F.vnd(r.tax) },
                { k: 'dup', t: '', f: r => r.dup ? '<span class="badge warn">Duplicate · skipped</span>' : '' }], parsed.items, { nav: false, maxH: '260px' }) : '');
              $('#pfDoImp').disabled = !parsed.items.filter(i => !i.dup).length;
            };
            $('#pfCsv').oninput = preview;
            $('#pfImpAcct').onchange = preview;
            $('#pfFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; $('#pfCsv').value = await f.text(); preview(); };
            $('#pfCancel').onclick = () => { view.importing = false; form(); };
            $('#pfDoImp').onclick = () => {
              const x2 = P.load(), a = $('#pfImpAcct').value, now = Date.now(); let n = 0;
              markDuplicates(parsed.items, x2.tx, a);
              parsed.items.filter(i => !i.dup).forEach((i, k) => { x2.tx.push({ id: LP.uid('t'), acct: a, ...i, note: 'CSV import', src: 'csv', createdAt: now + k }); D.track(i.sym); n++; });
              P.save(x2); view.importing = false; U.toast(`Imported ${n} trades`, 'ok'); draw();
            };
          } else box.innerHTML = '';
        };
        const body = async () => {
          const box = $('#pfBody'); if (!box) return;
          if (ctx.chart) { U.disposeChart(ctx.chart); ctx.chart = null; } if (ctx.chart2) { U.disposeChart(ctx.chart2); ctx.chart2 = null; }
          if (view.tab === 'hold') {
            const secs = {}; V.rows.forEach(r => { const k = r.sector ? M.sectorLabel(r.sector) : 'Other'; secs[k] = (secs[k] || 0) + r.mv; });
            box.innerHTML = `<div class="grid g31"><div>${U.table([LP.cols.sym({ name: true }), { k: 'qty', t: 'Qty', n: 1, f: r => F.v(r.qty) }, { k: 'avg', t: 'Avg cost', n: 1, f: r => F.p(r.avg), tip: 'Weighted average incl. buy fees; stock dividends lower it' },
              { k: 'px', t: 'Price', n: 1, cls: r => r.cls, f: r => F.p(r.px) + (r.noPrice ? ' <span class="badge warn" title="No market price loaded – valued at cost">cost</span>' : '') }, { k: 'day', t: 'Today', n: 1, cls: r => cls(r.day), f: r => F.pct(r.day) },
              { k: 'mv', t: 'Value', n: 1, f: r => F.money(r.mv) }, { k: 'w', t: 'Weight', n: 1, sv: r => r.mv, f: r => V.nav ? F.n(r.mv / V.nav * 100, 1) + '%' : '—' },
              { k: 'pnl', t: 'Unrealised', n: 1, cls: r => cls(r.pnl), f: r => `${F.money(r.pnl)} <span class="small">(${F.pct(r.pct)})</span>` }], V.rows, { id: 'pfHold', sort: 'mv', empty: 'No holdings – add your trades.' })}</div>
              <div>${Object.keys(secs).length ? `<div class="small mute2" style="margin-bottom:6px">Allocation (incl. cash)</div>${[...Object.entries(secs), ['Cash', Math.max(0, L.cash)]].sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="sbar"><span class="nm">${esc(k)}</span><div class="trk"><i class="fill" style="left:0;width:${V.nav > 0 ? Math.min(100, v / V.nav * 100) : 0}%;background:var(--accent)"></i></div><span class="val">${V.nav > 0 ? F.n(v / V.nav * 100, 1) : '—'}%</span></div>`).join('')}` : U.empty('No allocation yet.')}</div></div>`;
            V.rows.filter(r => r.noPrice).forEach(r => D.ensure(r.sym).then(() => { if (ctx.alive && view.tab === 'hold') draw(); }).catch(() => { }));
          } else if (view.tab === 'tx') {
            const rows = sorted(txs).reverse();
            box.innerHTML = U.table([{ k: 'date', t: 'Date', f: r => F.day(r.date) }, { k: 'acct', t: 'Account', f: r => esc(acctName(r.acct)) }, { k: 'type', t: 'Type', cls: r => r.type === 'buy' || r.type === 'deposit' ? 'up' : r.type === 'sell' || r.type === 'withdraw' ? 'down' : '', f: r => TYPES[r.type] },
              { k: 'sym', t: 'Symbol', cls: () => 'sym', f: r => r.sym || '' }, { k: 'qty', t: 'Qty', n: 1, f: r => r.qty ? F.v(r.qty) : '' }, { k: 'price', t: 'Price (k₫)', n: 1, f: r => r.price ? F.p(r.price) : '' },
              { k: 'amt', t: 'Cash effect', n: 1, sv: r => cashEffect(r), cls: r => cls(cashEffect(r)), f: r => F.money(cashEffect(r)) }, { k: 'fees', t: 'Fee + tax', n: 1, sv: r => (r.fee || 0) + (r.tax || 0), f: r => r.fee || r.tax ? F.vnd((r.fee || 0) + (r.tax || 0)) : '' },
              { k: 'note', t: 'Note', f: r => `<span class="small muted">${esc(r.note || '')}</span>${r.src === 'csv' ? ' <span class="badge">csv</span>' : r.evt ? ' <span class="badge">event</span>' : ''}` },
              { k: 'x', t: '', nosort: 1, f: r => `<button class="btn sm ghost" data-txdel="${r.id}" title="Delete">${U.icon('x')}</button>` }], rows, { id: 'pfTx', sort: 'date', nav: false, empty: 'No transactions yet.', maxH: '520px' }) +
              `<div class="row mt-s"><span class="spacer"></span><button class="btn sm" id="pfCsvOut">${U.icon('download')} Export CSV</button></div>`;
            box.onclick = e => { const d = e.target.closest('[data-txdel]'); if (!d) return; if (!confirm('Delete this transaction?')) return; const x = P.load(); x.tx = x.tx.filter(t => t.id !== d.dataset.txdel); P.save(x); draw(); };
            $('#pfCsvOut').onclick = () => { const k = ['date', 'type', 'sym', 'qty', 'price', 'fee', 'tax', 'amount', 'note']; const csv = '﻿' + k.join(',') + '\n' + sorted(txs).map(t => k.map(c => `"${String(t[c] ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `portfolio-${today()}.csv`; a.click(); };
          } else if (view.tab === 'perf') {
            box.innerHTML = `<div class="grid g2"><div><div class="small mute2">Net asset value vs money invested</div><div class="chart" id="pfNav" style="height:280px"></div></div><div><div class="small mute2">Time-weighted return vs VN-Index (rebased to 100)</div><div class="chart" id="pfTw" style="height:280px"></div></div></div><div id="pfMonthly" class="mt"></div>`;
            const s = await series(txs); if (!ctx.alive || view.tab !== 'perf') return;
            if (!s.length) { box.innerHTML = U.empty('Add transactions to see performance.'); return; }
            let inv = 0; const ord = sorted(txs), invS = s.map(p => { ord.forEach(t => { if (t.date === p.day) inv += t.type === 'deposit' ? t.amount : t.type === 'withdraw' ? -t.amount : 0; }); return { time: p.day, value: inv }; });
            const c1 = ctx.chart = U.chart($('#pfNav')); if (c1) { c1.addAreaSeries({ lineColor: '#4B9EFF', topColor: 'rgba(75,158,255,.2)', bottomColor: 'rgba(75,158,255,0)', lineWidth: 2, title: 'NAV', priceFormat: { type: 'price', precision: 0, minMove: 1 } }).setData(s.map(p => ({ time: p.day, value: p.nav }))); c1.addLineSeries({ color: '#E8BA54', lineWidth: 1.4, lineStyle: 2, title: 'Invested', priceFormat: { type: 'price', precision: 0, minMove: 1 } }).setData(invS); c1.timeScale().fitContent(); }
            const c2 = ctx.chart2 = U.chart($('#pfTw')); if (c2) { c2.addLineSeries({ color: '#20C997', lineWidth: 2, title: 'Portfolio' }).setData(s.map(p => ({ time: p.day, value: p.twr }))); c2.addLineSeries({ color: '#7D8FA3', lineWidth: 1.4, lineStyle: 2, title: 'VN-Index' }).setData(s.filter(p => p.vidx).map(p => ({ time: p.day, value: p.vidx }))); c2.timeScale().fitContent(); }
            const months = {}; s.forEach((p, i) => { const m = p.day.slice(0, 7); months[m] = months[m] || { m, a: i ? s[i - 1] : { ...p, twr: 100 }, b: p }; months[m].b = p; });
            $('#pfMonthly').innerHTML = U.table([{ k: 'm', t: 'Month' }, { k: 'r', t: 'Portfolio (TWR)', n: 1, cls: r => cls(r.r), f: r => F.pct(r.r) }, { k: 'v', t: 'VN-Index', n: 1, cls: r => cls(r.v), f: r => F.pct(r.v) }, { k: 'd', t: 'Difference', n: 1, cls: r => cls(r.d), f: r => F.ok(r.d) ? F.sgn(r.d) + ' pp' : '—' }, { k: 'nav', t: 'NAV at month end', n: 1, f: r => F.money(r.nav) }],
              Object.values(months).map(x => { const r = (x.b.twr / x.a.twr - 1) * 100, v = x.a.vidx && x.b.vidx ? (x.b.vidx / x.a.vidx - 1) * 100 : null; return { m: x.m, r, v, d: v != null ? r - v : null, nav: x.b.nav }; }).reverse(), { id: 'pfMon', sort: 'm', nav: false, maxH: '300px' });
          } else if (view.tab === 'div') {
            box.innerHTML = U.skel(2);
            let sug; try { sug = await dividendSuggestions(P.load()); } catch (e) { sug = { items: [], err: e.message }; }
            if (!ctx.alive || view.tab !== 'div') return;
            const got = sorted(txs).filter(t => t.type === 'cash_div' || t.type === 'stock_div').reverse();
            box.innerHTML = `<div class="small mute2">Entitlements are worked out from the corporate actions of the symbols you held the day before each ex-date. Cash dividends show the gross amount, the 5% personal income tax usually withheld, and the net. Recording uses the ex-date so the price drop and the dividend line up; the cash arrives on the payment date.</div>
              ${sug.err === 'docker' ? U.note('Corporate actions need Docker (open Life Planner with BAT_DAU.cmd).') : sug.err ? U.note('Could not load corporate actions: ' + esc(sug.err)) : ''}
              <div class="mt-s">${U.table([{ k: 'acct', t: 'Account', f: r => esc(acctName(r.acct)) }, { k: 'ex', t: 'Ex-date', f: r => F.day(r.ex) + (r.upcoming ? ' <span class="badge info">upcoming</span>' : '') }, { k: 'sym', t: 'Symbol', cls: () => 'sym' }, { k: 'type', t: 'Type', f: r => LP.fund.EVT_LABEL[r.type] || r.type },
                { k: 'qty', t: 'Held', n: 1, f: r => F.v(r.qty) }, { k: 'what', t: 'Entitlement', n: 1, sv: r => r.net || r.bonus, f: r => r.type === 'DIVIDEND' ? `${F.vnd(r.gross)} − tax ${F.vnd(r.tax)} = <b>${F.vnd(r.net)}</b>` : `<b>${F.v(r.bonus)}</b> shares (${F.n(r.ratio, 1)}%)` },
                { k: 'pay', t: 'Payment', f: r => F.day(r.pay) }, { k: 'x', t: '', nosort: 1, f: r => r.done ? '<span class="badge ok">recorded</span>' : r.upcoming ? '' : `<button class="btn sm pri" data-rec="${esc(r.evt)}" data-acct="${esc(r.acct)}">Record</button>` }],
                sug.items, { id: 'pfDivS', sort: 'ex', nav: false, empty: 'No dividends or bonus shares found for your holdings.' })}</div>
              <div class="small mute2 mt">Recorded dividends</div>${U.table([{ k: 'date', t: 'Date', f: r => F.day(r.date) }, { k: 'sym', t: 'Symbol', cls: () => 'sym', f: r => r.sym || '' }, { k: 'type', t: 'Type', f: r => TYPES[r.type] }, { k: 'v', t: 'Received', n: 1, sv: r => r.amount || r.qty, f: r => r.type === 'cash_div' ? F.vnd(r.amount) : F.v(r.qty) + ' shares' }, { k: 'note', t: 'Note', f: r => `<span class="small muted">${esc(r.note || '')}</span>` }], got, { id: 'pfDivG', sort: 'date', nav: false, empty: 'None recorded yet.' })}`;
            box.onclick = e => {
              const b = e.target.closest('[data-rec]'); if (!b) return; const it = sug.items.find(x => x.evt === b.dataset.rec && x.acct === b.dataset.acct); if (!it) return;
              const x = P.load(), acct = it.acct;
              if (x.tx.some(t => t.acct === acct && t.evt === it.evt)) return;
              x.tx.push(it.type === 'DIVIDEND' ? { id: LP.uid('t'), acct, type: 'cash_div', date: it.ex, sym: it.sym, amount: Math.round(it.net), evt: it.evt, note: `${F.v(it.qty)} × ${F.v(it.dps)} ₫, 5% tax ${F.vnd(it.tax)}, paid ${F.day(it.pay)}`, src: 'event', createdAt: Date.now() }
                : { id: LP.uid('t'), acct, type: 'stock_div', date: it.ex, sym: it.sym, qty: it.bonus, evt: it.evt, note: `${F.n(it.ratio, 1)}% on ${F.v(it.qty)} shares`, src: 'event', createdAt: Date.now() });
              P.save(x); U.toast('Recorded', 'ok'); draw();
            };
          } else if (view.tab === 'money') {
            const flows = sorted(txs).filter(t => CASH_TYPES.has(t.type)).reverse();
            box.innerHTML = `<div class="grid g2"><div>${U.note(`<b>How this links with Finance without double counting</b><br>• A deposit to your broker is a <b>transfer</b>, not spending: in Finance record it as savings/transfer, or not at all – never as an expense.<br>• Buying or selling shares is neither income nor spending; only realised gains, fees and taxes change your wealth.<br>• Dividends and interest are <b>income</b>: record them once, either here (already counted in your returns) or in Finance as investment income – tick the box when it is in Finance.<br>• Your portfolio's value belongs to your net worth, not to monthly spending.`)}</div>
              <div><div class="kv"><span>Deposits recorded in Finance</span><span>${F.money(LP.sum(flows.filter(f => f.type === 'deposit' && f.thuChi), f => f.amount))} / ${F.money(LP.sum(flows.filter(f => f.type === 'deposit'), f => f.amount))}</span>
                <span>Dividends & interest in Finance</span><span>${F.money(LP.sum(flows.filter(f => (f.type === 'cash_div' || f.type === 'interest') && f.thuChi), f => f.amount))} / ${F.money(LP.sum(flows.filter(f => f.type === 'cash_div' || f.type === 'interest'), f => f.amount))}</span></div>
                <div id="pfMoney" class="mt-s small mute2">Checking Finance for matching entries…</div></div></div>
              <div class="mt">${U.table([{ k: 'date', t: 'Date', f: r => F.day(r.date) }, { k: 'type', t: 'Type', f: r => TYPES[r.type] }, { k: 'sym', t: 'Symbol', f: r => r.sym || '' }, { k: 'amount', t: 'Amount', n: 1, f: r => F.vnd(r.amount) },
                { k: 'match', t: 'Found in Finance', f: r => `<span id="mm_${r.id}" class="small mute2">—</span>` }, { k: 'tc', t: 'Recorded in Finance', nosort: 1, f: r => `<input type="checkbox" data-tc="${r.id}" ${r.thuChi ? 'checked' : ''}>` }],
                flows, { id: 'pfMoneyT', sort: 'date', nav: false, empty: 'No deposits, withdrawals, dividends or fees recorded.' })}</div>
              <div class="row mt-s"><a class="btn" href="/finance/" id="pfGoMoney">Open Finance</a></div>`;
            if (!/^\/investment(\/|$)/.test(location.pathname)) { const g = $('#pfGoMoney'); if (g) g.hidden = true; }
            box.onchange = e => { const c = e.target.closest('[data-tc]'); if (!c) return; const x = P.load(), t = x.tx.find(z => z.id === c.dataset.tc); if (t) { t.thuChi = c.checked; P.save(x); } };
            const md = await moneyData(flows.length ? flows[flows.length - 1].date : today()).catch(() => null); if (!ctx.alive || view.tab !== 'money') return;
            const st = $('#pfMoney'); if (!md) { if (st) st.textContent = 'Finance unavailable. Reopen this tab to retry the comparison.'; return; }
            let dbl = 0;
            flows.forEach(f => {
              const el = document.getElementById('mm_' + f.id); if (!el) return;
              if (f.type === 'deposit') { const m = md.spend.find(x => x.amount === f.amount && dayDiff(x.date, f.date) <= 3); if (m) { dbl++; el.innerHTML = `<span class="down" title="${esc(m.name)}">${esc(m.list)} · ${F.day(m.date)} – counted as spending?</span>`; } else el.textContent = 'No matching expense'; }
              else if (f.type === 'cash_div' || f.type === 'interest') { const m = md.income.find(x => x.amount === f.amount && x.month === f.date.slice(0, 7)); el.innerHTML = m ? `<span class="up">income "${esc(m.name)}"</span>` : 'not found'; }
              else el.textContent = '—';
            });
            if (st) st.innerHTML = dbl ? `<span class="down">${dbl} deposit${dbl > 1 ? 's' : ''} look${dbl > 1 ? '' : 's'} like ${dbl > 1 ? 'they are' : 'it is'} recorded as spending in Finance (same amount within 3 days). If so, that money is counted twice.</span>` : 'No matching expense found within three days of a deposit.';
          }
        };
        const cashEffect = t => t.type === 'deposit' || t.type === 'interest' || t.type === 'cash_div' ? t.amount : t.type === 'withdraw' || t.type === 'fee' ? -t.amount : t.type === 'buy' ? -(t.price * t.qty * 1000 + (t.fee || 0)) : t.type === 'sell' ? t.price * t.qty * 1000 - (t.fee || 0) - (t.tax || 0) : 0;
        form(); body();
        // headline returns (async: needs price history)
        series(txs).then(s => {
          if (!ctx.alive || !$('#pfTwr')) return;
          if (!s.length) { $('#pfTwr').textContent = '—'; $('#pfTwrS').textContent = 'no transactions yet'; return; }
          const a = s[s.length - 1], tw = a.twr - 100, vr = a.vidx != null ? a.vidx - 100 : null;
          const fl = sorted(txs).filter(t => t.type === 'deposit' || t.type === 'withdraw').map(t => ({ d: t.date, v: t.type === 'deposit' ? -t.amount : t.amount }));
          const xr = xirr([...fl, { d: today(), v: V.nav }]);
          $('#pfTwr').innerHTML = `<span class="${cls(tw)}">${F.pct(tw)}</span> · <span class="${cls(xr)}">${xr != null ? F.pct(xr, 1) + '/yr' : '—'}</span>`;
          $('#pfTwrS').innerHTML = `VN-Index <span class="${cls(vr)}">${F.pct(vr)}</span> since ${F.day(s[0].day)}`;
          ctx.lastSeries = s;
        }).catch(() => { });
      };
      draw();
      return { update() { if (document.activeElement && document.activeElement.closest('#main input, #main select, #main textarea')) return; if (view.tab === 'hold') draw(); }, destroy() { ctx.alive = false; } };
    }
  };

  LP.portfolio = {
    load: P.load, ledger, valuation, series, xirr, parseCsv, markDuplicates,
    closedSells: () => { const p = P.load(); return ledger(p.tx).closed; },
    summary: async () => { const p = P.load(); if (!p.tx.length) return null; const L = ledger(p.tx), V = valuation(L), s = await series(p.tx); return { L, V, s }; }
  };
})();
