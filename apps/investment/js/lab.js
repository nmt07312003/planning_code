/* V5 · Forecast lab: scenarios with probabilities and a forecast record, rule backtests with out-of-sample
   validation, and a news feed. Everything uses only data available at the time (no look-ahead) and states its limits.
   Nothing here is a prediction service or advice. */
(function () {
  const LP = window.LP, D = LP.data, M = LP.mkt, I = window.IND, F = LP.F, U = LP.ui, esc = LP.esc, cls = LP.cls, LS = LP.LS;
  const $ = U.$, FEE = 0.0015, TAX = 0.001;
  const tile = (l, v, s = '') => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
  const today = () => M.dayKey(M.now());
  const num = v => { const x = parseFloat(v); return Number.isFinite(x) ? x : null; };
  const symList = id => `<datalist id="${id}">${M.UNIVERSE.map(m => `<option value="${m.sym}">${esc(m.name)}</option>`).join('')}</datalist>`;
  const pctl = (a, p) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), k = (s.length - 1) * p, f = Math.floor(k); return s[f] + (s[Math.min(f + 1, s.length - 1)] - s[f]) * (k - f); };
  const LIMITS = 'Limits: daily adjusted prices from a free public source (VNDirect) can contain gaps or errors; no order-book or intraday liquidity data; past behaviour does not repeat reliably; small samples give noisy statistics. This is a learning tool, not a forecast service or investment advice.';

  // =====================================================================================
  // NEWS
  // =====================================================================================
  LP.newsList = (items, empty = 'No news.') => items && items.length ? `<div class="news">${items.map(n => `<div class="nitem">
      <div class="row small mute2"><span>${F.day(n.date)}${n.time ? ' ' + n.time.slice(0, 5) : ''}</span><span>· ${esc(n.source || 'source n/a')}</span>${n.tags.slice(0, 6).map(t => `<a class="badge" href="#/stock/${t}">${t}</a>`).join('')}</div>
      <div class="ntitle">${n.url ? `<a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a>` : esc(n.title)}</div>
      ${n.abstract ? `<div class="small muted nabs">${esc(n.abstract)}</div>` : ''}</div>`).join('')}</div>` : U.empty(empty);
  LP.pages.news = {
    title: 'News',
    render(main, arg) {
      const pre = String(arg || '').toUpperCase().trim();
      let scope = /^[A-Z0-9]{3,10}$/.test(pre) ? 'sym' : LS.get('newsScope', 'wl'), sym = pre || LS.get('lastStock', 'FPT'), alive = true;
      const draw = async () => {
        main.innerHTML = `${U.pageHead('News', 'Headlines from the VNDirect finfo news feed, tagged by stock symbol. Shown in their original language (mostly Vietnamese) with source and time.',
          U.seg('nsc', [['wl', 'My watchlists'], ['all', 'Latest company news'], ['sym', 'One symbol']], scope) + `<input id="nSym" value="${esc(sym)}" list="nSyms" style="width:110px;text-transform:uppercase" ${scope === 'sym' ? '' : 'hidden'}>${symList('nSyms')}`)}
          ${U.card(null, `<div id="nBox">${U.skel(3)}</div>`)}
          <div class="mt">${U.note('Aggregated automatically: articles can be missing, duplicated or tagged to the wrong symbol, and headlines are not verified. Read the original article before acting on anything, and never treat a headline as a signal. ' + LIMITS)}</div>`;
        U.onSeg(main, 'nsc', v => { scope = v; LS.set('newsScope', v); draw(); });
        const si = $('#nSym'); si.onchange = () => { const v = si.value.trim().toUpperCase(); if (/^[A-Z0-9]{3,10}$/.test(v)) { sym = v; draw(); } };
        if (!LP.fund.available()) { $('#nBox').innerHTML = U.empty('News needs the Docker server – open Life Planner with <b>BAT_DAU.cmd</b>.'); return; }
        const codes = scope === 'sym' ? [sym] : scope === 'wl' ? [...new Set(LP.wl.all().flatMap(w => w.items))].slice(0, 60) : [];
        try { const items = await LP.fund.news(codes, 60); if (alive && $('#nBox')) $('#nBox').innerHTML = LP.newsList(items, 'No headlines found for this selection.'); }
        catch (e) { if (alive && $('#nBox')) $('#nBox').innerHTML = U.empty('Could not load news: ' + esc(e.message)); }
      };
      draw();
      return { destroy() { alive = false; } };
    }
  };

  // =====================================================================================
  // SCENARIOS & FORECAST RECORD
  // =====================================================================================
  const FC = { load: () => LS.get('forecasts', []), save: l => LS.set('forecasts', l) };
  const HOR = [[21, '1 month'], [63, '3 months'], [126, '6 months'], [250, '1 year']];
  // Historical distribution of N-session returns (%) – the "base rate" to compare your probabilities with
  function baseRates(bars, n) { const c = bars.map(b => b.close), r = []; for (let i = 0; i + n < c.length; i++) r.push((c[i + n] / c[i] - 1) * 100); return r; }
  const zoneProbs = (rets, p0, sc) => { // share of past outcomes in each scenario zone (zones split halfway between targets)
    const t = sc.map(s => (s.target / p0 - 1) * 100), m1 = (t[0] + t[1]) / 2, m2 = (t[1] + t[2]) / 2, n = rets.length || 1;
    return [rets.filter(x => x < m1).length / n * 100, rets.filter(x => x >= m1 && x <= m2).length / n * 100, rets.filter(x => x > m2).length / n * 100];
  };
  function score(f, price) {
    const d = f.scenarios.map(s => Math.abs(s.target - price)), hit = d.indexOf(Math.min(...d)), exp = LP.sum(f.scenarios, s => s.target * s.prob / 100);
    const brier = f.scenarios.reduce((a, s, i) => a + (s.prob / 100 - (i === hit ? 1 : 0)) ** 2, 0);
    const baseBrier = f.baseProbs ? f.baseProbs.reduce((a, p, i) => a + (p / 100 - (i === hit ? 1 : 0)) ** 2, 0) : null;
    return { hit, brier, baseBrier, err: (exp / price - 1) * 100, exp };
  }
  // Ignore partial daily candles, including during the lunch break.
  function completedBars(bars, now = M.now()) {
    return bars.filter(b => b.close > 0 && M.vnSec(M.dayKey(b.time), 15, 0) <= now);
  }
  function validProbabilities(sc) {
    return sc.length === 3 && sc.every(s => Number.isFinite(s.prob) && s.prob >= 0 && s.prob <= 100)
      && Math.abs(LP.sum(sc, s => s.prob) - 100) < 1e-8;
  }
  async function resolveDue() {
    const l = FC.load(); let changed = false;
    for (const f of l) {
      if (f.resolved || f.horizon > today()) continue;
      let b; try { b = await D.ensure(f.sym, { trackIt: false }); } catch { continue; }
      const closed = completedBars(b);
      const start = closed.findIndex(x => M.dayKey(x.time) === f.day0);
      if (start < 0) continue;
      const bar = f.horizonN ? closed[start + f.horizonN] : closed.find(x => M.dayKey(x.time) >= f.horizon);
      if (!bar) continue;
      // prices are adjusted for later corporate actions; scale the actual price back to the creation basis
      const ref = closed[start], adj = ref && f.close0 ? f.close0 / ref.close : 1;
      const price = bar.close * adj; f.resolved = { day: M.dayKey(bar.time), price, ...score(f, price) }; changed = true;
    }
    if (changed) {
      // Preserve forecasts added in another tab while fetching quotes.
      const byId = new Map(l.filter(f => f.resolved).map(f => [f.id, f.resolved]));
      const current = FC.load();
      for (const f of current) if (!f.resolved && byId.has(f.id)) f.resolved = byId.get(f.id);
      FC.save(current);
    }
    return changed;
  }
  LP.pages.forecast = {
    title: 'Scenarios',
    render(main) {
      let request = 0, alive = true, bars = null, sym = LS.get('lastStock', 'FPT'), hor = LS.get('fcHor', 63);
      const draw = () => {
        const l = FC.load(), open = l.filter(f => !f.resolved), done = l.filter(f => f.resolved);
        const avgB = done.length ? LP.mean(done.map(f => f.resolved.brier)) : null, avgBB = done.filter(f => f.resolved.baseBrier != null).length ? LP.mean(done.filter(f => f.resolved.baseBrier != null).map(f => f.resolved.baseBrier)) : null;
        const hitTop = done.filter(f => { const top = f.scenarios.map(s => s.prob).indexOf(Math.max(...f.scenarios.map(s => s.prob))); return top === f.resolved.hit; }).length;
        main.innerHTML = `${U.pageHead('Scenarios & forecast record', 'Enter your own probabilities for three scenarios, compare them with how the stock behaved historically, and let the app score you when the horizon arrives.')}
          <div class="kpis">${tile('Open forecasts', open.length, '')}${tile('Resolved', done.length, done.length ? `most-likely scenario right ${hitTop}/${done.length}` : 'none yet')}
            ${tile('Your Brier score', avgB != null ? F.n(avgB, 3) : '—', '0 = perfect, lower is better')}${tile('Base-rate Brier', avgBB != null ? F.n(avgBB, 3) : '—', avgB != null && avgBB != null ? (avgB < avgBB ? '<span class="up">you beat the base rate</span>' : '<span class="down">the base rate did better</span>') : 'history-only probabilities')}</div>
          <div class="grid gside mt">
            ${U.card('New forecast', `<div class="stack" style="gap:10px">
              <div class="grid g2"><div class="field"><label>Symbol</label><input id="fcSym" aria-label="Forecast ticker" list="fcSyms" value="${esc(sym)}" style="text-transform:uppercase">${symList('fcSyms')}</div>
              <div class="field"><label>Horizon</label><select id="fcHor" aria-label="Forecast horizon">${HOR.map(([n, l]) => `<option value="${n}" ${n === hor ? 'selected' : ''}>${l} (${n} sessions)</option>`).join('')}</select></div></div>
              <div id="fcBase" role="status" class="small muted">Loading history…</div>
              <table class="sctbl"><thead><tr><th>Scenario</th><th class="num">Target (k₫)</th><th class="num">Your probability %</th><th class="num">Base rate %</th></tr></thead><tbody>
                ${['Bear', 'Base', 'Bull'].map((n, i) => `<tr><td class="b ${['down', 'ref', 'up'][i]}">${n}</td><td class="num"><input data-sc="t${i}" type="number" step="0.05" aria-label="${n} target in thousands of VND" style="width:90px"></td><td class="num"><input data-sc="p${i}" type="number" min="0" max="100" step="any" aria-label="${n} probability in percent" placeholder="%" style="width:70px"></td><td class="num" id="fcB${i}">—</td></tr>`).join('')}
              </tbody></table>
              <div id="fcSum" role="status" class="small muted"></div>
              <div class="field"><label>Thesis – what drives each scenario?</label><textarea id="fcTh" rows="3" placeholder="Catalysts, risks, what would change your mind…"></textarea></div>
              <button class="btn pri" id="fcSave">Save forecast</button>
            </div>`)}
            <div class="stack">
              ${U.card('Open forecasts', '<div id="fcOpen"></div>', { flush: true })}
              ${U.card('Resolved forecasts', '<div id="fcDone"></div>', { flush: true })}
              ${U.card('Calibration', '<div id="fcCal"></div>')}
            </div>
          </div>
          <div class="mt">${U.note('Scoring: when the horizon arrives, the actual close is compared with the three targets; the closest one "happened". Brier score = Σ(probability − outcome)², from 0 (perfect) to 2. The base rate assigns probabilities from this stock\'s own history of returns over the same number of sessions (up to 6 years), split halfway between your targets. Forecasts are stored with their creation date and price and cannot be edited afterwards. ' + LIMITS)}</div>`;
        $('#fcOpen').innerHTML = U.table([{ k: 'sym', t: 'Symbol', cls: () => 'sym' }, { k: 'day0', t: 'Made', f: r => F.day(r.day0) }, { k: 'horizon', t: 'Horizon', f: r => F.day(r.horizon) },
          { k: 'p0', t: 'Price then', n: 1, f: r => F.p(r.close0) }, { k: 'now', t: 'Now', n: 1, sv: r => (D.snapOf(r.sym) || {}).close, f: r => F.p((D.snapOf(r.sym) || {}).close) },
          { k: 'sc', t: 'Bear · Base · Bull', f: r => r.scenarios.map((s, i) => `<span class="${['down', 'ref', 'up'][i]}">${F.p(s.target)}</span> <span class="mute2">${s.prob}%</span>`).join(' · ') },
          { k: 'x', t: '', nosort: 1, f: r => `<button class="btn sm ghost" data-fdel="${r.id}" title="Delete">${U.icon('x')}</button>` }], open, { id: 'fcO', sort: 'horizon', dir: 1, empty: 'No open forecasts.', href: r => '#/stock/' + r.sym });
        $('#fcDone').innerHTML = U.table([{ k: 'sym', t: 'Symbol', cls: () => 'sym' }, { k: 'day0', t: 'Made', f: r => F.day(r.day0) }, { k: 'rd', t: 'Resolved', sv: r => r.resolved.day, f: r => F.day(r.resolved.day) },
          { k: 'act', t: 'Actual', n: 1, sv: r => r.resolved.price, f: r => F.p(r.resolved.price) }, { k: 'hit', t: 'Closest scenario', sv: r => r.resolved.hit, f: r => `<span class="${['down', 'ref', 'up'][r.resolved.hit]}">${['Bear', 'Base', 'Bull'][r.resolved.hit]}</span> <span class="mute2">(you gave ${r.scenarios[r.resolved.hit].prob}%)</span>` },
          { k: 'brier', t: 'Brier', n: 1, sv: r => r.resolved.brier, f: r => F.n(r.resolved.brier, 3) }, { k: 'bb', t: 'Base-rate Brier', n: 1, sv: r => r.resolved.baseBrier, f: r => F.n(r.resolved.baseBrier, 3) },
          { k: 'err', t: 'Expected-price error', n: 1, sv: r => Math.abs(r.resolved.err), f: r => F.pct(r.resolved.err, 1) }], done, { id: 'fcD', sort: 'rd', empty: 'Nothing resolved yet – forecasts resolve on their horizon date.', nav: false });
        // calibration: stated probabilities vs how often those scenarios happened
        const b = [[0, 20], [20, 40], [40, 60], [60, 80], [80, 101]].map(([lo, hi]) => { const xs = done.flatMap(f => f.scenarios.map((s, i) => ({ p: s.prob, o: i === f.resolved.hit ? 1 : 0 }))).filter(x => x.p >= lo && x.p < hi); return { lbl: `${lo}–${Math.min(hi, 100)}%`, n: xs.length, freq: xs.length ? LP.mean(xs.map(x => x.o)) * 100 : null, avgP: xs.length ? LP.mean(xs.map(x => x.p)) : null }; });
        $('#fcCal').innerHTML = done.length ? U.table([{ k: 'lbl', t: 'You said' }, { k: 'n', t: 'Scenarios', n: 1 }, { k: 'avgP', t: 'Avg stated', n: 1, f: r => r.avgP != null ? F.n(r.avgP, 0) + '%' : '—' }, { k: 'freq', t: 'Actually happened', n: 1, f: r => r.freq != null ? F.n(r.freq, 0) + '%' : '—' }], b, { nav: false }) + '<div class="small mute2 mt-s">Well calibrated = "actually happened" close to "avg stated" in every row. Needs many resolved forecasts to mean anything.</div>' : U.empty('Calibration appears once forecasts resolve.');
        main.onclick = e => { const d = e.target.closest('[data-fdel]'); if (!d) return; if (!confirm('Delete this forecast?')) return; FC.save(FC.load().filter(f => f.id !== d.dataset.fdel)); draw(); };
        const loadSym = async () => {
          sym = $('#fcSym').value.trim().toUpperCase(); hor = +$('#fcHor').value; LS.set('fcHor', hor);
          const token = ++request;
          bars = null;
          $('#fcSave').disabled = true;
          $('#fcSum').textContent = '';
          for (let i = 0; i < 3; i++) {
            $('#fcB' + i).textContent = '—';
            main.querySelector('[data-sc="t' + i + '"]').value = '';
          }
          if (!/^[A-Z0-9]{3,10}$/.test(sym)) {
            $('#fcBase').textContent = 'Enter a valid ticker.';
            return;
          }
          $('#fcBase').textContent = 'Loading history…';
          const history = await D.history(sym).catch(() => []);
          if (!alive || token !== request || !$('#fcBase')) return;
          bars = completedBars(history || []);
          if (bars.length < hor + 60) { bars = null; $('#fcBase').textContent = 'Not enough history for this horizon.'; return; }
          if (M.addTD(M.dayKey(bars[bars.length - 1].time), hor) <= today()) {
            bars = null;
            $('#fcBase').textContent = 'History is out of date. Refresh quotes before saving a forecast.';
            return;
          }
          $('#fcSave').disabled = false;
          const p0 = bars[bars.length - 1].close, r = baseRates(bars, hor), q = [0.1, 0.5, 0.9].map(p => pctl(r, p));
          $('#fcBase').innerHTML = `Close on ${F.day(M.dayKey(bars[bars.length - 1].time))} <b>${F.p(p0)}</b>. Over ${F.v(r.length)} past ${hor}-session windows the return ranged: 10th pct <span class="down">${F.pct(q[0], 1)}</span>, median <span class="ref">${F.pct(q[1], 1)}</span>, 90th pct <span class="up">${F.pct(q[2], 1)}</span>.`;
          ['t0', 't1', 't2'].forEach((k, i) => { const e = main.querySelector(`[data-sc="${k}"]`); e.value = M.roundTick(p0 * (1 + q[i] / 100), D.metaOf(sym).ex); });
          calc();
        };
        const read = () => [0, 1, 2].map(i => ({ name: ['Bear', 'Base', 'Bull'][i], target: num(main.querySelector(`[data-sc="t${i}"]`).value), prob: num(main.querySelector(`[data-sc="p${i}"]`).value) }));
        const calc = () => {
          if (!bars) return [];
          const sc = read(), p0 = bars[bars.length - 1].close, errs = [];
          if (sc.some(s => !(s.target > 0))) errs.push('Enter all three targets.');
          else if (!(sc[0].target < sc[1].target && sc[1].target < sc[2].target)) errs.push('Targets must rise from Bear to Base to Bull.');
          const targetsValid = !errs.length;
          if (!validProbabilities(sc)) errs.push('Enter three probabilities from 0 to 100% totaling 100%.');
          const bp = targetsValid
            ? zoneProbs(baseRates(bars, hor), p0, sc) : null;
          if (bp) bp.forEach((p, i) => { $('#fcB' + i).textContent = F.n(p, 0); });
          if (targetsValid && sc.every(s => s.prob == null)) {
            $('#fcSum').textContent = 'Enter your Bear, Base and Bull probabilities. They must total 100%.';
          } else if (!errs.length) {
            const exp = LP.sum(sc, s => s.target * s.prob / 100);
            $('#fcSum').innerHTML = `Expected price <b>${F.p(exp)}</b> (<span class="${cls(exp - p0)}">${F.pct((exp / p0 - 1) * 100, 1)}</span> in ${hor} sessions). ${Math.abs(bp[2] - sc[2].prob) > 20 ? `<span class="ref">Your Bull probability is far from the base rate – what do you know that history does not?</span>` : ''}`;
          } else { if (!bp) [0, 1, 2].forEach(i => { $('#fcB' + i).textContent = '—'; }); $('#fcSum').innerHTML = `<div class="terr">${errs.map(e => `<div>• ${e}</div>`).join('')}</div>`; }
          return errs;
        };
        $('#fcSym').onchange = loadSym; $('#fcHor').onchange = loadSym;
        main.querySelectorAll('[data-sc]').forEach(e => e.oninput = calc);
        $('#fcSave').onclick = () => {
          if (!bars) return U.toast('Load a symbol first', 'err');
          if (calc().length) return U.toast('Fix the scenarios first', 'err');
          const sc = read(), last = bars[bars.length - 1], p0 = last.close, d0 = M.dayKey(last.time);
          const f = { id: LP.uid('f'), method: 'manual-historical-v1', sym, createdAt: Date.now(), day0: d0, close0: p0, horizonN: hor, horizon: M.addTD(d0, hor), scenarios: sc, baseProbs: zoneProbs(baseRates(bars, hor), p0, sc), thesis: $('#fcTh').value.trim(), resolved: null };
          const l = FC.load(); l.push(f); FC.save(l); D.track(sym); U.toast(`Forecast saved – resolves on ${F.day(f.horizon)}`, 'ok'); draw();
        };
        loadSym();
      };
      draw();
      resolveDue().then(ch => { if (ch && alive) draw(); }).catch(() => { });
      return { destroy() { alive = false; } };
    }
  };

  // =====================================================================================
  // BACKTEST – one long-only rule on daily bars; signal at the close, trade at the next open
  // =====================================================================================
  const STRATS = {
    ma: { name: 'Moving-average crossover', p: [['fast', 'Fast MA', 20], ['slow', 'Slow MA', 50]], grid: { fast: [5, 10, 15, 20, 30], slow: [30, 50, 80, 100, 150, 200] }, ok: p => p.fast < p.slow,
      desc: p => `Buy when MA${p.fast} crosses above MA${p.slow}; sell when it crosses below.` },
    rsi: { name: 'RSI mean reversion', p: [['n', 'RSI period', 14], ['lo', 'Buy below', 30], ['hi', 'Sell above', 60]], grid: { n: [7, 14, 21], lo: [20, 25, 30, 35], hi: [50, 60, 70] }, ok: p => p.lo < p.hi,
      desc: p => `Buy when RSI(${p.n}) closes below ${p.lo}; sell when it closes above ${p.hi}.` },
    brk: { name: 'Breakout (Donchian)', p: [['n', 'Entry: N-day high', 55], ['m', 'Exit: M-day low', 20]], grid: { n: [20, 40, 55, 80, 120], m: [10, 20, 30, 40] }, ok: p => p.m < p.n,
      desc: p => `Buy when the close breaks the highest high of the previous ${p.n} sessions; sell when it breaks the lowest low of the previous ${p.m}.` },
    macd: { name: 'MACD signal cross', p: [['f', 'Fast EMA', 12], ['s', 'Slow EMA', 26], ['sig', 'Signal', 9]], grid: { f: [8, 12, 16], s: [21, 26, 34], sig: [5, 9, 12] }, ok: p => p.f < p.s,
      desc: p => `Buy when MACD(${p.f},${p.s}) crosses above its ${p.sig}-EMA signal; sell when it crosses below.` },
    bb: { name: 'Bollinger reversion', p: [['n', 'Period', 20], ['k', 'Std. devs', 2]], grid: { n: [10, 20, 30], k: [1.5, 2, 2.5] }, ok: () => true,
      desc: p => `Buy when the close falls below the lower band (${p.n}, ${p.k}σ); sell when it closes above the middle band.` }
  };
  // Indicator arrays for the whole history (value at i uses bars ≤ i only) → +1 long, −1 exit, 0 nothing
  function signals(bars, key, p) {
    const c = bars.map(b => b.close), n = c.length, sig = new Array(n).fill(0);
    if (key === 'ma') { const a = I.sma(c, p.fast), b = I.sma(c, p.slow); for (let i = 1; i < n; i++) if (a[i - 1] != null && b[i - 1] != null) { if (a[i - 1] <= b[i - 1] && a[i] > b[i]) sig[i] = 1; else if (a[i - 1] >= b[i - 1] && a[i] < b[i]) sig[i] = -1; } }
    else if (key === 'rsi') { const r = I.rsi(c, p.n); for (let i = 0; i < n; i++) if (r[i] != null) sig[i] = r[i] < p.lo ? 1 : r[i] > p.hi ? -1 : 0; }
    else if (key === 'brk') { for (let i = Math.max(p.n, p.m); i < n; i++) { let hi = -Infinity, lo = Infinity; for (let j = i - p.n; j < i; j++) hi = Math.max(hi, bars[j].high); for (let j = i - p.m; j < i; j++) lo = Math.min(lo, bars[j].low); sig[i] = c[i] > hi ? 1 : c[i] < lo ? -1 : 0; } }
    else if (key === 'macd') { const m = I.macd(c, p.f, p.s, p.sig); for (let i = 1; i < n; i++) if (m.macd[i - 1] != null && m.signal[i - 1] != null && m.signal[i] != null) { if (m.macd[i - 1] <= m.signal[i - 1] && m.macd[i] > m.signal[i]) sig[i] = 1; else if (m.macd[i - 1] >= m.signal[i - 1] && m.macd[i] < m.signal[i]) sig[i] = -1; } }
    else if (key === 'bb') { const b = I.bollinger(c, p.n, p.k); for (let i = 0; i < n; i++) if (b.lo[i] != null) sig[i] = c[i] < b.lo[i] ? 1 : c[i] > b.mid[i] ? -1 : 0; }
    return sig;
  }
  // Simulate trades on bars[from..to]; the account starts flat at `from`
  function run(bars, sig, from, to, o) {
    const cap0 = o.capital || 100e6, fee = o.fee ?? FEE, tax = o.tax ?? TAX; let cash = cap0, q = 0, entry = null, entryIdx = -1, entryCost = 0, want = 0; const eq = [], trades = [];
    const sell = (i, px, why) => { const net = px * q * 1000 * (1 - fee - tax); cash += net; trades.push({ in: entryIdx, out: i, entry, exit: px, pnl: net - entryCost, ret: (net / entryCost - 1) * 100, why }); q = 0; want = 0; };
    for (let i = from; i <= to; i++) {
      const b = bars[i];
      // orders decided at the previous close fill at this open; an exit waits until T+2
      if (want === 1 && q === 0) { const qq = Math.floor(cash / (b.open * 1000 * (1 + fee)) / 100) * 100; want = 0; if (qq > 0) { const v = b.open * qq * 1000; cash -= v * (1 + fee); q = qq; entry = b.open; entryIdx = i; entryCost = v * (1 + fee); } }
      else if (want === -1 && q > 0 && i >= entryIdx + 2) sell(i, b.open, 'signal');
      if (q > 0 && o.stop > 0 && i >= entryIdx + 2) { const sp = entry * (1 - o.stop / 100); if (b.low <= sp) sell(i, Math.min(b.open, sp), 'stop-loss'); }
      eq.push(cash + q * b.close * 1000);
      if (i < to) {
        if (sig[i] === 1) want = q === 0 ? 1 : 0;          // entry signal (or cancels a pending exit)
        else if (sig[i] === -1) want = q > 0 ? -1 : 0;     // exit signal (or cancels a pending entry)
      }
    }
    if (q > 0) { const b = bars[to], net = b.close * q * 1000; trades.push({ in: entryIdx, out: to, entry, exit: b.close, pnl: net - entryCost, ret: (net / entryCost - 1) * 100, why: 'still open at the end' }); }
    return { eq, trades, stats: stats(eq, trades, to - from + 1, bars, from, to, cap0) };
  }
  function stats(eq, trades, n, bars, from, to, cap0) {
    const ret = (eq[eq.length - 1] / cap0 - 1) * 100, yrs = n / 250, cagr = yrs > 0.2 ? (Math.pow(eq[eq.length - 1] / cap0, 1 / yrs) - 1) * 100 : null;
    let peak = -Infinity, mdd = 0; const r = []; eq.forEach((v, i) => { peak = Math.max(peak, v); mdd = Math.min(mdd, (v - peak) / peak * 100); if (i) r.push(v / eq[i - 1] - 1); });
    const m = LP.mean(r) || 0, sd = r.length > 1 ? Math.sqrt(LP.sum(r, x => (x - m) ** 2) / (r.length - 1)) : 0;
    const inMkt = LP.sum(trades, t => t.out - t.in);
    trades = trades.filter(t => t.why !== 'still open at the end');
    const wins = trades.filter(t => t.ret > 0), gw = LP.sum(wins, t => t.pnl), gl = -LP.sum(trades.filter(t => t.ret <= 0), t => t.pnl);
    const bh = (bars[to].close / bars[from].close - 1) * 100;
    return { ret, cagr, mdd, sharpe: sd ? m / sd * Math.sqrt(250) : null, n: trades.length, winRate: trades.length ? wins.length / trades.length * 100 : null, avg: trades.length ? LP.mean(trades.map(t => t.ret)) : null, pf: gl ? gw / gl : gw ? Infinity : null, exposure: n ? inMkt / n * 100 : null, hold: trades.length ? LP.mean(trades.map(t => t.out - t.in)) : null, bh, edge: ret - bh };
  }
  const combos = grid => Object.entries(grid).reduce((acc, [k, vs]) => acc.flatMap(a => vs.map(v => ({ ...a, [k]: v }))), [{}]);
  const BT = { load: () => LS.get('backtests', []), save: l => LS.set('backtests', l.slice(-30)) };

  LP.pages.backtest = {
    title: 'Backtest',
    render(main) {
      const st = Object.assign({ sym: LS.get('lastStock', 'FPT'), key: 'ma', capital: 100e6, feePct: FEE * 100, taxPct: TAX * 100, split: 70, stop: 0, opt: false }, LS.get('btView', {}));
      const params = Object.assign({}, LS.get('btParams', {}));
      let alive = true, charts = [];
      const pOf = key => Object.fromEntries(STRATS[key].p.map(([k, , d]) => [k, params[key + '.' + k] ?? d]));
      const draw = () => {
        const S = STRATS[st.key], p = pOf(st.key);
        main.innerHTML = `${U.pageHead('Backtest', 'Test a simple long-only rule on up to 6 years of daily history. Signals are read at the close and traded at the next open, with fees, sales tax, T+2 and an optional stop-loss.')}
          <div class="grid gside">
            ${U.card('Rule', `<div class="stack" style="gap:10px">
              <div class="grid g2"><div class="field"><label>Symbol</label><input id="btSym" list="btSyms" value="${esc(st.sym)}" style="text-transform:uppercase">${symList('btSyms')}</div>
              <div class="field"><label>Strategy</label><select id="btKey">${Object.entries(STRATS).map(([k, s]) => `<option value="${k}" ${k === st.key ? 'selected' : ''}>${s.name}</option>`).join('')}</select></div></div>
              <div class="grid g3">${S.p.map(([k, l]) => `<div class="field"><label>${l}</label><input data-bp="${k}" type="number" step="any" value="${p[k]}"></div>`).join('')}</div>
              <div class="small mute2" id="btDesc">${S.desc(p)}</div>
              <div class="field"><label for="btCap">Starting capital (VND)</label><input id="btCap" type="number" min="1" value="${esc(st.capital)}"></div>
              <div class="grid g2">
                <div class="field"><label for="btFee">Fee per side (%)</label><input id="btFee" type="number" min="0" max="99" step="any" value="${esc(st.feePct)}"></div>
                <div class="field"><label for="btTax">Sales tax (%)</label><input id="btTax" type="number" min="0" max="99" step="any" value="${esc(st.taxPct)}"></div>
              </div>
              <div class="grid g2"><div class="field"><label>Stop-loss % (0 = none)</label><input id="btStop" type="number" step="0.5" value="${st.stop}"></div>
              <div class="field"><label>In-sample share: <b id="btSplitV">${st.split}%</b></label><input id="btSplit" type="range" min="50" max="90" step="5" value="${st.split}"></div></div>
              <label class="row small"><input type="checkbox" id="btOpt" ${st.opt ? 'checked' : ''}> Optimise the parameters on the in-sample part only, then judge them out of sample</label>
              <button class="btn pri" id="btRun">Run backtest</button>
            </div>`)}
            <div class="stack" id="btOut">${U.card(null, U.empty('Choose a rule and press Run.'))}</div>
          </div>
          <div class="mt">${U.note('How to read it: <b>in-sample</b> is the older part of history the rule may be tuned on; <b>out-of-sample</b> is the newer part it never saw. A rule that only works in-sample was probably fitted to noise. Compare everything with simply buying and holding. Trades fill at the next session\'s open (gaps included); a stop sells on the first session whose low touches it, at the stop or the open if it gaps below; shares are held at least until T+2. The strategy buys whole lots of 100 shares. Equity includes open positions at the closing price. Win rate and profit factor use closed trades only. ' + LIMITS)}</div>`;
        $('#btKey').onchange = e => { st.key = e.target.value; LS.set('btView', st); draw(); };
        main.querySelectorAll('[data-bp]').forEach(e => e.oninput = () => { params[st.key + '.' + e.dataset.bp] = num(e.value); LS.set('btParams', params); $('#btDesc').textContent = S.desc(pOf(st.key)); });
        $('#btSplit').oninput = e => { $('#btSplitV').textContent = e.target.value + '%'; };
        $('#btRun').onclick = go;
      };
      const go = async () => {
        const capital = num($('#btCap').value), feePct = num($('#btFee').value), taxPct = num($('#btTax').value);
        if (!Number.isSafeInteger(capital) || capital <= 0 || feePct == null || taxPct == null ||
            feePct < 0 || taxPct < 0 || feePct + taxPct >= 100) return U.toast('Check capital, fees and sales tax.', 'err');
        Object.assign(st, { capital, feePct, taxPct });
        st.sym = $('#btSym').value.trim().toUpperCase(); st.stop = num($('#btStop').value) || 0; st.split = +$('#btSplit').value; st.opt = $('#btOpt').checked; LS.set('btView', st);
        const S = STRATS[st.key]; let p = pOf(st.key);
        if (!/^[A-Z0-9]{3,10}$/.test(st.sym)) return U.toast('Invalid symbol', 'err');
        if (st.stop < 0 || st.stop >= 100 || !S.ok(p) || Object.entries(p).some(([key, v]) => !(v > 0) || (key !== 'k' && !Number.isInteger(v)))) return U.toast('Check the parameters', 'err');
        $('#btRun').disabled = true; $('#btOut').innerHTML = U.card(null, U.skel(3));
        let bars; try { bars = await D.history(st.sym); } catch { bars = null; }
        if (!alive) return; $('#btRun').disabled = false;
        if (!bars || bars.length < 300) { $('#btOut').innerHTML = U.card(null, U.empty('Not enough history for this symbol (need at least 300 sessions).')); return; }
        const warm = 200, n = bars.length, cut = warm + Math.floor((n - warm) * st.split / 100), o = { stop: st.stop, capital, fee: feePct / 100, tax: taxPct / 100 };
        let grid = null;
        if (st.opt) {
          grid = combos(S.grid).filter(S.ok).map(gp => { const sg = signals(bars, st.key, gp), is = run(bars, sg, warm, cut - 1, o).stats, oos = run(bars, sg, cut, n - 1, o).stats; return { p: gp, is, oos }; })
            .sort((a, b) => (b.is.sharpe ?? -9) - (a.is.sharpe ?? -9));
          p = grid[0].p; Object.entries(p).forEach(([k, v]) => { params[st.key + '.' + k] = v; }); LS.set('btParams', params);
        }
        const sg = signals(bars, st.key, p), full = run(bars, sg, warm, n - 1, o), is = run(bars, sg, warm, cut - 1, o), oos = run(bars, sg, cut, n - 1, o);
        const rec = { id: LP.uid('bt'), sym: st.sym, key: st.key, name: S.name, p, ...o, at: Date.now(), from: M.dayKey(bars[warm].time), to: M.dayKey(bars[n - 1].time), split: M.dayKey(bars[cut].time), full: full.stats, is: is.stats, oos: oos.stats, optimised: st.opt };
        const l = BT.load(); l.push(rec); BT.save(l);
        show(bars, warm, cut, n, full, is, oos, p, grid, rec);
      };
      const row = (l, s) => `<tr><td class="b">${l}</td><td class="num ${cls(s.ret)}">${F.pct(s.ret, 1)}</td><td class="num ${cls(s.bh)}">${F.pct(s.bh, 1)}</td><td class="num ${cls(s.edge)}">${F.sgn(s.edge, 1)} pp</td><td class="num">${s.cagr != null ? F.pct(s.cagr, 1) : '—'}</td><td class="num down">${F.n(s.mdd, 1)}%</td><td class="num">${F.n(s.sharpe)}</td><td class="num">${s.n}</td><td class="num">${s.winRate != null ? F.n(s.winRate, 0) + '%' : '—'}</td><td class="num">${s.pf === Infinity ? '∞' : F.n(s.pf)}</td><td class="num">${s.exposure != null ? F.n(s.exposure, 0) + '%' : '—'}</td></tr>`;
      const show = (bars, warm, cut, n, full, is, oos, p, grid, rec) => {
        charts.forEach(U.disposeChart); charts = [];
        const deg = is.stats.sharpe != null && oos.stats.sharpe != null ? oos.stats.sharpe - is.stats.sharpe : null;
        const verdict = !oos.trades.length ? ['ref', 'No trades in the out-of-sample period.'] : oos.stats.ret === 0 ? ['ref', 'The rule broke even out of sample.'] : oos.stats.edge > 0 ? ['up', 'The rule outperformed buy and hold in this test period. Both can still lose money.'] : oos.stats.ret > 0 ? ['ref', 'Out of sample the rule made money but did not beat buy & hold.'] : ['down', 'The rule lost money out of sample.'];
        $('#btOut').innerHTML = U.card(`${esc(rec.sym)} · ${esc(rec.name)}`, `<div class="small mute2">${STRATS[rec.key].desc(p)}${rec.stop ? ` Stop-loss ${rec.stop}%.` : ''} ${rec.optimised ? `<b>Parameters chosen on the in-sample period only</b> (best Sharpe of ${grid.length} combinations).` : ''}</div>
            <div class="tbl mt-s"><table><thead><tr><th>Period</th><th class="num">Return</th><th class="num">Buy & hold</th><th class="num">Edge</th><th class="num">CAGR</th><th class="num">Max DD</th><th class="num">Sharpe</th><th class="num">Trades</th><th class="num">Win %</th><th class="num">PF</th><th class="num">In market</th></tr></thead><tbody>
              ${row(`In-sample ${F.day(rec.from)} → ${F.day(M.dayKey(bars[cut - 1].time))}`, is.stats)}${row(`Out-of-sample ${F.day(rec.split)} → ${F.day(rec.to)}`, oos.stats)}${row('Whole period', full.stats)}</tbody></table></div>
            <div class="note ${verdict[0] === 'up' ? 'info' : ''} mt-s"><div><span class="${verdict[0]}">${verdict[1]}</span>${deg != null ? ` Sharpe changed by ${F.sgn(deg)} from in-sample to out-of-sample${deg < -0.5 ? ' – a large drop suggests overfitting' : ''}.` : ''} Each period starts with no position, so a trade still open at the split only appears in the whole-period row.</div></div>
            <div class="small mute2 mt">Equity, whole period (blue) vs buy & hold (grey); the gold line marks where out-of-sample starts</div><div class="chart" id="btEq" style="height:280px"></div>
            <div class="row mt-s"><button class="btn sm" id="btRob">Test the same rule on the whole sector</button><span class="small mute2" id="btRobS"></span></div><div id="btRobBox"></div>`) +
          (grid ? U.card('Optimisation grid (ranked by in-sample Sharpe)', U.table([{ k: 'p', t: 'Parameters', f: r => esc(Object.entries(r.p).map(([k, v]) => `${k}=${v}`).join(', ')) }, { k: 'is', t: 'IS Sharpe', n: 1, sv: r => r.is.sharpe, f: r => F.n(r.is.sharpe) }, { k: 'isr', t: 'IS return', n: 1, sv: r => r.is.ret, cls: r => cls(r.is.ret), f: r => F.pct(r.is.ret, 1) }, { k: 'oos', t: 'OOS Sharpe', n: 1, sv: r => r.oos.sharpe, f: r => F.n(r.oos.sharpe) }, { k: 'oosr', t: 'OOS return', n: 1, sv: r => r.oos.ret, cls: r => cls(r.oos.ret), f: r => F.pct(r.oos.ret, 1) }], grid.slice(0, 15), { nav: false, sort: 'is', maxH: '320px' }) + `<div class="small mute2" style="padding:8px 12px">The OOS columns are shown for honesty only – they were not used to pick the winner. If the in-sample ranking does not carry over, the "best" parameters were luck.</div>`, { flush: true }) : '') +
          U.card('Trades', U.table([{ k: 'in', t: 'Entry', f: r => F.day(M.dayKey(bars[r.in].time)) }, { k: 'out', t: 'Through', f: r => F.day(M.dayKey(bars[r.out].time)) }, { k: 'entry', t: 'Buy', n: 1, f: r => F.p(r.entry) }, { k: 'exit', t: 'Exit / mark', n: 1, f: r => F.p(r.exit) }, { k: 'ret', t: 'Return', n: 1, cls: r => cls(r.ret), f: r => F.pct(r.ret, 1) }, { k: 'd', t: 'Sessions', n: 1, sv: r => r.out - r.in, f: r => r.out - r.in }, { k: 'why', t: 'Exit reason' }], full.trades, { nav: false, sort: 'in', maxH: '300px', empty: 'No trades.' }), { flush: true });
        const c = U.chart($('#btEq')); if (c) {
          charts.push(c); const t = i => bars[warm + i].time, base = bars[warm].close;
          c.addLineSeries({ color: '#4B9EFF', lineWidth: 2, title: 'Rule', priceFormat: { type: 'price', precision: 0, minMove: 1 } }).setData(full.eq.map((v, i) => ({ time: t(i), value: v })));
          const bh = c.addLineSeries({ color: '#7D8FA3', lineWidth: 1.3, lineStyle: 2, title: 'Buy & hold', priceFormat: { type: 'price', precision: 0, minMove: 1 } });
          bh.setData(full.eq.map((_, i) => ({ time: t(i), value: rec.capital * bars[warm + i].close / base })));
          bh.setMarkers([{ time: bars[cut].time, position: 'aboveBar', color: '#E8BA54', shape: 'arrowDown', text: 'out-of-sample' }]);
          c.timeScale().fitContent();
        }
        $('#btRob').onclick = async () => {
          const sec = D.metaOf(rec.sym).sector, syms = M.UNIVERSE.filter(m => m.sector === sec).map(m => m.sym), res = [];
          $('#btRob').disabled = true;
          for (const s of syms) {
            if (!alive) return; $('#btRobS').textContent = `${res.length}/${syms.length} · ${s}…`;
            let b; try { b = await D.history(s); } catch { continue; }
            if (!b || b.length < 300) continue;
            const r = run(b, signals(b, rec.key, p), 200, b.length - 1, rec).stats; res.push({ sym: s, ...r });
          }
          if (!alive || !$('#btRobBox')) return;
          const beat = res.filter(r => r.edge > 0).length;
          $('#btRobS').innerHTML = `Same parameters on ${res.length} ${esc(M.sectorLabel(sec))} symbols: beat buy & hold on <b>${beat}</b>, median return ${F.pct(LP.median(res.map(r => r.ret)), 1)} vs buy & hold ${F.pct(LP.median(res.map(r => r.bh)), 1)}.`;
          $('#btRobBox').innerHTML = U.table([{ k: 'sym', t: 'Symbol', cls: () => 'sym' }, { k: 'ret', t: 'Rule', n: 1, cls: r => cls(r.ret), f: r => F.pct(r.ret, 1) }, { k: 'bh', t: 'Buy & hold', n: 1, cls: r => cls(r.bh), f: r => F.pct(r.bh, 1) }, { k: 'edge', t: 'Edge', n: 1, cls: r => cls(r.edge), f: r => F.sgn(r.edge, 1) + ' pp' }, { k: 'sharpe', t: 'Sharpe', n: 1, f: r => F.n(r.sharpe) }, { k: 'n', t: 'Trades', n: 1 }], res, { sort: 'edge', maxH: '300px' });
          const l = BT.load(), k = l.findIndex(x => x.id === rec.id); if (k >= 0) { l[k].robust = { n: res.length, beat, sector: sec }; BT.save(l); }
        };
      };
      draw();
      return { destroy() { alive = false; charts.forEach(U.disposeChart); } };
    }
  };

  LP.lab = { STRATS, signals, run, completedBars, validProbabilities, score, backtests: () => BT.load(), forecasts: () => FC.load(), resolveDue };
})();
