/* Paper trading – giao dịch giả lập bằng vốn ảo tự cấp.
   Thiết kế nghiệp vụ:
   - Sổ cái (event-sourced): chỉ lưu LỆNH và KHỚP LỆNH. Tiền, cổ phiếu, giá vốn, lãi/lỗ đều SUY RA bằng cách
     phát lại các lần khớp → không bao giờ lệch số dư, dữ liệu cũ tự tương thích.
   - Giá vốn bình quân gia quyền, GỒM phí mua. Lãi/lỗ thực hiện = tiền bán ròng (trừ phí, thuế) − giá vốn phần bán.
   - Thanh toán T+2 theo lịch phiên thật (cổ phiếu & tiền bán về ~13:00 T+2).
   - Khớp bảo thủ trên nến phút THẬT sau thời điểm đặt; tối đa 20% KL mỗi nến, chia sẻ giữa các lệnh cùng mã;
     mỗi nến chỉ được xét MỘT lần cho mỗi lệnh (không khớp lặp). Hết phiên → lệnh còn lại hết hiệu lực. */
(function () {
  const LP = window.LP, D = LP.data, M = LP.mkt, F = LP.F, U = LP.ui, esc = LP.esc, cls = LP.cls, LS = LP.LS;
  const $ = U.$;
  const FEE = 0.0015, TAX = 0.001, PART = 0.2;
  const OPEN = o => o.status === 'pending' || o.status === 'partial';
  const ST = {
    pending: ['Pending', 'warn'], partial: ['Partially filled', 'warn'], filled: ['Filled', 'ok'], cancelled: ['Canceled', ''],
    'partial-cancelled': ['Partial fill · canceled', ''], expired: ['Expired', ''], 'partial-expired': ['Partial fill · expired', '']
  };

  // ================= Lưu trữ =================
  const S = { load: () => LS.get('paper', { accounts: [], active: null }), save: s => LS.set('paper', s) };
  const acct = s => s.accounts.find(a => a.id === s.active);
  const newAccount = (name, capital) => ({ id: 'p' + Date.now().toString(36), name, initial: capital, createdAt: M.now(), orders: [], trades: [] });

  // ================= Sổ cái =================
  function ledger(a, at = M.now()) {
    let cash = a.initial, pendingCash = 0, fees = 0;
    const pos = {}, closed = [], pend = [];
    const trades = a.trades.slice().sort((x, y) => x.t - y.t);
    for (const t of trades) {
      if (t.t > at) break;
      const day = M.dayKey(t.t), v = t.px * t.q * 1000;
      fees += (t.fee || 0) + (t.tax || 0);
      if (t.side === 'B') {
        cash -= v + t.fee;
        const p = pos[t.sym] || (pos[t.sym] = { sym: t.sym, qty: 0, cost: 0, lots: [] });
        p.qty += t.q; p.cost += v + t.fee; p.lots.push({ q: t.q, day });
      } else {
        const p = pos[t.sym]; if (!p || p.qty <= 0) continue;
        const q = Math.min(t.q, p.qty), basis = p.cost / p.qty * q, net = v - t.fee - t.tax;
        p.qty -= q; p.cost -= basis;
        let r = q; for (const l of p.lots) { const x = Math.min(l.q, r); l.q -= x; r -= x; if (!r) break; }
        p.lots = p.lots.filter(l => l.q > 0);
        pend.push({ amt: net, day });
        closed.push({ t: t.t, oid: t.oid, sym: t.sym, q, pnl: net - basis, basis });
        if (p.qty <= 0) delete pos[t.sym];
      }
    }
    for (const x of pend) { if (M.settleTime(x.day) <= at) cash += x.amt; else pendingCash += x.amt; }
    for (const p of Object.values(pos)) {
      p.avg = p.cost / p.qty / 1000; // nghìn đồng / cp, gồm phí mua
      p.settled = p.lots.filter(l => M.settleTime(l.day) <= at).reduce((s, l) => s + l.q, 0);
    }
    const open = a.orders.filter(OPEN);
    const reservedCash = open.filter(o => o.side === 'B').reduce((s, o) => s + o.price * (o.qty - o.filled) * 1000 * (1 + FEE), 0);
    const reservedQty = {}; open.filter(o => o.side === 'S').forEach(o => { reservedQty[o.sym] = (reservedQty[o.sym] || 0) + o.qty - o.filled; });
    return { cash, pendingCash, pos, closed, fees, reservedCash, reservedQty, buyingPower: cash - reservedCash };
  }

  // Báo giá cho phiên hiệu lực của lệnh (tham chiếu, trần, sàn)
  function quoteFor(sym) {
    const bars = D.bars(sym); if (!bars || !bars.length) return null;
    const meta = D.metaOf(sym), day = M.orderDay(), n = bars.length, last = bars[n - 1], lastDay = M.dayKey(last.time);
    let ref, refDay;
    if (lastDay >= day) { ref = n > 1 ? bars[n - 2].close : null; refDay = n > 1 ? M.dayKey(bars[n - 2].time) : null; }
    else { ref = last.close; refDay = lastDay; }
    if (meta.ex === 'UPCOM') { const r = D.upRef(sym, refDay); if (r) ref = r; }
    return { sym, meta, day, ref, refDay, ...M.priceLimits(ref, meta.ex), last: last.close, lastDay };
  }

  function validate(L, f) {
    const errs = [], q = quoteFor(f.sym);
    if (!q || !q.ref) return { ok: false, errs: ['No price data for this stock.'], q };
    const ex = q.meta.ex, tick = M.tickSize(f.price || q.ref, ex);
    if (!(f.price > 0)) errs.push('Enter a limit price.');
    else {
      if (!M.onTick(f.price, ex)) errs.push(`Price must match the tick size of ${F.v(tick * 1000)} VND.`);
      if (f.price > q.ceil + 1e-9 || f.price < q.floor - 1e-9) errs.push(`Price outside the trading band ${F.p(q.floor)} – ${F.p(q.ceil)}.`);
    }
    if (!(f.qty > 0) || f.qty % 100) errs.push('Quantity must be a multiple of 100 shares (round lot).');
    else if (f.qty > (M.MAX_QTY[ex] || 5e5)) errs.push(`Maximum ${F.v(M.MAX_QTY[ex])} shares per order.`);
    const value = (f.price || 0) * (f.qty || 0) * 1000, fee = value * FEE, tax = f.side === 'S' ? value * TAX : 0;
    let maxQty;
    if (f.side === 'B') {
      maxQty = f.price > 0 ? Math.max(0, Math.floor(L.buyingPower / (f.price * 1000 * (1 + FEE)) / 100) * 100) : 0;
      if (f.qty > 0 && value + fee > L.buyingPower + 0.5) errs.push(`Insufficient buying power. Required ${F.vnd(value + fee)}, available ${F.vnd(L.buyingPower)}.`);
    } else {
      const p = L.pos[f.sym]; maxQty = Math.max(0, (p ? p.settled : 0) - (L.reservedQty[f.sym] || 0));
      if (f.qty > maxQty) errs.push(!p ? 'You do not hold this stock.' : maxQty ? `Only ${F.v(maxQty)} shares available to sell.` : 'Shares are awaiting settlement (T+2) or already committed to sell orders.');
    }
    return { ok: !errs.length, errs, q, value, fee, tax, total: f.side === 'B' ? value + fee : value - fee - tax, maxQty, tick };
  }

  // ================= Khớp lệnh =================
  async function processOrders(a) {
    const t = M.now(); let changed = 0;
    const open = a.orders.filter(OPEN); if (!open.length) return 0;
    for (const o of open) {
      // tương thích dữ liệu cũ: đánh dấu nến đã xét theo lần khớp cuối
      if (o.lastBar == null) o.lastBar = o.fills.length ? Math.floor(Math.max(...o.fills.map(f => f.t)) / 60) * 60 : -1;
      // ngày hiệu lực hóa ra là ngày nghỉ → chuyển sang phiên giao dịch kế tiếp (không hủy lệnh)
      for (let g = 0; g < 30 && M.cal.days.length && t > M.vnSec(o.day, 15, 10) && !M.isTradingDay(o.day); g++) { o.day = M.nextTD(o.day); o.rolled = (o.rolled || 0) + 1; changed++; }
    }
    const groups = {};
    for (const o of open) if (t >= M.vnSec(o.day, 9, 0)) (groups[o.sym + '|' + o.day] = groups[o.sym + '|' + o.day] || []).push(o);
    for (const key of Object.keys(groups)) {
      const [sym, day] = key.split('|'), os = groups[key].sort((x, y) => x.placedAt - y.placedAt);
      const done = t > M.vnSec(day, 15, 10);
      let bars, src = 'minutes';
      try { bars = await D.intradayDay(sym, '1', day); } catch { continue; } // lỗi mạng: giữ nguyên, thử lại sau
      if (!bars.length && done) {
        try { bars = (await D.fetchBars(sym, 'D', M.vnSec(day) - 3600, M.vnSec(day) + 86400)).filter(b => M.dayKey(b.time) === day); src = 'days'; } catch { continue; }
      }
      // khối lượng mỗi nến đã dùng bởi các lệnh cùng mã (kể cả các lần xử lý trước)
      const used = new Map();
      os.forEach(o => o.fills.forEach(f => { const k = Math.floor(f.t / 60) * 60; used.set(k, (used.get(k) || 0) + f.q); }));
      for (const o of os) {
        const from = Math.ceil(o.placedAt / 60) * 60;
        const beforeOpen = o.placedAt < M.vnSec(day, 9, 0);
        for (const b of bars) {
          if (o.filled >= o.qty) break;
          if (b.time <= o.lastBar) continue;
          if (src === 'minutes' && b.time < from) continue;
          o.lastBar = b.time;
          const canOpen = src === 'minutes' || beforeOpen; // nến ngày: chỉ lệnh đặt trước giờ mở cửa mới được khớp giá mở
          let px = null;
          if (o.side === 'B') { if (canOpen && b.open <= o.price) px = b.open; else if (b.low < o.price) px = o.price; }
          else { if (canOpen && b.open >= o.price) px = b.open; else if (b.high > o.price) px = o.price; }
          if (px == null) continue;
          const bk = src === 'minutes' ? b.time : Math.floor(M.vnSec(day, 14, 45) / 60) * 60;
          const cap = Math.floor((b.volume * PART - (used.get(bk) || 0)) / 100) * 100;
          const q = Math.min(o.qty - o.filled, cap); if (q <= 0) continue;
          used.set(bk, (used.get(bk) || 0) + q);
          const v = px * q * 1000, fee = v * FEE, tax = o.side === 'S' ? v * TAX : 0, ft = bk + 59;
          a.trades.push({ t: ft, sym, side: o.side, px, q, fee, tax, oid: o.id });
          o.fills.push({ t: ft, px, q }); o.filled += q; o.src = src; changed++;
        }
        o.status = o.filled >= o.qty ? 'filled' : o.filled ? 'partial' : 'pending';
        if (OPEN(o) && done) { o.status = o.filled ? 'partial-expired' : 'expired'; changed++; }
      }
    }
    return changed;
  }

  function placeOrder(a, f) {
    const v = validate(ledger(a), f); if (!v.ok) return v;
    a.orders.unshift({ id: 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), sym: f.sym, side: f.side, price: f.price, qty: f.qty,
      filled: 0, fills: [], status: 'pending', placedAt: M.now(), day: v.q.day, lastBar: -1, strategy: f.strategy || '', reason: f.reason || '', planId: f.planId || null });
    D.track(f.sym);
    return v;
  }

  // ================= Hiệu suất =================
  async function navSeries(a) {
    const start = M.dayKey(a.createdAt), days = M.cal.days.filter(d => d >= start);
    if (!days.length) return [];
    const syms = [...new Set(a.trades.map(t => t.sym))], closes = {};
    for (const s of syms) { let b = D.bars(s); if (!b) { try { b = await D.ensure(s); } catch { b = []; } } closes[s] = new Map(b.map(x => [M.dayKey(x.time), x.close])); }
    const vni = new Map((D.bars('VNINDEX') || []).map(x => [M.dayKey(x.time), x.close]));
    const trades = a.trades.slice().sort((x, y) => x.t - y.t);
    let cash = a.initial, i = 0; const pos = {}, lastPx = {};
    return days.map(d => {
      const end = M.vnSec(d, 23, 59);
      while (i < trades.length && trades[i].t <= end) {
        const t = trades[i++], v = t.px * t.q * 1000; lastPx[t.sym] = t.px;
        if (t.side === 'B') { cash -= v + t.fee; pos[t.sym] = (pos[t.sym] || 0) + t.q; }
        else { cash += v - t.fee - t.tax; pos[t.sym] = (pos[t.sym] || 0) - t.q; }
      }
      let mv = 0;
      for (const [s, q] of Object.entries(pos)) { const c = closes[s] && closes[s].get(d); if (c != null) lastPx[s] = c; mv += q * (lastPx[s] || 0) * 1000; }
      return { day: d, nav: cash + mv, vni: vni.get(d) };
    });
  }
  function perf(L, series) {
    const by = new Map();
    L.closed.forEach(c => { const x = by.get(c.oid) || { pnl: 0, basis: 0 }; x.pnl += c.pnl; x.basis += c.basis; by.set(c.oid, x); });
    const rs = [...by.values()], wins = rs.filter(r => r.pnl > 0), losses = rs.filter(r => r.pnl <= 0);
    const gw = LP.sum(wins, r => r.pnl), gl = -LP.sum(losses, r => r.pnl);
    let peak = -Infinity, mdd = 0; const rets = [];
    series.forEach((p, i) => { peak = Math.max(peak, p.nav); mdd = Math.min(mdd, (p.nav - peak) / peak); if (i) rets.push(p.nav / series[i - 1].nav - 1); });
    const m = LP.mean(rets) || 0, sd = rets.length > 1 ? Math.sqrt(LP.sum(rets, r => (r - m) ** 2) / (rets.length - 1)) : 0;
    return {
      n: rs.length, winRate: rs.length ? wins.length / rs.length * 100 : null, pf: gl ? gw / gl : (gw ? Infinity : null),
      avgWin: wins.length ? gw / wins.length : null, avgLoss: losses.length ? -gl / losses.length : null,
      expectancy: rs.length ? (gw - gl) / rs.length : null, realized: gw - gl, mdd: mdd * 100,
      vol: rets.length >= 5 ? sd * Math.sqrt(250) * 100 : null, sharpe: rets.length >= 20 && sd ? m / sd * Math.sqrt(250) : null, sessions: series.length
    };
  }
  function valuation(L) {
    let mv = 0, cost = 0; const rows = [];
    for (const p of Object.values(L.pos)) {
      const s = D.snapOf(p.sym), px = s ? s.close : p.avg, v = px * p.qty * 1000; mv += v; cost += p.cost;
      rows.push({ sym: p.sym, qty: p.qty, settled: p.settled, avail: Math.max(0, p.settled - (L.reservedQty[p.sym] || 0)), pendingQ: p.qty - p.settled,
        avg: p.avg, px, chgDay: s && !s.noTrade ? s.pct : 0, mv: v, pnl: v - p.cost, pct: (v / p.cost - 1) * 100, cls: s ? M.priceClass(px, s) : '' });
    }
    return { mv, cost, rows, nav: L.cash + L.pendingCash + mv };
  }

  // ================= Giao diện =================
  const view = { orders: 'open' };
  const tk = Object.assign({ side: 'B', sym: 'FPT', price: null, qty: 100, strategy: '', reason: '', planId: null }, LS.get('paperTicket', {}));
  // One-shot prefill from another page (e.g. a trade plan): symbol, price, quantity, strategy, reason, plan id
  function takePrefill() {
    const p = LS.get('paperPrefill', null); if (!p) return false;
    LS.set('paperPrefill', null);
    Object.assign(tk, { side: p.side || 'B', sym: p.sym || tk.sym, price: p.price > 0 ? p.price : null, qty: p.qty > 0 ? p.qty : tk.qty, strategy: p.strategy || '', reason: p.reason || '', planId: p.planId || null });
    return true;
  }

  function setupPage(main, s) {
    main.innerHTML = `${U.pageHead('Paper trading', 'Practice with virtual funds separate from Finance and your real portfolio')}
      <section class="card" style="max-width:520px"><div class="card-h"><h3>Create paper trading account</h3></div><div class="card-b">
        <div class="grid g2"><div class="field"><label>Account name</label><input id="nName" value="Practice account"></div>
        <div class="field"><label>Virtual capital (VND)</label><input id="nCap" type="number" value="100000000" step="1000000"></div></div>
        <div class="row mt-s">${[50, 100, 200, 500].map(x => `<button class="chip" data-cap="${x * 1e6}">${x} million</button>`).join('')}</div>
        <button class="btn pri block mt" id="nGo">Create account</button>
        <div class="note info mt">Simulated trades and returns stay separate from real assets. Orders never reach the market.</div>
      </div></section>`;
    main.querySelectorAll('[data-cap]').forEach(b => b.onclick = () => { $('#nCap').value = b.dataset.cap; });
    $('#nGo').onclick = () => {
      const cap = +$('#nCap').value; if (!(cap >= 1e6)) return U.toast('Minimum capital is VND 1,000,000', 'err');
      const a = newAccount($('#nName').value.trim() || 'Account', cap); s.accounts.push(a); s.active = a.id; S.save(s); LP.pages.paper.render(main);
    };
  }

  LP.pages.paper = {
    title: 'Paper trading',
    render(main, arg) {
      let s = S.load();
      if (!acct(s)) { setupPage(main, s); return {}; }
      if (!takePrefill() && arg) { tk.sym = arg.toUpperCase(); tk.price = null; tk.planId = null; tk.reason = ''; }
      const ctx = { alive: true, busy: false };
      const a0 = acct(s);
      main.innerHTML = `<div id="pRoot">
        ${U.pageHead('Paper trading', `Virtual funds · created ${F.dt(a0.createdAt)} · separate from real assets`, `
          <select id="accSel">${s.accounts.map(x => `<option value="${x.id}" ${x.id === a0.id ? 'selected' : ''}>${esc(x.name)}${x.archived ? ' (archived)' : ''}</option>`).join('')}</select>
          <button class="btn" id="accNew">New account</button><button class="btn" id="accReset" title="Archive the current account and start over">Reset capital</button>`)}
        <div class="kpis" id="pKpi"></div>
        <div class="grid g31 mt">
          <div class="stack">
            ${U.card('Paper portfolio', '<div id="pPos"></div>', { flush: true })}
            ${U.card('Order book', '<div id="pOrd"></div>', { flush: true, actions: U.seg('ordv', [['open', 'Pending'], ['all', 'All']], view.orders) + `<button class="btn sm" id="pCheck">${U.icon('refresh')} Check fills</button>` })}
            ${U.card('Trade history', '<div id="pFill"></div>', { flush: true })}
          </div>
          <div class="stack">
            ${U.card('Place limit order (LO)', ticketHtml(), { id: 'ticketCard' })}
            ${U.card('Equity curve vs VN-Index', '<div class="chart md" id="pNav"></div>')}
            ${U.card('Trading performance', '<div id="pPerf"></div>')}
          </div>
        </div>
        <div class="note mt">Conservative fill model. Only minute bars <b>after</b> order placement qualify. Buys fill at the open if it is at or below the limit, or at the limit if the low is strictly below it. The reverse applies to sells. Fills are capped at ${PART * 100}% of bar volume. Without order book data, these are estimates. Fee ${F.n(FEE * 100, 2)}% per side, sales tax ${F.n(TAX * 100, 1)}%, T+2 settlement.</div></div>`;

      $('#accSel').onchange = e => { const st = S.load(); st.active = e.target.value; S.save(st); LP.pages.paper.render(main); };
      $('#accNew').onclick = () => { const cap = +prompt('Virtual capital for the new account (VND):', '100000000'); if (!(cap >= 1e6)) return; const st = S.load(); const n = newAccount('Account ' + (st.accounts.length + 1), cap); st.accounts.push(n); st.active = n.id; S.save(st); LP.pages.paper.render(main); };
      $('#accReset').onclick = () => {
        const st = S.load(), a = acct(st); const cap = +prompt('Reset archives the current account. Enter new starting capital (VND):', String(a.initial)); if (!(cap >= 1e6)) return;
        a.archived = true; const base = a.name.replace(/ v\d+$/, ''); const n = newAccount(`${base} v${st.accounts.filter(x => x.name.replace(/ v\d+$/, '') === base).length + 1}`, cap);
        st.accounts.push(n); st.active = n.id; S.save(st); LP.pages.paper.render(main);
      };
      U.onSeg(main, 'ordv', v => { view.orders = v; refresh(); });
      $('#pCheck').onclick = () => check(true);
      $('#pRoot').onclick = e => {
        const c = e.target.closest('[data-cancel]');
        if (c) { const st = S.load(), a = acct(st), o = a.orders.find(x => x.id === c.dataset.cancel); if (o && OPEN(o)) { o.status = o.filled ? 'partial-cancelled' : 'cancelled'; o.cancelledAt = M.now(); S.save(st); U.toast('Order canceled ' + o.sym); refresh(); evalTk(); } return; }
        const sb = e.target.closest('[data-sellall]');
        if (sb) { tk.side = 'S'; tk.sym = sb.dataset.sellall; tk.qty = +sb.dataset.q; tk.price = null; bindTicket(main, true); $('#ticketCard').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      };

      bindTicket(main, false);
      async function check(manual) {
        if (ctx.busy) return; ctx.busy = true;
        try {
          const st = S.load(), a = acct(st);
          const n = await processOrders(a);
          if (n) { S.save(st); U.toast(`Received ${n} fill updates`, 'ok'); }
          else if (manual) U.toast('No changes');
        } finally { ctx.busy = false; }
        if (ctx.alive) { refresh(); evalTk(); }
      }
      async function refresh() {
        const a = acct(S.load()), L = ledger(a), val = valuation(L);
        renderPositions(L, val); renderOrders(a); renderFills(a, L);
        const series = await navSeries(a); if (!ctx.alive) return;
        const pf = perf(L, series); renderKpi(a, L, val, pf, series); renderPerf(pf, L); renderNav(a, series);
      }
      refresh(); check(false);
      return { update: () => { if (ctx.alive) check(false); }, destroy: () => { ctx.alive = false; } };
    }
  };

  // ---------- KPI ----------
  function renderKpi(a, L, val, pf, series) {
    const ret = (val.nav / a.initial - 1) * 100;
    const v0 = series.find(p => p.vni)?.vni, v1 = [...series].reverse().find(p => p.vni)?.vni;
    const vRet = v0 && v1 ? (v1 / v0 - 1) * 100 : null, unreal = val.mv - val.cost;
    const tile = (l, v, s = '') => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
    $('#pKpi').innerHTML =
      tile('Net asset value (NAV)', F.vnd(val.nav), `<span class="${cls(ret)}">${F.pct(ret)}</span> <span class="mute2">vs initial capital ${F.money(a.initial)}</span>`) +
      tile('Buying power', F.vnd(L.buyingPower), `<span class="mute2">Unsettled (T+2) ${F.money(L.pendingCash)} · Reserved ${F.money(L.reservedCash)}</span>`) +
      tile('Unrealized P&L', `<span class="${cls(unreal)}">${F.vnd(unreal)}</span>`, `<span class="mute2">Holdings value ${F.money(val.mv)}</span>`) +
      tile('Realized P&L', `<span class="${cls(pf.realized)}">${F.vnd(pf.realized)}</span>`, `<span class="mute2">Fees and taxes paid ${F.money(L.fees)}</span>`) +
      tile('vs VN-Index over the same period', `<span class="${cls(ret)}">${F.pct(ret)}</span> <span class="mute2 small">vs</span> <span class="${cls(vRet)}">${F.pct(vRet)}</span>`, `<span class="mute2">Difference ${vRet != null ? F.sgn(ret - vRet) + ' pp' : '—'}</span>`) +
      tile('Win rate · PF', `${pf.winRate != null ? F.n(pf.winRate, 0) + '%' : '—'} <span class="mute2 small">·</span> ${pf.pf === Infinity ? '∞' : F.n(pf.pf)}`, `<span class="mute2">${pf.n} closed sell orders · MDD ${F.n(pf.mdd, 1)}%</span>`);
  }
  function renderPerf(pf, L) {
    $('#pPerf').innerHTML = `<div class="kv">
      <span>Closed sell orders</span><span>${pf.n}</span>
      <span class="tip" title="Profitable sell orders / total sell orders, combining fills from the same order">Win rate</span><span>${pf.winRate != null ? F.n(pf.winRate, 1) + '%' : '—'}</span>
      <span class="tip" title="Gross profit / gross loss. >1 indicates a net profit">Profit factor</span><span>${pf.pf === Infinity ? '∞' : F.n(pf.pf)}</span>
      <span>Avg. profit / avg. loss per trade</span><span><span class="up">${F.money(pf.avgWin)}</span> / <span class="down">${F.money(pf.avgLoss)}</span></span>
      <span class="tip" title="Average net profit or loss per sell order">Expectancy per trade</span><span class="${cls(pf.expectancy)}">${F.money(pf.expectancy)}</span>
      <span class="tip" title="Largest peak-to-trough decline in NAV based on session closing prices">Maximum drawdown (MDD)</span><span class="down">${F.n(pf.mdd, 2)}%</span>
      <span class="tip" title="Standard deviation of daily returns × √250 (minimum 5 sessions)">Annualized volatility</span><span>${pf.vol != null ? F.n(pf.vol, 1) + '%' : '—'}</span>
      <span class="tip" title="Mean daily return / standard deviation × √250, assuming a zero risk-free rate (minimum 20 sessions)">Sharpe</span><span>${pf.sharpe != null ? F.n(pf.sharpe) : '—'}</span>
      <span>Total fees and taxes</span><span>${F.vnd(L.fees)}</span>
      <span>Sessions tracked</span><span>${pf.sessions}</span></div>`;
  }
  let navChart = null;
  function renderNav(a, series) {
    const el = $('#pNav'); if (!el) return;
    if (navChart) { try { navChart.remove(); } catch { } navChart = null; }
    if (!series.length) { el.innerHTML = U.empty('No trading sessions since account creation.'); return; }
    const c = navChart = U.chart(el, { rightPriceScale: { scaleMargins: { top: 0.15, bottom: 0.1 } } }); if (!c) return;
    const sr = c.addAreaSeries({ lineColor: '#4B9EFF', topColor: 'rgba(75,158,255,.22)', bottomColor: 'rgba(75,158,255,0)', lineWidth: 2, title: 'NAV', priceFormat: { type: 'price', precision: 0, minMove: 1 } });
    sr.setData(series.map(p => ({ time: p.day, value: p.nav })));
    sr.createPriceLine({ price: a.initial, color: '#E8BA54', lineStyle: 2, lineWidth: 1, title: 'Capital' });
    const v0 = series.find(p => p.vni)?.vni;
    if (v0) c.addLineSeries({ color: '#7D8FA3', lineWidth: 1, lineStyle: 2, title: 'VN-Index', priceLineVisible: false, lastValueVisible: false, priceFormat: { type: 'price', precision: 0, minMove: 1 } })
      .setData(series.filter(p => p.vni).map(p => ({ time: p.day, value: a.initial * p.vni / v0 })));
    c.timeScale().fitContent();
  }

  // ---------- Bảng ----------
  function renderPositions(L, val) {
    $('#pPos').innerHTML = U.table([
      LP.cols.sym(),
      { k: 'qty', t: 'Total vol.', n: 1, f: r => F.v(r.qty) },
      { k: 'avail', t: 'Available', n: 1, f: r => F.v(r.avail), tip: 'Settled (T+2) and available for sale' },
      { k: 'pendingQ', t: 'Unsettled', n: 1, f: r => r.pendingQ ? F.v(r.pendingQ) : '—' },
      { k: 'avg', t: 'Cost basis', n: 1, f: r => F.p(r.avg), tip: 'Weighted average including purchase fees' },
      { k: 'px', t: 'Market price', n: 1, cls: r => r.cls, f: r => F.p(r.px) },
      { k: 'mv', t: 'Value', n: 1, f: r => F.money(r.mv) },
      { k: 'w', t: 'Share', n: 1, sv: r => r.mv, f: r => F.n(r.mv / val.nav * 100, 1) + '%' },
      { k: 'pnl', t: 'P&L', n: 1, cls: r => cls(r.pnl), f: r => `${F.money(r.pnl)} <span class="small">(${F.pct(r.pct)})</span>` },
      { k: 'x', t: '', nosort: 1, f: r => r.avail ? `<button class="btn sm" data-sellall="${r.sym}" data-q="${r.avail}">Sell</button>` : '' }
    ], val.rows, { id: 'pPos', sort: 'mv', empty: 'No holdings yet' });
  }
  function renderOrders(a) {
    const rows = view.orders === 'open' ? a.orders.filter(OPEN) : a.orders;
    $('#pOrd').innerHTML = U.table([
      { k: 'placedAt', t: 'Placed', f: r => F.dt(r.placedAt) },
      { k: 'day', t: 'Session', f: r => F.day(r.day) + (r.rolled ? ' <span class="badge" title="Rolled to the next trading session due to a holiday">↷</span>' : '') },
      LP.cols.sym(),
      { k: 'side', t: 'Side', cls: r => r.side === 'B' ? 'up b' : 'down b', f: r => r.side === 'B' ? 'BUY' : 'SELL' },
      { k: 'price', t: 'Price', n: 1, f: r => F.p(r.price) },
      { k: 'qty', t: 'Order qty.', n: 1, f: r => F.v(r.qty) },
      { k: 'filled', t: 'Filled', n: 1, f: r => F.v(r.filled) },
      { k: 'avgpx', t: 'Avg. fill price', n: 1, sv: r => r.filled ? LP.sum(r.fills, f => f.px * f.q) / r.filled : null, f: r => r.filled ? F.p(LP.sum(r.fills, f => f.px * f.q) / r.filled) : '—' },
      { k: 'status', t: 'Status', f: r => `<span class="badge ${ST[r.status]?.[1] || ''}">${ST[r.status]?.[0] || r.status}</span>${r.src === 'days' || r.src === 'ngày' ? ' <span class="small mute2" title="No minute bars available. Using daily bars for fills.">(daily bars)</span>' : ''}${r.planId ? ' <span class="badge info" title="Placed from a trade plan">plan</span>' : ''}` },
      { k: 'strategy', t: 'Strategy · rationale', f: r => `<span class="clip" title="${esc([r.strategy, r.reason].filter(Boolean).join(' — '))}">${esc([r.strategy, r.reason].filter(Boolean).join(' — ')) || '<span class="mute2">—</span>'}</span>` },
      { k: 'x', t: '', nosort: 1, f: r => OPEN(r) ? `<button class="btn sm" data-cancel="${r.id}">Cancel</button>` : '' }
    ], rows, { id: 'pOrd', sort: 'placedAt', empty: view.orders === 'open' ? 'No pending orders' : 'No orders yet', maxH: '340px' });
  }
  function renderFills(a, L) {
    const pnl = new Map(L.closed.map(c => [c.t + '|' + c.oid, c.pnl]));
    $('#pFill').innerHTML = U.table([
      { k: 't', t: 'Fill time', f: r => F.dt(r.t) }, LP.cols.sym(),
      { k: 'side', t: 'Side', cls: r => r.side === 'B' ? 'up b' : 'down b', f: r => r.side === 'B' ? 'BUY' : 'SELL' },
      { k: 'px', t: 'Price', n: 1, f: r => F.p(r.px) }, { k: 'q', t: 'Vol.', n: 1, f: r => F.v(r.q) },
      { k: 'val', t: 'Value', n: 1, sv: r => r.px * r.q, f: r => F.money(r.px * r.q * 1000) },
      { k: 'fee', t: 'Fees + taxes', n: 1, sv: r => r.fee + r.tax, f: r => F.vnd(r.fee + r.tax) },
      { k: 'pnl', t: 'Realized P&L', n: 1, sv: r => pnl.get(r.t + '|' + r.oid), cls: r => cls(pnl.get(r.t + '|' + r.oid)), f: r => r.side === 'S' ? F.money(pnl.get(r.t + '|' + r.oid)) : '' }
    ], a.trades, { id: 'pFill', sort: 't', empty: 'No fills yet', maxH: '320px' });
  }

  // ---------- Phiếu lệnh ----------
  function ticketHtml() {
    const syms = M.UNIVERSE.map(m => m.sym);
    return `<div class="ticket">
      ${U.seg('side', [['B', 'BUY'], ['S', 'SELL']], tk.side, 'buysell full')}
      <div class="grid g2 mt-s">
        <div class="field"><label>Ticker</label><input id="tSym" list="tList" value="${esc(tk.sym)}" autocomplete="off" style="text-transform:uppercase"><datalist id="tList">${syms.map(s => `<option value="${s}">`).join('')}</datalist></div>
        <div class="field"><label>Trading session</label><div class="ro" id="tDay">—</div></div>
      </div>
      <div class="tq" id="tQuote"></div>
      <div class="field"><label>Limit price (thousand VND)</label>
        <div class="stepper"><button type="button" data-pstep="-1">−</button><input id="tPx" type="number" step="any" inputmode="decimal"><button type="button" data-pstep="1">+</button></div>
        <div class="row chips" id="tPxChips"></div></div>
      <div class="field mt-s"><label>Quantity (shares)</label>
        <div class="stepper"><button type="button" data-qstep="-1">−</button><input id="tQty" type="number" step="100" inputmode="numeric" value="${tk.qty || 100}"><button type="button" data-qstep="1">+</button></div>
        <div class="row chips">${[25, 50, 75, 100].map(p => `<button type="button" class="chip" data-qpct="${p}">${p === 100 ? 'Maximum' : p + '%'}</button>`).join('')}</div></div>
      <div class="grid g2 mt-s">
        <div class="field"><label>Strategy</label><input id="tStr" list="strList" value="${esc(tk.strategy || '')}" placeholder="vd: MA20/50"><datalist id="strList"></datalist></div>
        <div class="field"><label>Rationale (journal)</label><input id="tWhy" value="${esc(tk.reason || '')}" placeholder="Thesis, stop price…"></div>
      </div>
      <div class="tsum" id="tSum"></div>
      <div id="tErr" class="terr"></div>
      <button type="button" id="tGo" class="btn buy block">Place buy order</button>
    </div>`;
  }
  let evalTk = () => null;
  function bindTicket(main, fromOutside) {
    const card = $('#ticketCard'); if (!card) return;
    if (fromOutside) { card.querySelector('.card-b').innerHTML = ticketHtml(); }
    const a = () => acct(S.load());
    const strategies = [...new Set(a().orders.map(o => o.strategy).filter(Boolean))];
    $('#strList').innerHTML = strategies.map(x => `<option value="${esc(x)}">`).join('');
    U.onSeg(card, 'side', v => { tk.side = v; evalTk(); });
    const read = () => { tk.sym = $('#tSym').value.trim().toUpperCase(); tk.price = parseFloat($('#tPx').value); tk.qty = parseInt($('#tQty').value, 10); tk.strategy = $('#tStr').value.trim(); LS.set('paperTicket', { side: tk.side, sym: tk.sym, qty: tk.qty, strategy: tk.strategy }); };
    evalTk = () => {
      if (!$('#tSym')) return null;
      read();
      const L = ledger(a()), v = validate(L, tk), q = v.q;
      $('#tDay').innerHTML = q ? `${F.day(q.day)}${q.day !== M.dayKey(M.now()) ? ' <span class="mute2 small">(next session)</span>' : ''}` : '—';
      $('#tQuote').innerHTML = q ? `<div><span>Ref.</span><b class="ref">${F.p(q.ref)}</b></div><div><span>Ceiling</span><b class="ceil">${F.p(q.ceil)}</b></div><div><span>Floor</span><b class="floor">${F.p(q.floor)}</b></div><div><span>Last price</span><b class="${M.priceClass(q.last, q)}">${F.p(q.last)}</b></div>` : '';
      $('#tPxChips').innerHTML = q ? [['Floor', q.floor, 'floor'], ['Ref.', q.ref, 'ref'], ['Last price', M.roundTick(q.last, q.meta.ex), ''], ['Ceiling', q.ceil, 'ceil']].map(([l, p, c]) => `<button type="button" class="chip ${c}" data-px="${p}">${l} ${F.p(p)}</button>`).join('') : '';
      const sideB = tk.side === 'B';
      $('#tSum').innerHTML = `<div class="kv">
        <span>${sideB ? 'Buying power' : 'Available shares'}</span><span>${sideB ? F.vnd(L.buyingPower) : F.v(v.maxQty || 0)}</span>
        <span>Max. qty.</span><span>${F.v(v.maxQty || 0)}</span>
        <span>Order value</span><span>${F.vnd(v.value || 0)}</span>
        <span>Fees ${F.n(FEE * 100, 2)}%${sideB ? '' : ` + tax ${F.n(TAX * 100, 1)}%`}</span><span>${F.vnd((v.fee || 0) + (v.tax || 0))}</span>
        <span><b>${sideB ? 'Required funds' : 'Proceeds (T+2)'}</b></span><span><b>${F.vnd(v.total || 0)}</b></span></div>`;
      $('#tErr').innerHTML = (tk.price > 0 && tk.qty > 0) ? v.errs.map(e => `<div>• ${esc(e)}</div>`).join('') : '';
      const go = $('#tGo'); go.className = 'btn block ' + (sideB ? 'buy' : 'sell'); go.disabled = !v.ok;
      go.textContent = `Place order ${sideB ? 'BUY' : 'SELL'}${v.ok ? ` ${F.v(tk.qty)} ${tk.sym} @ ${F.p(tk.price)}` : ''}`;
      return v;
    };
    let symToken = 0;
    const loadSym = async (resetPrice) => {
      const my = ++symToken; read();
      if (!/^[A-Z0-9]{3,10}$/.test(tk.sym)) { evalTk(); return; }
      $('#tQuote').innerHTML = '<span class="mute2 small">Loading prices…</span>';
      try { await D.ensure(tk.sym, { trackIt: false }); const q0 = quoteFor(tk.sym); if (q0 && q0.meta.ex === 'UPCOM') await D.loadUpRef(tk.sym, q0.refDay).catch(() => null); } catch { }
      if (my !== symToken) return;
      const q = quoteFor(tk.sym);
      if (q && (resetPrice || !(tk.price > 0))) { const p = Math.min(q.ceil, Math.max(q.floor, M.roundTick(q.last, q.meta.ex))); $('#tPx').value = p; }
      evalTk();
    };
    $('#tSym').onchange = () => loadSym(true);
    $('#tPx').oninput = evalTk; $('#tQty').oninput = evalTk; $('#tStr').oninput = evalTk;
    card.querySelectorAll('[data-pstep]').forEach(b => b.onclick = () => {
      const q = quoteFor(tk.sym); if (!q) return; let p = parseFloat($('#tPx').value) || q.last; const dir = +b.dataset.pstep;
      p = dir > 0 ? p + M.tickSize(p, q.meta.ex) : p - M.tickSize(p - 1e-6, q.meta.ex);
      $('#tPx').value = Math.min(q.ceil, Math.max(q.floor, M.roundTick(p, q.meta.ex))); evalTk();
    });
    card.querySelectorAll('[data-qstep]').forEach(b => b.onclick = () => { const v = Math.max(100, (Math.floor((parseInt($('#tQty').value, 10) || 0) / 100) + +b.dataset.qstep) * 100); $('#tQty').value = v; evalTk(); });
    card.onclick = e => {
      const px = e.target.closest('[data-px]'); if (px) { $('#tPx').value = px.dataset.px; evalTk(); return; }
      const qp = e.target.closest('[data-qpct]'); if (qp) { const v = evalTk(); if (v) { $('#tQty').value = Math.max(0, Math.floor((v.maxQty || 0) * +qp.dataset.qpct / 100 / 100) * 100); evalTk(); } }
    };
    $('#tGo').onclick = () => {
      const st = S.load(), ac = acct(st); read(); const f = { ...tk, reason: $('#tWhy').value.trim() };
      const v = placeOrder(ac, f);
      if (!v.ok) return U.toast(v.errs[0], 'err');
      S.save(st); $('#tWhy').value = ''; tk.reason = ''; tk.planId = null;
      U.toast(`Order placed ${f.side === 'B' ? 'buying' : 'selling'} ${F.v(f.qty)} ${f.sym} @ ${F.p(f.price)} · session ${F.day(v.q.day)}`, 'ok');
      view.orders = 'open'; LP.bus.emit('paper-changed'); // làm mới các bảng, giữ nguyên phiếu lệnh
      evalTk();
    };
    if (fromOutside) { $('#tQty').value = tk.qty; }
    $('#tPx').value = tk.price > 0 ? tk.price : '';
    loadSym(!(tk.price > 0));
  }

  // Cho phép phiếu lệnh yêu cầu làm mới bảng sau khi đặt lệnh
  LP.bus.on('paper-changed', () => { const m = document.getElementById('main'); if (location.hash.startsWith('#/paper') && m) { const u = LP.app && LP.app.current(); u && u.update && u.update(); } });

  // Hàm nội bộ cho kiểm thử (không ghi dữ liệu)
  window.PAPER = { ledger, validate, quoteFor, processOrders, navSeries, perf, newAccount, placeOrder };
})();
