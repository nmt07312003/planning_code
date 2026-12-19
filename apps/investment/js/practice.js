/* V3 · Trading practice: Market replay, Trade plans, Trading journal.
   Virtual money only – nothing here touches the real portfolio or ever becomes a real order. */
(function () {
  const LP = window.LP, D = LP.data, M = LP.mkt, I = window.IND, F = LP.F, U = LP.ui, esc = LP.esc, cls = LP.cls, LS = LP.LS;
  const $ = U.$, FEE = 0.0015, TAX = 0.001;
  const tile = (l, v, s = '') => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
  const today = () => M.dayKey(M.now());
  const num = v => { const x = parseFloat(v); return Number.isFinite(x) ? x : null; };
  const symList = () => `<datalist id="pxSyms">${M.UNIVERSE.map(m => `<option value="${m.sym}">${esc(m.name)}</option>`).join('')}</datalist>`;

  // =====================================================================================
  // MARKET REPLAY – step through real history one session at a time; decisions are made after the close
  // and executed at the next session's open, so the future is never visible.
  // =====================================================================================
  const RP = { load: () => LS.get('replay', { sessions: [], active: null }), save: s => LS.set('replay', s) };
  const histCache = new Map();
  async function replayBars(sym) {
    if (histCache.has(sym)) return histCache.get(sym);
    const b = await D.history(sym); histCache.set(sym, b); return b;
  }
  const idxOf = (bars, day) => { let lo = 0, hi = bars.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (M.dayKey(bars[m].time) <= day) { r = m; lo = m + 1; } else hi = m - 1; } return r; };

  // The provider's rolling window may move between visits. Only translate an intact span.
  function alignReplay(s, bars) {
    const start = idxOf(bars, s.startDay), end = idxOf(bars, s.day);
    if (start < 0 || end < start || M.dayKey(bars[start].time) !== s.startDay ||
        M.dayKey(bars[end].time) !== s.day || end - start !== s.idx - s.startIdx) return null;
    const shift = start - s.startIdx;
    if (s.trades.some(t => t.i < s.startIdx || t.i > s.idx ||
        (t.day && t.day !== M.dayKey(bars[t.i + shift].time)))) return null;
    return shift ? { ...s, startIdx: start, idx: end, trades: s.trades.map(t => ({ ...t, i: t.i + shift })) } : s;
  }

  // Replays a session's executions up to bar index `upto`: cash, holdings (with T+2 lots), realised P&L, equity curve
  function simulate(s, bars, upto) {
    let cash = s.capital, qty = 0, cost = 0, realized = 0, fees = 0; const lots = [], eq = [], rounds = [];
    const ex = s.trades.slice().sort((a, b) => a.i - b.i || (a.side === 'S' ? -1 : 1));
    let k = 0; const i0 = s.startIdx;
    for (let i = i0; i <= upto; i++) {
      while (k < ex.length && ex[k].i === i) {
        const t = ex[k++], v = t.px * t.q * 1000; fees += t.fee + t.tax;
        if (t.side === 'B') { cash -= v + t.fee; qty += t.q; cost += v + t.fee; lots.push({ q: t.q, i }); }
        else {
          const q = Math.min(t.q, qty), basis = qty ? cost / qty * q : 0, net = v - t.fee - t.tax;
          cash += net; realized += net - basis; rounds.push({ i, day: M.dayKey(bars[i].time), q, pnl: net - basis, ret: basis ? (net / basis - 1) * 100 : null, why: t.why });
          qty -= q; cost -= basis; let r = q; for (const l of lots) { const x = Math.min(l.q, r); l.q -= x; r -= x; if (!r) break; }
        }
      }
      eq.push({ time: bars[i].time, value: cash + qty * bars[i].close * 1000 });
    }
    const last = bars[upto].close;
    // T+2: shares bought on session i can be sold from session i+2
    const sellable = at => lots.filter(l => l.q > 0 && l.i <= at - 2).reduce((a, l) => a + l.q, 0);
    return { cash, qty, settled: sellable(upto + 1), sellable, avg: qty ? cost / qty / 1000 : null, cost, realized, fees, eq, rounds, equity: cash + qty * last * 1000, last };
  }
  // Move one session forward: fill the queued order at the open, then check the stop-loss on that bar
  function stepOnce(s, bars) {
    const j = s.idx + 1; if (j >= bars.length) return false;
    const b = bars[j], st = simulate(s, bars, s.idx), firstFill = s.trades.length;
    if (s.queued) {
      const o = s.queued; s.queued = null;
      if (o.side === 'B') {
        const max = Math.floor(st.cash / (b.open * 1000 * (1 + FEE)) / 100) * 100, q = Math.min(o.q, max);
        if (q > 0) { const v = b.open * q * 1000; s.trades.push({ i: j, side: 'B', px: b.open, q, fee: v * FEE, tax: 0, why: 'order' }); if (o.stop > 0) s.stop = o.stop; }
      } else {
        const q = Math.min(o.q, st.sellable(j));
        if (q > 0) { const v = b.open * q * 1000; s.trades.push({ i: j, side: 'S', px: b.open, q, fee: v * FEE, tax: v * TAX, why: 'order' }); }
      }
    }
    const after = simulate(s, bars, j), q = after.sellable(j);   // holdings after this bar's open fill; same-day buys are not settled
    if (s.stop > 0 && q > 0 && b.low <= s.stop) {
      const px = Math.min(b.open, s.stop), v = px * q * 1000;
      s.trades.push({ i: j, side: 'S', px, q, fee: v * FEE, tax: v * TAX, why: 'stop' });
    }
    if (simulate(s, bars, j).qty === 0) s.stop = null;
    s.idx = j; s.day = M.dayKey(b.time);
    for (let k = firstFill; k < s.trades.length; k++) s.trades[k].day = s.day;
    return true;
  }

  let rpTimer = null;
  LP.pages.replay = {
    title: 'Market replay',
    render(main) {
      const state = RP.load(), s = state.sessions.find(x => x.id === state.active && !x.finished);
      if (!s) { replaySetup(main); return {}; }
      const ctx = { alive: true, chart: null };
      replayView(main, s.id, ctx);
      const key = e => { if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; if (e.key === 'ArrowRight') { e.preventDefault(); const b = $('#rpNext'); if (b) b.click(); } };
      document.addEventListener('keydown', key);
      return { destroy() { ctx.alive = false; clearInterval(rpTimer); rpTimer = null; document.removeEventListener('keydown', key); } };
    }
  };

  function replaySetup(main) {
    const state = RP.load(), done = state.sessions.filter(x => x.finished).slice().reverse();
    main.innerHTML = `${U.pageHead('Market replay', 'Trade real history one session at a time without seeing the future. You decide after each close; orders fill at the next session\'s open.')}
      <div class="grid g2">
        ${U.card('Start a replay', `<div class="stack" style="gap:12px">
          <div class="grid g2"><div class="field"><label>Symbol</label><input id="rpSym" list="pxSyms" value="${esc(LS.get('lastStock', 'FPT'))}" style="text-transform:uppercase">${symList()}</div>
          <div class="field"><label>Virtual capital (₫)</label><input id="rpCap" type="number" value="100000000" step="1000000"></div></div>
          <div class="grid g2"><div class="field"><label>Start</label><select id="rpMode"><option value="rand">Random date (recommended)</option><option value="date">Pick a date</option></select></div>
          <div class="field"><label>Start date</label><input id="rpDate" type="date" disabled></div></div>
          <label class="row small"><input type="checkbox" id="rpBlind" checked> Blind mode – hide the symbol and dates until the end (reduces hindsight bias)</label>
          <button class="btn pri block" id="rpGo">Start replay</button>
          <div class="small mute2">Uses up to 6 years of adjusted daily bars from VNDirect. At least 120 sessions are shown before the start so indicators have history. Fees ${F.n(FEE * 100, 2)}%/side, sales tax ${F.n(TAX * 100, 1)}%, shares can be sold from T+2.</div>
        </div>`)}
        ${U.card('Finished replays', done.length ? U.table([
          { k: 'sym', t: 'Symbol', cls: () => 'sym', f: r => r.sym },
          { k: 'startDay', t: 'Period', f: r => `${F.day(r.startDay)} → ${F.day(r.day)}` },
          { k: 'n', t: 'Sessions', n: 1, sv: r => r.idx - r.startIdx, f: r => r.idx - r.startIdx },
          { k: 'ret', t: 'Return', n: 1, cls: r => cls(r.result && r.result.ret), sv: r => r.result && r.result.ret, f: r => F.pct(r.result && r.result.ret) },
          { k: 'bh', t: 'Buy & hold', n: 1, cls: r => cls(r.result && r.result.bh), sv: r => r.result && r.result.bh, f: r => F.pct(r.result && r.result.bh) },
          { k: 'tr', t: 'Trades', n: 1, sv: r => r.result && r.result.trades, f: r => r.result ? r.result.trades : '—' },
          { k: 'x', t: '', nosort: 1, f: r => `<button class="btn sm ghost" data-rpdel="${r.id}" title="Delete">${U.icon('x')}</button>` }
        ], done, { id: 'rpDone', nav: false, sort: 'startDay' }) : U.empty('No finished replays yet.'), { flush: true })}
      </div>`;
    $('#rpMode').onchange = e => { $('#rpDate').disabled = e.target.value !== 'date'; };
    main.onclick = e => { const d = e.target.closest('[data-rpdel]'); if (!d) return; if (!confirm('Delete this replay result?')) return; const st = RP.load(); st.sessions = st.sessions.filter(x => x.id !== d.dataset.rpdel); RP.save(st); replaySetup(main); };
    $('#rpGo').onclick = async () => {
      const sym = $('#rpSym').value.trim().toUpperCase(), cap = num($('#rpCap').value);
      if (!/^[A-Z0-9]{3,10}$/.test(sym)) return U.toast('Invalid symbol', 'err');
      if (!(cap >= 1e6)) return U.toast('Minimum capital is 1,000,000 ₫', 'err');
      $('#rpGo').disabled = true;
      let bars; try { bars = await replayBars(sym); } catch { bars = []; }
      if (bars.length < 260) { $('#rpGo').disabled = false; return U.toast('Not enough history for this symbol', 'err'); }
      let i0;
      if ($('#rpMode').value === 'date') { i0 = idxOf(bars, $('#rpDate').value || ''); if (i0 < 120 || i0 > bars.length - 20) { $('#rpGo').disabled = false; return U.toast('Pick a date with at least 120 sessions before it and 20 after it', 'err'); } }
      else i0 = 120 + Math.floor(Math.random() * (bars.length - 120 - 60));
      const st = RP.load(), s = { id: LP.uid('r'), sym, capital: cap, blind: $('#rpBlind').checked, startIdx: i0, idx: i0, startDay: M.dayKey(bars[i0].time), day: M.dayKey(bars[i0].time), trades: [], queued: null, stop: null, createdAt: M.now(), finished: false };
      st.sessions.push(s); st.active = s.id; RP.save(st); LP.pages.replay.render(main);
    };
  }

  async function replayView(main, id, ctx) {
    main.innerHTML = U.skel(3);
    const st0 = RP.load(), s0 = st0.sessions.find(x => x.id === id);
    let bars; try { bars = await replayBars(s0.sym); } catch { bars = []; }
    if (!ctx.alive) return;
    const get = () => RP.load().sessions.find(x => x.id === id);
    const put = s => { const st = RP.load(), k = st.sessions.findIndex(x => x.id === id); st.sessions[k] = s; RP.save(st); };
    const name = s => s.blind ? 'Hidden symbol' : s.sym;
    const saved = get();
    if (!saved) return;
    const aligned = alignReplay(saved, bars);
    if (!aligned) {
      main.innerHTML = U.empty('The available history no longer matches this replay. Your session is saved. Reload to retry.') +
        '<button class="btn" id="rpNew">Start a separate replay</button>';
      $('#rpNew').onclick = () => replaySetup(main);
      return;
    }
    if (aligned !== saved) put(aligned);
    main.innerHTML = `${U.pageHead('Market replay', '<span id="rpSub"></span>', `<button class="btn" id="rpQuit">Abandon</button><button class="btn pri" id="rpEnd">Finish & reveal</button>`)}
      <div class="kpis" id="rpKpi"></div>
      <div class="grid g31 mt">
        <section class="card"><header class="card-h"><h3 id="rpTitle"></h3><div class="card-a">
          <button class="btn sm" id="rpNext" title="Next session (→ key)">Next ›</button><button class="btn sm" data-rpn="5">+5</button><button class="btn sm" data-rpn="20">+20</button><button class="btn sm" id="rpPlay">▶ Play</button></div></header>
          <div class="card-b" style="padding:6px"><div class="chart" id="rpChart"></div><div class="chart sm" id="rpRsi"></div></div></section>
        <div class="stack">
          ${U.card('Order for the next open', `<div class="ticket">${U.seg('rpSide', [['B', 'BUY'], ['S', 'SELL']], 'B', 'buysell full')}
            <div class="grid g2 mt-s"><div class="field"><label>Quantity (shares)</label><input id="rpQty" type="number" step="100" value="1000"></div>
            <div class="field"><label>Stop-loss (k₫, optional)</label><input id="rpStop" type="number" step="0.05" placeholder="e.g. 2×ATR below"></div></div>
            <div class="row chips mt-s">${[25, 50, 100].map(p => `<button type="button" class="chip" data-rpp="${p}">${p === 100 ? 'Max' : p + '%'}</button>`).join('')}<button type="button" class="chip" id="rpAtr">Stop 2×ATR</button></div>
            <div id="rpQueue" class="small mt-s"></div>
            <button class="btn block mt-s" id="rpPlace">Queue order</button></div>`)}
          ${U.card('Position', '<div id="rpPos"></div>')}
        </div>
      </div>
      ${U.card('Executions', '<div id="rpEx"></div>', { flush: true, cls: 'mt' })}
      <div class="note mt">The chart only contains sessions up to the current replay day; moving averages and RSI are computed from those sessions only. Orders fill at the next session's <b>open</b> (a gap can make the price worse). A stop-loss sells settled shares when a session's low touches it, at the stop or at the open if the market gaps below. Shares bought can only be sold from T+2. Daily bars are adjusted for corporate actions.</div>`;
    let side = 'B';
    U.onSeg(main, 'rpSide', v => { side = v; draw(); });
    const draw = () => {
      if (!ctx.alive) return;
      const s = get(), i = s.idx, sim = simulate(s, bars, i), b = bars[i];
      const ret = (sim.equity / s.capital - 1) * 100, bh = (b.close / bars[s.startIdx].close - 1) * 100;
      $('#rpSub').innerHTML = `${esc(name(s))} · ${s.blind ? 'Session ' + (i - s.startIdx + 1) : 'Session of ' + F.day(s.day)} · ${i - s.startIdx} sessions played · ${bars.length - 1 - i} available ahead`;
      $('#rpTitle').textContent = `${name(s)} · close ${F.p(b.close)}`;
      $('#rpKpi').innerHTML = tile('Equity', F.money(sim.equity), `<span class="${cls(ret)}">${F.pct(ret)}</span>`) + tile('Buy & hold since start', `<span class="${cls(bh)}">${F.pct(bh)}</span>`, 'same symbol, same period') +
        tile('Cash', F.money(sim.cash), `fees + tax ${F.money(sim.fees)}`) + tile('Realised P&L', `<span class="${cls(sim.realized)}">${F.money(sim.realized)}</span>`, `${sim.rounds.length} sells`);
      $('#rpPos').innerHTML = sim.qty ? `<div class="kv"><span>Shares</span><span>${F.v(sim.qty)} <span class="mute2">(${F.v(sim.settled)} settled)</span></span><span>Average cost</span><span>${F.p(sim.avg)}</span>
        <span>Unrealised</span><span class="${cls(sim.last - sim.avg)}">${F.money(sim.qty * sim.last * 1000 - sim.cost)} (${F.pct((sim.last / sim.avg - 1) * 100)})</span><span>Stop-loss</span><span>${s.stop ? F.p(s.stop) : '<span class="mute2">none</span>'}</span></div>` : U.empty('No position.');
      $('#rpQueue').innerHTML = s.queued ? `Queued: <b class="${s.queued.side === 'B' ? 'up' : 'down'}">${s.queued.side === 'B' ? 'BUY' : 'SELL'} ${F.v(s.queued.q)}</b>${s.queued.stop ? ` · stop ${F.p(s.queued.stop)}` : ''} at the next open <button class="btn sm ghost" id="rpCancel">Cancel</button>` : '<span class="mute2">No queued order.</span>';
      const c = $('#rpCancel'); if (c) c.onclick = () => { const x = get(); x.queued = null; put(x); draw(); };
      $('#rpPlace').className = 'btn block mt-s ' + (side === 'B' ? 'buy' : 'sell'); $('#rpPlace').textContent = `Queue ${side === 'B' ? 'BUY' : 'SELL'} for the next open`;
      $('#rpNext').disabled = i >= bars.length - 1;
      $('#rpEx').innerHTML = U.table([
        { k: 'i', t: s.blind ? 'Session' : 'Date', f: r => s.blind ? '#' + (r.i - s.startIdx + 1) : F.day(M.dayKey(bars[r.i].time)) },
        { k: 'side', t: 'Side', cls: r => r.side === 'B' ? 'up b' : 'down b', f: r => (r.side === 'B' ? 'BUY' : 'SELL') + (r.why === 'stop' ? ' · stop' : '') },
        { k: 'px', t: 'Price', n: 1, f: r => F.p(r.px) }, { k: 'q', t: 'Qty', n: 1, f: r => F.v(r.q) },
        { k: 'fee', t: 'Fee + tax', n: 1, sv: r => r.fee + r.tax, f: r => F.vnd(r.fee + r.tax) }
      ], s.trades, { id: 'rpEx', nav: false, sort: 'i', empty: 'No executions yet.', maxH: '260px' });
      chart(s, sim);
    };
    const chart = (s, sim) => {
      const i = s.idx, from = Math.max(0, i - 160), vis = bars.slice(0, i + 1), c = vis.map(x => x.close), show = vis.slice(from);
      if (ctx.chart) { U.disposeChart(ctx.chart); ctx.chart = null; } if (ctx.rsi) { U.disposeChart(ctx.rsi); ctx.rsi = null; }
      const ch = ctx.chart = U.chart($('#rpChart'), { timeScale: { visible: !s.blind }, rightPriceScale: { scaleMargins: { top: 0.08, bottom: 0.2 } } }); if (!ch) return;
      const cs = ch.addCandlestickSeries({ upColor: '#20C997', downColor: '#F05D68', borderVisible: false, wickUpColor: '#20C997', wickDownColor: '#F05D68' });
      cs.setData(show);
      const vs = ch.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'v', lastValueVisible: false, priceLineVisible: false });
      ch.priceScale('v').applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
      vs.setData(show.map(b => ({ time: b.time, value: b.volume, color: b.close >= b.open ? 'rgba(32,201,151,.35)' : 'rgba(240,93,104,.35)' })));
      [[20, '#E8BA54'], [50, '#4B9EFF']].forEach(([n, col]) => { const m = I.sma(c, n); ch.addLineSeries({ color: col, lineWidth: 1.2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }).setData(show.map((b, k) => m[from + k] == null ? null : { time: b.time, value: m[from + k] }).filter(Boolean)); });
      if (sim.qty && sim.avg) cs.createPriceLine({ price: sim.avg, color: '#E8BA54', lineStyle: 2, lineWidth: 1, title: 'Avg cost' });
      if (s.stop) cs.createPriceLine({ price: s.stop, color: '#F05D68', lineStyle: 2, lineWidth: 1, title: 'Stop' });
      cs.setMarkers(s.trades.filter(t => t.i >= from && t.i <= i).map(t => ({ time: bars[t.i].time, position: t.side === 'B' ? 'belowBar' : 'aboveBar', color: t.side === 'B' ? '#20C997' : '#F05D68', shape: t.side === 'B' ? 'arrowUp' : 'arrowDown', text: t.side === 'B' ? 'B' : t.why === 'stop' ? 'SL' : 'S' })));
      ch.timeScale().fitContent();
      const rc = ctx.rsi = U.chart($('#rpRsi'), { timeScale: { visible: false } }); if (!rc) return;
      const r = I.rsi(c), rs = rc.addLineSeries({ color: '#E8BA54', lineWidth: 1.2, priceLineVisible: false });
      rs.setData(show.map((b, k) => r[from + k] == null ? null : { time: b.time, value: r[from + k] }).filter(Boolean));
      [70, 30].forEach(p => rs.createPriceLine({ price: p, color: '#3E4D5E', lineStyle: 2, lineWidth: 1 }));
      rc.timeScale().fitContent();
    };
    const step = n => { const s = get(); let k = 0; while (k < n && stepOnce(s, bars)) k++; put(s); draw(); if (s.idx >= bars.length - 1) { stopPlay(); U.toast('Reached the latest session – finish to see the result'); } };
    const stopPlay = () => { clearInterval(rpTimer); rpTimer = null; const b = $('#rpPlay'); if (b) b.textContent = '▶ Play'; };
    $('#rpNext').onclick = () => step(1);
    main.querySelectorAll('[data-rpn]').forEach(b => b.onclick = () => step(+b.dataset.rpn));
    $('#rpPlay').onclick = () => { if (rpTimer) return stopPlay(); $('#rpPlay').textContent = '❚❚ Pause'; rpTimer = setInterval(() => { if (!ctx.alive) return stopPlay(); step(1); }, 700); };
    main.querySelectorAll('[data-rpp]').forEach(b => b.onclick = () => {
      const s = get(), sim = simulate(s, bars, s.idx), px = bars[s.idx].close, p = +b.dataset.rpp;
      const max = side === 'B' ? Math.floor(sim.cash / (px * 1000 * (1 + FEE)) / 100) * 100 : sim.settled;
      $('#rpQty').value = Math.floor(max * p / 100 / 100) * 100;
    });
    $('#rpAtr').onclick = () => { const s = get(), vis = bars.slice(0, s.idx + 1), a = I.atr(vis); $('#rpStop').value = (vis[vis.length - 1].close - 2 * a[a.length - 1]).toFixed(2); };
    $('#rpPlace').onclick = () => {
      const s = get(), q = Math.floor((num($('#rpQty').value) || 0) / 100) * 100, stop = num($('#rpStop').value);
      if (!(q > 0)) return U.toast('Quantity must be a multiple of 100', 'err');
      if (side === 'B' && stop != null && stop >= bars[s.idx].close) return U.toast('The stop-loss must be below the current price', 'err');
      s.queued = { side, q, stop: side === 'B' && stop > 0 ? stop : null }; if (side === 'B' && stop > 0 && simulate(s, bars, s.idx).qty) s.stop = stop;
      put(s); draw();
    };
    $('#rpQuit').onclick = () => { if (!confirm('Abandon this replay? It will be deleted.')) return; stopPlay(); const st = RP.load(); st.sessions = st.sessions.filter(x => x.id !== id); st.active = null; RP.save(st); LP.pages.replay.render(main); };
    $('#rpEnd').onclick = () => {
      stopPlay(); const s = get(), sim = simulate(s, bars, s.idx);
      const ret = (sim.equity / s.capital - 1) * 100, bh = (bars[s.idx].close / bars[s.startIdx].close - 1) * 100;
      const wins = sim.rounds.filter(r => r.pnl > 0).length, eq = sim.eq.map(p => p.value); let peak = -Infinity, mdd = 0; eq.forEach(v => { peak = Math.max(peak, v); mdd = Math.min(mdd, (v - peak) / peak * 100); });
      s.finished = true; s.finishedAt = M.now(); s.result = { ret, bh, equity: sim.equity, trades: s.trades.length, sells: sim.rounds.length, winRate: sim.rounds.length ? wins / sim.rounds.length * 100 : null, mdd, realized: sim.realized, openQty: sim.qty };
      put(s); const st = RP.load(); st.active = null; RP.save(st);
      main.innerHTML = `${U.pageHead('Replay finished', `${esc(s.sym)} · ${F.day(s.startDay)} → ${F.day(s.day)} · ${s.idx - s.startIdx} sessions`)}
        <div class="kpis">${tile('Your return', `<span class="${cls(ret)}">${F.pct(ret)}</span>`, F.money(sim.equity))}${tile('Buy & hold', `<span class="${cls(bh)}">${F.pct(bh)}</span>`, 'same period')}
        ${tile('Difference', `<span class="${cls(ret - bh)}">${F.sgn(ret - bh)} pp</span>`, '')}${tile('Sells · win rate', `${sim.rounds.length} · ${s.result.winRate != null ? F.n(s.result.winRate, 0) + '%' : '—'}`, `max drawdown ${F.n(mdd, 1)}%`)}</div>
        <div class="row mt"><a class="btn pri" href="#/journal">Write it up in the journal</a><a class="btn" href="#/replay">New replay</a><a class="btn" href="#/stock/${s.sym}">Open ${esc(s.sym)} today</a></div>
        <div class="mt">${U.note('Open positions are valued at the last replayed close. Results compare against simply buying on the first replay day and holding.')}</div>`;
    };
    draw();
  }

  // =====================================================================================
  // TRADE PLANS – write the trade before taking it: thesis, entry zone, stop, targets, size by risk
  // =====================================================================================
  const SETUPS = ['Breakout', 'Pullback to MA', 'Trend following', 'Mean reversion', 'Earnings momentum', 'Dividend play', 'Value / re-rating'];
  const PST = { watching: ['Watching', 'info'], ready: ['Ready', 'warn'], entered: ['Entered', 'ok'], closed: ['Closed', ''], cancelled: ['Cancelled', ''] };
  const plans = () => LS.get('plans', []);
  const savePlans = l => LS.set('plans', l);
  function sizeOf(p) {
    const per = (p.entryHigh - p.stop) * 1000; if (!(per > 0) || !(p.capital > 0)) return { qty: 0, risk: 0 };
    const perF = per + p.entryHigh * 1000 * FEE + p.stop * 1000 * (FEE + TAX);
    const byRisk = Math.floor(p.capital * (p.riskPct || 1) / 100 / perF / 100) * 100, byCap = Math.floor(p.capital / (p.entryHigh * 1000 * (1 + FEE)) / 100) * 100;
    const qty = Math.max(0, Math.min(byRisk, byCap)); return { qty, risk: qty * perF, byCap };
  }
  const rr = (p, t) => p.entryHigh > p.stop && t ? (t - p.entryHigh) / (p.entryHigh - p.stop) : null;
  function liveState(p) {
    const s = D.snapOf(p.sym); if (!s) return ['No price yet', 'mute2'];
    const x = s.close;
    if (x <= p.stop) return ['At/below stop', 'down'];
    if (p.t2 && x >= p.t2) return ['Target 2 reached', 'up'];
    if (p.t1 && x >= p.t1) return ['Target 1 reached', 'up'];
    if (x >= p.entryLow && x <= p.entryHigh) return ['In entry zone', 'ceil'];
    return x > p.entryHigh ? ['Above entry zone', 'muted'] : ['Below entry zone', 'muted'];
  }
  // Paper orders placed from a plan, and how the execution compares with the plan
  function execution(p) {
    const accts = LS.get('paper', { accounts: [] }).accounts, os = [];
    accts.forEach(a => a.orders.forEach(o => { if (o.planId === p.id) os.push(o); }));
    const avg = side => { const f = os.filter(o => o.side === side).flatMap(o => o.fills || []), q = LP.sum(f, x => x.q); return q ? { px: LP.sum(f, x => x.px * x.q) / q, q } : null; };
    const b = avg('B'), s = avg('S'), r = b && s && b.px > p.stop ? (s.px - b.px) / (b.px - p.stop) : null;
    return { orders: os.length, buy: b, sell: s, r, inZone: b ? b.px >= p.entryLow - 1e-9 && b.px <= p.entryHigh + 1e-9 : null, stopRespected: s && s.px < b?.px ? s.px >= p.stop * 0.98 : null };
  }
  LP.pages.plans = {
    title: 'Trade plans',
    render(main, arg) {
      const pre = String(arg || '').toUpperCase().trim();
      let editing = null;
      const draw = () => {
        const list = plans().slice().sort((a, b) => (a.status === 'closed' || a.status === 'cancelled') - (b.status === 'closed' || b.status === 'cancelled') || b.updatedAt - a.updatedAt);
        const cur = editing ? plans().find(p => p.id === editing) : null;
        const f = cur || { sym: pre || LS.get('lastStock', 'FPT'), setup: '', thesis: '', entryLow: '', entryHigh: '', stop: '', t1: '', t2: '', capital: LS.get('planCapital', 100000000), riskPct: 1, horizon: M.addDays(today(), 30), status: 'watching' };
        main.innerHTML = `${U.pageHead('Trade plans', 'Write the trade before you take it: why, where to enter, where you are wrong, where to take profit and how much to risk. Then compare what you did with what you planned.')}
          <div class="grid gside">
            ${U.card(cur ? `Edit plan · ${esc(cur.sym)}` : 'New plan', `<div class="stack" style="gap:10px" id="plForm">
              <div class="grid g2"><div class="field"><label>Symbol</label><input data-pl="sym" list="pxSyms" value="${esc(f.sym)}" style="text-transform:uppercase">${symList()}</div>
              <div class="field"><label>Setup</label><input data-pl="setup" list="plSetups" value="${esc(f.setup)}" placeholder="e.g. Breakout"><datalist id="plSetups">${[...new Set([...SETUPS, ...plans().map(p => p.setup).filter(Boolean)])].map(s => `<option value="${esc(s)}">`).join('')}</datalist></div></div>
              <div class="field"><label>Thesis – why this trade?</label><textarea data-pl="thesis" rows="3" placeholder="What has to be true, what would prove you wrong…">${esc(f.thesis)}</textarea></div>
              <div class="grid g2"><div class="field"><label>Entry from (k₫)</label><input data-pl="entryLow" type="number" step="0.05" value="${f.entryLow}"></div><div class="field"><label>Entry to (k₫)</label><input data-pl="entryHigh" type="number" step="0.05" value="${f.entryHigh}"></div>
              <div class="field"><label>Stop-loss (k₫)</label><input data-pl="stop" type="number" step="0.05" value="${f.stop}"></div><div class="field"><label>Horizon</label><input data-pl="horizon" type="date" value="${f.horizon || ''}"></div>
              <div class="field"><label>Target 1 (k₫)</label><input data-pl="t1" type="number" step="0.05" value="${f.t1}"></div><div class="field"><label>Target 2 (k₫, optional)</label><input data-pl="t2" type="number" step="0.05" value="${f.t2 || ''}"></div>
              <div class="field"><label>Capital for sizing (₫)</label><input data-pl="capital" type="number" step="1000000" value="${f.capital}"></div><div class="field"><label>Risk per trade (% of capital)</label><input data-pl="riskPct" type="number" step="0.1" value="${f.riskPct}"></div></div>
              <div id="plCalc" class="small"></div>
              <div class="row"><button class="btn" id="plAtr">Fill from chart (ATR)</button><span class="spacer"></span>${cur ? '<button class="btn" id="plNew">New plan instead</button>' : ''}<button class="btn pri" id="plSave">${cur ? 'Save changes' : 'Save plan'}</button></div>
            </div>`)}
            ${U.card('Plans', '<div id="plList"></div>', { flush: true })}
          </div>
          <div class="mt">${U.note('Plans are notes for practice and self-review. Placing a paper order from a plan links the two, so the journal and System review can check whether you followed it. Nothing is ever sent to a broker.')}</div>`;
        const read = () => { const o = {}; main.querySelectorAll('[data-pl]').forEach(e => { o[e.dataset.pl] = e.value; }); ['entryLow', 'entryHigh', 'stop', 't1', 't2', 'capital', 'riskPct'].forEach(k => { o[k] = num(o[k]); }); o.sym = String(o.sym || '').trim().toUpperCase(); return o; };
        const calc = () => {
          const p = read(), z = sizeOf(p), errs = [];
          if (p.entryLow && p.entryHigh && p.entryLow > p.entryHigh) errs.push('Entry "from" must not exceed entry "to".');
          if (p.stop && p.entryLow && p.stop >= p.entryLow) errs.push('The stop must be below the entry zone.');
          if (p.t1 && p.entryHigh && p.t1 <= p.entryHigh) errs.push('Target 1 must be above the entry zone.');
          $('#plCalc').innerHTML = `<div class="kv"><span>Size by risk</span><span><b>${F.v(z.qty)}</b> shares · ${F.money(z.qty * (p.entryHigh || 0) * 1000)}</span><span>Money at risk (incl. fees & tax)</span><span class="down">${F.money(z.risk)}</span>
            <span>Reward : risk to T1 · T2</span><span>${F.n(rr(p, p.t1))} · ${F.n(rr(p, p.t2))}</span></div>${errs.length ? `<div class="terr mt-s">${errs.map(e => `<div>• ${e}</div>`).join('')}</div>` : ''}`;
          return errs;
        };
        main.querySelectorAll('[data-pl]').forEach(e => e.oninput = calc); calc();
        $('#plAtr').onclick = async () => {
          const sym = read().sym; if (!/^[A-Z0-9]{3,10}$/.test(sym)) return U.toast('Invalid symbol', 'err');
          try {
            const b = await D.ensure(sym, { trackIt: false }), a = I.atr(b), atr = a[a.length - 1], px = b[b.length - 1].close, ex = D.metaOf(sym).ex, r = x => M.roundTick(x, ex);
            const set = (k, v) => { const e = main.querySelector(`[data-pl="${k}"]`); if (e) e.value = v; };
            set('entryLow', r(px - 0.5 * atr)); set('entryHigh', r(px)); set('stop', r(px - 2 * atr)); set('t1', r(px + 2 * atr)); set('t2', r(px + 4 * atr)); calc();
            U.toast(`${sym}: last ${F.p(px)}, ATR14 ${F.p(atr)} – levels are an illustration, adjust them`, 'ok');
          } catch { U.toast('Could not load ' + sym, 'err'); }
        };
        const nb = $('#plNew'); if (nb) nb.onclick = () => { editing = null; draw(); };
        $('#plSave').onclick = () => {
          const p = read(); if (!/^[A-Z0-9]{3,10}$/.test(p.sym)) return U.toast('Invalid symbol', 'err');
          if (!(p.entryLow > 0 && p.entryHigh > 0 && p.stop > 0 && p.t1 > 0)) return U.toast('Fill in entry zone, stop and target 1', 'err');
          if (calc().length) return U.toast('Fix the plan levels first', 'err');
          const l = plans(), now = Date.now();
          if (editing) { const k = l.findIndex(x => x.id === editing); l[k] = { ...l[k], ...p, updatedAt: now }; }
          else l.push({ id: LP.uid('pl'), ...p, status: 'watching', createdAt: now, updatedAt: now, review: '' });
          LS.set('planCapital', p.capital); savePlans(l); D.track(p.sym); editing = null; U.toast('Plan saved', 'ok'); draw();
        };
        const rows = list.map(p => ({ ...p, st: liveState(p), x: execution(p), z: sizeOf(p), r1: rr(p, p.t1), close: (D.snapOf(p.sym) || {}).close }));
        $('#plList').innerHTML = rows.length ? `<div class="plist">${rows.map(p => `<div class="pitem ${p.status === 'closed' || p.status === 'cancelled' ? 'off' : ''}">
          <div class="row"><a class="sym b" href="#/stock/${p.sym}">${p.sym}</a>${p.setup ? `<span class="badge">${esc(p.setup)}</span>` : ''}<span class="badge ${PST[p.status][1]}">${PST[p.status][0]}</span><span class="small ${p.st[1]}">${p.st[0]}</span><span class="spacer"></span><span class="small mute2">price ${F.p(p.close)} · horizon ${F.day(p.horizon)}</span></div>
          <div class="small mt-s">${esc(p.thesis) || '<span class="mute2">No thesis written.</span>'}</div>
          <div class="kv mt-s small"><span>Entry · stop · T1 · T2</span><span>${F.p(p.entryLow)}–${F.p(p.entryHigh)} · <span class="down">${F.p(p.stop)}</span> · <span class="up">${F.p(p.t1)}</span>${p.t2 ? ' · <span class="up">' + F.p(p.t2) + '</span>' : ''}</span>
            <span>R:R to T1 · size</span><span>${F.n(p.r1)} · ${F.v(p.z.qty)} shares (${F.n(p.riskPct, 1)}% risk)</span>
            ${p.x.orders ? `<span>Paper execution</span><span>${p.x.buy ? `bought ${F.v(p.x.buy.q)} @ ${F.p(p.x.buy.px)} ${p.x.inZone ? '<span class="up">in zone</span>' : '<span class="down">outside zone</span>'}` : 'no buy fill yet'}${p.x.sell ? ` · sold @ ${F.p(p.x.sell.px)}` : ''}${p.x.r != null ? ` · <b class="${cls(p.x.r)}">${F.sgn(p.x.r)}R</b>` : ''}</span>` : ''}</div>
          ${p.status === 'closed' ? `<div class="field mt-s"><label>Review – what happened vs the plan?</label><input data-review="${p.id}" value="${esc(p.review || '')}" placeholder="Followed the plan? What would you change?"></div>` : ''}
          <div class="row mt-s"><select data-status="${p.id}">${Object.entries(PST).map(([k, v]) => `<option value="${k}" ${k === p.status ? 'selected' : ''}>${v[0]}</option>`).join('')}</select>
            <button class="btn sm" data-edit="${p.id}">Edit</button><button class="btn sm pri" data-trade="${p.id}">Paper trade it</button><button class="btn sm ghost" data-del="${p.id}" title="Delete">${U.icon('x')}</button></div></div>`).join('')}</div>` : U.empty('No plans yet – write one on the left.');
        const box = $('#plList');
        box.onclick = e => {
          const ed = e.target.closest('[data-edit]'); if (ed) { editing = ed.dataset.edit; draw(); main.scrollTop = 0; return; }
          const dl = e.target.closest('[data-del]'); if (dl) { if (!confirm('Delete this plan?')) return; savePlans(plans().filter(p => p.id !== dl.dataset.del)); draw(); return; }
          const tr = e.target.closest('[data-trade]'); if (tr) {
            const p = plans().find(x => x.id === tr.dataset.trade); const z = sizeOf(p);
            LS.set('paperPrefill', { side: 'B', sym: p.sym, price: p.entryHigh, qty: z.qty || 100, strategy: p.setup || '', reason: (p.thesis || '').slice(0, 200), planId: p.id });
            const l = plans(), k = l.findIndex(x => x.id === p.id); if (l[k].status === 'watching') { l[k].status = 'ready'; l[k].updatedAt = Date.now(); savePlans(l); }
            location.hash = '#/paper/' + p.sym;
          }
        };
        box.onchange = e => {
          const s = e.target.closest('[data-status]'); if (s) { const l = plans(), k = l.findIndex(x => x.id === s.dataset.status); l[k].status = s.value; l[k].updatedAt = Date.now(); savePlans(l); draw(); return; }
          const r = e.target.closest('[data-review]'); if (r) { const l = plans(), k = l.findIndex(x => x.id === r.dataset.review); l[k].review = r.value; savePlans(l); }
        };
      };
      draw();
      return { update() { if (document.activeElement && document.activeElement.closest('#main input, #main textarea, #main select')) return; draw(); } };
    }
  };

  // =====================================================================================
  // TRADING JOURNAL – one entry per closed trade (paper, replay, real or manual) with setup, emotions,
  // mistakes, rating and lesson; statistics show which habits cost money.
  // =====================================================================================
  const EMOTIONS = ['Calm', 'Confident', 'Fearful', 'Greedy', 'Impatient', 'FOMO', 'Bored', 'Stressed'];
  const MISTAKES = ['No stop-loss', 'Moved the stop', 'Chased the price', 'Position too big', 'Sold too early', 'Held a loser too long', 'Ignored the plan', 'Revenge trade', 'Traded on news only'];
  const SRC = { paper: 'Paper', replay: 'Replay', real: 'Real', manual: 'Manual' };
  const journal = () => LS.get('journal', []);
  const saveJournal = l => LS.set('journal', l);
  // Closed trades that are not in the journal yet
  function importable() {
    const have = new Set(journal().map(j => j.ref).filter(Boolean)), out = [], P = window.PAPER;
    if (P) LS.get('paper', { accounts: [] }).accounts.forEach(a => {
      const L = P.ledger(a), by = new Map();
      L.closed.forEach(c => { const x = by.get(c.oid) || { pnl: 0, basis: 0, q: 0, t: c.t, sym: c.sym }; x.pnl += c.pnl; x.basis += c.basis; x.q += c.q; x.t = Math.max(x.t, c.t); by.set(c.oid, x); });
      for (const [oid, x] of by) {
        const ref = `paper:${a.id}:${oid}`; if (have.has(ref)) continue;
        const o = a.orders.find(z => z.id === oid) || {}, fq = LP.sum(o.fills || [], f => f.q), exit = fq ? LP.sum(o.fills, f => f.px * f.q) / fq : null;
        const buyPlan = x.planId || (a.orders.find(z => z.side === 'B' && z.sym === x.sym && z.planId) || {}).planId;
        out.push({ ref, source: 'paper', date: M.dayKey(x.t), sym: x.sym, side: 'long', qty: x.q, entry: x.basis / x.q / 1000, exit, pnl: x.pnl, setup: o.strategy || '', notes: o.reason || '', planned: !!buyPlan, account: a.name });
      }
    });
    LS.get('replay', { sessions: [] }).sessions.filter(s => s.finished && s.result).forEach(s => {
      const ref = 'replay:' + s.id; if (have.has(ref)) return;
      out.push({ ref, source: 'replay', date: M.dayKey(s.finishedAt || s.createdAt), sym: s.sym, side: 'long', qty: null, entry: null, exit: null, pnl: s.result.equity - s.capital, setup: 'Replay', notes: `Replay ${F.day(s.startDay)} → ${F.day(s.day)}: ${F.pct(s.result.ret)} vs buy & hold ${F.pct(s.result.bh)}`, planned: false });
    });
    if (LP.portfolio) LP.portfolio.closedSells().forEach(c => { const ref = 'real:' + c.id; if (!have.has(ref)) out.push({ ref, source: 'real', date: c.date, sym: c.sym, side: 'long', qty: c.q, entry: c.avg, exit: c.px, pnl: c.pnl, setup: '', notes: c.note || '', planned: false }); });
    return out;
  }
  function jStats(list) {
    const group = key => {
      const m = new Map();
      list.forEach(j => [].concat(key(j) || []).forEach(k => { if (!k) return; const x = m.get(k) || { k, n: 0, wins: 0, pnl: 0, r: [] }; x.n++; if (j.pnl > 0) x.wins++; x.pnl += j.pnl || 0; if (F.ok(j.r)) x.r.push(j.r); m.set(k, x); }));
      return [...m.values()].map(x => ({ ...x, winRate: x.wins / x.n * 100, avg: x.pnl / x.n, avgR: x.r.length ? LP.mean(x.r) : null }));
    };
    return { setup: group(j => j.setup || '(no setup)'), mistake: group(j => j.mistakes), emotion: group(j => j.emotions), source: group(j => SRC[j.source] || j.source) };
  }
  LP.pages.journal = {
    title: 'Trading journal',
    render(main) {
      let filter = '', open = null;
      const draw = () => {
        const all = journal().slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')), list = all.filter(j => !filter || j.source === filter);
        const imp = importable(), st = jStats(list), wins = list.filter(j => j.pnl > 0).length, tot = LP.sum(list, j => j.pnl);
        const planned = list.filter(j => j.planned), unplanned = list.filter(j => !j.planned && j.source !== 'replay');
        main.innerHTML = `${U.pageHead('Trading journal', 'Every closed trade gets an entry: what you planned, how you felt, what went wrong and what you learned. The statistics show which habits cost money.',
          `${imp.length ? `<button class="btn pri" id="jImp">Import ${imp.length} closed trade${imp.length > 1 ? 's' : ''}</button>` : '<span class="small mute2">All closed trades are imported</span>'}<button class="btn" id="jAdd">${U.icon('plus')} Manual entry</button>`)}
          <div class="kpis">${tile('Entries', list.length, U.seg('jf', [['', 'All'], ['paper', 'Paper'], ['replay', 'Replay'], ['real', 'Real'], ['manual', 'Manual']], filter))}
            ${tile('Win rate', list.length ? F.n(wins / list.length * 100, 0) + '%' : '—', `${wins} wins / ${list.length - wins} losses`)}
            ${tile('Total P&L', `<span class="${cls(tot)}">${F.money(tot)}</span>`, `avg ${F.money(list.length ? tot / list.length : null)}`)}
            ${tile('Planned vs unplanned', `${F.money(planned.length ? LP.sum(planned, j => j.pnl) / planned.length : null)} <span class="mute2 small">vs</span> ${F.money(unplanned.length ? LP.sum(unplanned, j => j.pnl) / unplanned.length : null)}`, `avg P&L · ${planned.length} planned / ${unplanned.length} unplanned`)}</div>
          <div class="grid g31 mt">
            ${U.card('Entries', '<div id="jList"></div>', { flush: true })}
            <div class="stack">
              ${U.card('By setup', U.table(statCols('Setup'), st.setup, { id: 'jsSetup', sort: 'n', nav: false, empty: 'No data yet' }), { flush: true })}
              ${U.card('Cost of mistakes', U.table(statCols('Mistake'), st.mistake, { id: 'jsMis', sort: 'pnl', dir: 1, nav: false, empty: 'Tag mistakes on entries to see their cost' }), { flush: true })}
              ${U.card('By emotion', U.table(statCols('Emotion'), st.emotion, { id: 'jsEmo', sort: 'n', nav: false, empty: 'Tag emotions to see patterns' }), { flush: true })}
            </div>
          </div>`;
        $('#jList').innerHTML = list.length ? `<div class="jlist">${list.map(j => entryHtml(j, open === j.id)).join('')}</div>` : U.empty('No entries yet. Import closed trades or add one manually.');
        U.onSeg(main, 'jf', v => { filter = v; draw(); });
        const ib = $('#jImp'); if (ib) ib.onclick = () => { const l = journal(); importable().forEach(x => l.push({ id: LP.uid('j'), ...x, r: null, emotions: [], mistakes: [], rating: 0, lesson: '', createdAt: Date.now() })); saveJournal(l); U.toast('Imported', 'ok'); draw(); };
        $('#jAdd').onclick = () => { const l = journal(), id = LP.uid('j'); l.push({ id, source: 'manual', date: today(), sym: LS.get('lastStock', 'FPT'), side: 'long', qty: null, entry: null, exit: null, pnl: 0, setup: '', notes: '', planned: false, r: null, emotions: [], mistakes: [], rating: 0, lesson: '', createdAt: Date.now() }); saveJournal(l); open = id; draw(); };
        const box = $('#jList');
        box.onclick = e => {
          const h = e.target.closest('[data-jopen]'); if (h && !e.target.closest('button,input,select,textarea,a')) { open = open === h.dataset.jopen ? null : h.dataset.jopen; draw(); return; }
          const tg = e.target.closest('[data-jtag]'); if (tg) { const [id, kind, val] = tg.dataset.jtag.split('|'); mutate(id, j => { const a = new Set(j[kind] || []); a.has(val) ? a.delete(val) : a.add(val); j[kind] = [...a]; }); draw(); return; }
          const rt = e.target.closest('[data-jrate]'); if (rt) { const [id, v] = rt.dataset.jrate.split('|'); mutate(id, j => { j.rating = +v; }); draw(); return; }
          const dl = e.target.closest('[data-jdel]'); if (dl) { if (!confirm('Delete this journal entry?')) return; saveJournal(journal().filter(j => j.id !== dl.dataset.jdel)); draw(); }
        };
        box.onchange = e => {
          const f = e.target.closest('[data-jf]'); if (!f) return; const [id, k] = f.dataset.jf.split('|');
          mutate(id, j => { j[k] = ['qty', 'entry', 'exit', 'pnl', 'r'].includes(k) ? num(f.value) : k === 'planned' ? f.checked : f.value; if (k === 'sym') j.sym = f.value.toUpperCase().trim(); });
          if (['pnl', 'planned', 'setup', 'date'].includes(k)) draw();
        };
      };
      const mutate = (id, fn) => { const l = journal(), j = l.find(x => x.id === id); if (j) { fn(j); saveJournal(l); } };
      const statCols = t => [{ k: 'k', t, f: r => esc(r.k) }, { k: 'n', t: 'Trades', n: 1 }, { k: 'winRate', t: 'Win %', n: 1, f: r => F.n(r.winRate, 0) }, { k: 'pnl', t: 'Total P&L', n: 1, cls: r => cls(r.pnl), f: r => F.money(r.pnl) }, { k: 'avgR', t: 'Avg R', n: 1, cls: r => cls(r.avgR), f: r => r.avgR == null ? '—' : F.sgn(r.avgR) }];
      const entryHtml = (j, isOpen) => {
        const tags = (kind, opts) => opts.map(o => `<button type="button" class="chip ${(j[kind] || []).includes(o) ? 'on' : ''}" data-jtag="${j.id}|${kind}|${esc(o)}">${esc(o)}</button>`).join('');
        const fi = (k, l, type = 'text', w = '') => `<div class="field"><label>${l}</label><input data-jf="${j.id}|${k}" type="${type}" ${type === 'number' ? 'step="any"' : ''} value="${esc(j[k] ?? '')}" ${w}></div>`;
        return `<div class="jitem ${isOpen ? 'open' : ''}"><div class="row jhead" data-jopen="${j.id}">
          <span class="small mute2">${F.day(j.date)}</span><b class="sym">${esc(j.sym || '—')}</b><span class="badge">${SRC[j.source] || j.source}</span>${j.setup ? `<span class="badge info">${esc(j.setup)}</span>` : ''}${j.planned ? '<span class="badge ok">planned</span>' : ''}
          <span class="spacer"></span>${(j.mistakes || []).length ? `<span class="small down">${j.mistakes.length} mistake${j.mistakes.length > 1 ? 's' : ''}</span>` : ''}<span class="stars small">${'★'.repeat(j.rating || 0)}${'☆'.repeat(5 - (j.rating || 0))}</span><b class="${cls(j.pnl)}">${F.money(j.pnl)}</b></div>
          ${isOpen ? `<div class="jbody">
            <div class="grid g4">${fi('date', 'Date', 'date')}${fi('sym', 'Symbol')}${fi('setup', 'Setup')}${fi('qty', 'Quantity', 'number')}${fi('entry', 'Entry (k₫)', 'number')}${fi('exit', 'Exit (k₫)', 'number')}${fi('pnl', 'P&L (₫)', 'number')}${fi('r', 'R multiple', 'number')}</div>
            <label class="row small mt-s"><input type="checkbox" data-jf="${j.id}|planned" ${j.planned ? 'checked' : ''}> This trade followed a written plan</label>
            <div class="small mute2 mt-s">Emotions</div><div class="row chips">${tags('emotions', EMOTIONS)}</div>
            <div class="small mute2 mt-s">Mistakes</div><div class="row chips">${tags('mistakes', MISTAKES)}</div>
            <div class="small mute2 mt-s">Execution rating</div><div class="row">${[1, 2, 3, 4, 5].map(v => `<button type="button" class="chip ${v <= (j.rating || 0) ? 'on' : ''}" data-jrate="${j.id}|${v}">${v}★</button>`).join('')}</div>
            <div class="grid g2 mt-s"><div class="field"><label>Notes</label><textarea data-jf="${j.id}|notes" rows="3">${esc(j.notes || '')}</textarea></div><div class="field"><label>Lesson</label><textarea data-jf="${j.id}|lesson" rows="3" placeholder="One sentence you want your future self to read">${esc(j.lesson || '')}</textarea></div></div>
            <div class="row mt-s"><span class="small mute2">${j.account ? 'Account: ' + esc(j.account) : ''}</span><span class="spacer"></span><button class="btn sm ghost" data-jdel="${j.id}">Delete entry</button></div></div>` : ''}</div>`;
      };
      draw();
      return { update() { } };
    }
  };

  LP.practice = { simulate, alignReplay, replayBars, plans, sizeOf, execution, journal, jStats, MISTAKES, EMOTIONS };
})();
