/* Trang công cụ: Bộ lọc, Watchlist, Máy tính rủi ro, Sao lưu. */
(function () {
  const LP = window.LP, D = LP.data, M = LP.mkt, I = window.IND, F = LP.F, U = LP.ui, esc = LP.esc, cls = LP.cls, LS = LP.LS, C = LP.cols;
  const $ = U.$;

  // ================= BỘ LỌC =================
  let memo = { v: '', rows: [] };
  const FD = () => LP.fund, pc100 = x => F.ok(x) ? x * 100 : null;
  function enriched() {
    const Fd = FD(), S = Fd.state, ver = D.version() + '|' + Fd.version();
    if (memo.v === ver) return memo.rows;
    const rows = D.snaps().map(s => {
      const b = D.bars(s.sym), c = b.map(x => x.close), n = c.length - 1;
      const ma20s = I.sma(c, 20), ma50s = I.sma(c, 50), ma200 = I.sma(c, 200)[n], ma20 = ma20s[n], ma50 = ma50s[n], mc = I.macd(c), obv = I.obv(b);
      const cross = [0, 1, 2].some(k => n - k - 1 >= 0 && mc.macd[n - k] > mc.signal[n - k] && mc.macd[n - k - 1] <= mc.signal[n - k - 1]);
      const gx = [0, 1, 2, 3, 4].some(k => n - k - 1 >= 0 && ma20s[n - k] > ma50s[n - k] && ma20s[n - k - 1] <= ma50s[n - k - 1]);
      const y = b.slice(-250), hi = Math.max(...y.map(x => x.high));
      const ret = k => n >= k ? (c[n] / c[n - k] - 1) * 100 : null;
      const r = S.ratios[s.sym] || {}, m = Fd.metrics(S.core[s.sym], r, s.close) || {}, iv = S.inv[s.sym];
      const f5 = Fd.flowSum(iv, { n: 5 }), f20 = Fd.flowSum(iv, { n: 20 }), ty = x => F.ok(x) ? x / 1e9 : null;
      return { ...s, rsi: I.rsi(c)[n], mfi: I.mfi(b)[n], cmf: I.cmf(b)[n], pctB: I.pctB(c)[n], ma20, ma50, ma200, macdUp: mc.macd[n] > mc.signal[n], macdCross: cross, maCross: gx,
        obvUp: n >= 20 ? obv[n] > obv[n - 20] : null,
        p5: ret(5), p20: ret(20), p60: ret(60), fromHigh: (1 - c[n] / hi) * 100, avgValTy: (s.avgVal20 || 0) / 1e9, vol20: I.volatility(c, 20), spark: c.slice(-30),
        mcapTy: ty(r.mcap), pe: r.pe, pb: r.pb, roe: pc100(r.roe), roa: pc100(r.roa), eps: r.eps, dy: pc100(r.dy), beta: r.beta, gm: pc100(r.gm), fown: pc100(r.fown),
        npY: m.npY, revY: m.revY, de: m.de, form: m.form, fsDate: m.fd,
        fn5: f5 && f5.fDays ? ty(f5.fn) : null, fn20: f20 && f20.fDays ? ty(f20.fn) : null, pn5: f5 && f5.pDays ? ty(f5.pn) : null, pn20: f20 && f20.pDays ? ty(f20.pn) : null,
        fStreak: iv ? Fd.streak(iv) : null };
    });
    memo = { v: ver, rows }; return rows;
  }
  const PRESETS = [
    ['Volume spike', { rvol_min: 2, avgValTy_min: 10 }],
    ['Oversold RSI', { rsi_max: 30, avgValTy_min: 5 }],
    ['Uptrend (price > MA20 > MA50)', { trend: 'up', avgValTy_min: 5 }],
    ['Near 52-week high (within 5%)', { fromHigh_max: 5 }],
    ['Bullish MACD crossover (3 sessions)', { macd: 'cross' }],
    ['Low valuation, high ROE (P/E ≤ 12, ROE ≥ 15%)', { pe_min: 0.1, pe_max: 12, roe_min: 15, avgValTy_min: 5 }],
    ['Earnings growth (TTM ≥ +20%)', { npY_min: 20, avgValTy_min: 5 }],
    ['Foreign net buying over 5 sessions', { fn5_min: 0.1, avgValTy_min: 10 }],
    ['Dividend yield ≥ 5%', { dy_min: 5 }]
  ];
  // [khóa, nhãn, nhóm, chú thích công thức]
  const RANGES = [
    ['close', 'Price (VND thousands)', 'scope'], ['mcapTy', 'Market cap (VND bn)', 'scope', 'Price × shares outstanding (VNDirect)'],
    ['pe', 'P/E', 'fund', 'Price / trailing EPS (provider data)'], ['pb', 'P/B', 'fund', 'Price / book value per share (provider data)'], ['roe', 'ROE (%)', 'fund', 'Trailing net income / average equity (provider data)'], ['roa', 'ROA (%)', 'fund'],
    ['eps', 'EPS (TTM, VND)', 'fund'], ['npY', 'Net income growth (TTM YoY %)', 'fund', 'Trailing profit attributable to parent shareholders vs the prior four quarters, from financial statements'], ['revY', 'Revenue growth (TTM YoY %)', 'fund'],
    ['dy', 'Dividend yield (%)', 'fund'], ['de', 'Debt-to-equity (×)', 'fund', 'Total borrowings / equity, excludes banks'], ['gm', 'Gross margin (%)', 'fund'],
    ['pct', 'Session %', 'tech'], ['p5', '5D %', 'tech'], ['p20', '20D %', 'tech'], ['p60', '60D %', 'tech'], ['rsi', 'RSI(14)', 'tech'], ['pctB', '%B Bollinger', 'tech', '0 = lower band, 1 = upper band'],
    ['fromHigh', '% below 52-week high', 'tech'], ['vol20', 'Annualized volatility (%)', 'tech'], ['beta', 'Beta', 'tech', 'Source: VNDirect'],
    ['mfi', 'MFI(14)', 'flow'], ['cmf', 'CMF(20)', 'flow'], ['rvol', 'Relative volume (×)', 'flow'], ['avgValTy', '20D avg. turnover (VND bn)', 'flow'],
    ['fn5', '5D foreign net (bn)', 'flow'], ['fn20', '20D foreign net (bn)', 'flow'], ['pn5', '5D proprietary net (bn)', 'flow'], ['pn20', '20D proprietary net (bn)', 'flow'], ['fown', 'Foreign ownership (%)', 'flow']];
  const GROUPS = [['scope', 'Universe'], ['fund', 'Fundamentals'], ['tech', 'Technicals'], ['flow', 'Money flow']];
  let sf = LS.get('screener', {});
  function applyFilter(rows, f) {
    const cs = [];
    if (f.ex) cs.push(s => s.ex === f.ex);
    if (f.sector) cs.push(s => s.sector === f.sector);
    RANGES.forEach(([k]) => {
      if (f[k + '_min'] != null && f[k + '_min'] !== '') cs.push(s => s[k] != null && s[k] >= +f[k + '_min']);
      if (f[k + '_max'] != null && f[k + '_max'] !== '') cs.push(s => s[k] != null && s[k] <= +f[k + '_max']);
    });
    if (f.trend) cs.push({ a20: s => s.close > s.ma20, b20: s => s.close < s.ma20, a50: s => s.close > s.ma50, a200: s => s.ma200 != null && s.close > s.ma200, up: s => s.close > s.ma20 && s.ma20 > s.ma50, down: s => s.close < s.ma20 && s.ma20 < s.ma50, gx: s => s.maCross }[f.trend]);
    if (f.macd) cs.push({ up: s => s.macdUp, dn: s => !s.macdUp, cross: s => s.macdCross }[f.macd]);
    if (f.obv) cs.push(f.obv === 'up' ? s => s.obvUp === true : s => s.obvUp === false);
    if (f.fstreak) cs.push(s => s.fStreak != null && (+f.fstreak > 0 ? s.fStreak >= +f.fstreak : s.fStreak <= +f.fstreak));
    if (!cs.length) return rows;
    return rows.filter(s => f.logic === 'or' ? cs.some(c => c(s)) : cs.every(c => c(s)));
  }
  const VIEWS = [['tech', 'Technicals'], ['fund', 'Fundamentals'], ['flow', 'Money flow']];
  function viewCols(v) {
    const nn = (k, t, d = 1, tip) => ({ k, t, n: 1, f: r => F.n(r[k], d), tip }), sg = (k, t, tip) => ({ k, t, n: 1, cls: r => cls(r[k]), f: r => F.ok(r[k]) ? F.sgn(r[k], 1) : '—', tip });
    if (v === 'fund') return [{ k: 'mcapTy', t: 'Market cap (bn)', n: 1, f: r => F.n(r.mcapTy, 0) }, nn('pe', 'P/E'), nn('pb', 'P/B', 2), nn('roe', 'ROE %'), nn('roa', 'ROA %'), { k: 'eps', t: 'EPS', n: 1, f: r => F.v(r.eps) },
      { k: 'npY', t: 'Net income (TTM YoY)', n: 1, cls: r => cls(r.npY), f: r => F.pct(r.npY, 1), tip: 'Trailing profit attributable to parent shareholders vs the preceding four quarters' }, nn('dy', 'Div. yield %'), nn('de', 'D/E', 2), { k: 'fsDate', t: 'Report date', f: r => r.fsDate ? 'Q' + Math.ceil(+r.fsDate.slice(5, 7) / 3) + '/' + r.fsDate.slice(2, 4) : '—', cls: () => 'mute2' }];
    if (v === 'flow') return [nn('mfi', 'MFI'), nn('cmf', 'CMF', 3), { k: 'obvUp', t: 'OBV 20D', f: r => r.obvUp == null ? '—' : r.obvUp ? '<span class="up">up</span>' : '<span class="down">down</span>' }, C.rvol(),
      { k: 'avgValTy', t: '20D avg. value', n: 1, f: r => F.n(r.avgValTy, 1), tip: '20-day average trading value, VND billions' },
      sg('fn5', 'Foreign 5D', 'Net foreign buying over 5 sessions, VND billions'), sg('fn20', 'Foreign 20D'), { k: 'fStreak', t: 'Foreign streak', n: 1, cls: r => cls(r.fStreak), f: r => r.fStreak ? `${Math.abs(r.fStreak)} ${r.fStreak > 0 ? 'buying' : 'selling'}` : '—', tip: 'Consecutive sessions of net foreign buying or selling' },
      sg('pn5', 'Prop. 5D', 'Net proprietary buying over 5 sessions, VND billions'), sg('pn20', 'Prop. 20D'), nn('fown', 'Foreign ownership %')];
    return [{ k: 'p20', t: '20D %', n: 1, cls: r => cls(r.p20), f: r => F.pct(r.p20, 1) },
      { k: 'rsi', t: 'RSI', n: 1, cls: r => r.rsi >= 70 ? 'down' : r.rsi <= 30 ? 'up' : '', f: r => F.n(r.rsi, 1) }, nn('pctB', '%B', 2), nn('mfi', 'MFI'),
      C.rvol(), { k: 'avgValTy', t: '20D avg. value', n: 1, f: r => F.n(r.avgValTy, 1), tip: '20-day average trading value, VND billions' },
      { k: 'fromHigh', t: 'Below 52-week high', n: 1, f: r => F.n(r.fromHigh, 1) + '%' }, nn('beta', 'Beta', 2),
      { k: 'spark', t: '30 sessions', nosort: 1, f: r => U.spark(r.spark) }];
  }
  LP.pages.screener = {
    title: 'Stock screener',
    render(main) {
      const sectors = [...new Set(M.UNIVERSE.map(m => m.sector))], fundOk = FD().available();
      const saved = () => LS.get('screens', []);
      let view = LS.get('screenView', 'tech');
      const picked = new Set();
      const rng = ([k, l, , tip]) => `<div class="field"><label${tip ? ` class="tip" title="${esc(tip)}"` : ''}>${l}</label><div class="row" style="flex-wrap:nowrap"><input data-f="${k}_min" placeholder="from" type="number" step="any" style="width:50%" value="${sf[k + '_min'] ?? ''}"><input data-f="${k}_max" placeholder="to" type="number" step="any" style="width:50%" value="${sf[k + '_max'] ?? ''}"></div></div>`;
      const sel = (k, l, opts) => `<div class="field"><label>${l}</label><select data-f="${k}">${opts.map(([v, t]) => `<option value="${v}" ${String(sf[k] ?? '') === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`;
      const extra = {
        scope: `<div class="grid g2">${sel('ex', 'Exchange', [['', 'All'], ['HOSE', 'HOSE'], ['HNX', 'HNX'], ['UPCOM', 'UPCoM']])}${sel('sector', 'Sector', [['', 'All'], ...sectors.map(s => [s, M.sectorLabel(s)])])}</div>`,
        fund: fundOk ? '' : `<div class="small down">Fundamental data requires Docker.</div>`,
        tech: sel('trend', 'Trend (MA)', [['', 'Any'], ['up', 'Price > MA20 > MA50'], ['down', 'Price < MA20 < MA50'], ['a20', 'Price above MA20'], ['b20', 'Price below MA20'], ['a50', 'Price above MA50'], ['a200', 'Price above MA200'], ['gx', 'MA20 crossed above MA50 (within 5 sessions)']]) +
          sel('macd', 'MACD', [['', 'Any'], ['up', 'MACD > Signal'], ['dn', 'MACD < Signal'], ['cross', 'Bullish crossover (within 3 sessions)']]),
        flow: sel('obv', '20D OBV', [['', 'Any'], ['up', 'Rising'], ['dn', 'Falling']]) + sel('fstreak', 'Foreign trading streak', [['', 'Any'], ['3', 'Net buyers for ≥ 3 consecutive sessions'], ['5', 'Net buyers for ≥ 5 consecutive sessions'], ['-3', 'Net sellers for ≥ 3 consecutive sessions'], ['-5', 'Net sellers for ≥ 5 consecutive sessions']])
      };
      main.innerHTML = `
        ${U.pageHead('Stock screener', `Screen ${M.UNIVERSE.length} tracked stocks by universe, fundamentals, technicals and money flow. Stocks with missing data fail the corresponding filter.`,
          `<select id="sLoad"><option value="">Presets / saved screens…</option><optgroup label="Sample screens">${PRESETS.map((p, i) => `<option value="p${i}">${esc(p[0])}</option>`).join('')}</optgroup>${saved().length ? `<optgroup label="Saved">${saved().map((p, i) => `<option value="s${i}">${esc(p.name)}</option>`).join('')}</optgroup>` : ''}</select>
           <button class="btn" id="sSave">Save screen</button>${saved().length ? '<button class="btn" id="sDelS">Delete saved screen…</button>' : ''}<button class="btn" id="sReset">Clear filters</button>`)}
        <div class="grid gside">
          ${U.card('Filters', `<div class="stack" style="gap:12px">
            ${sel('logic', 'Match conditions', [['and', 'Match all (AND)'], ['or', 'Match any (OR)']])}
            ${GROUPS.map(([g, l]) => `<details class="fgrp" ${g === 'scope' || g === 'tech' || RANGES.some(([k, , gg]) => gg === g && (sf[k + '_min'] != null || sf[k + '_max'] != null)) ? 'open' : ''}><summary>${l}</summary><div class="stack" style="gap:10px">${extra[g]}${RANGES.filter(r => r[2] === g).map(rng).join('')}</div></details>`).join('')}
          </div>`)}
          ${U.card('Results', '<div id="sBox"></div>', { flush: true, actions: `${U.seg('sv', VIEWS, view)}<span class="small mute2" id="sCount"></span><button class="btn sm" id="sCmp" title="Compare selected stocks">${U.icon('compare')} Compare</button><select id="sWl">${LP.wl.all().map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('')}</select><button class="btn sm" id="sAdd">${U.icon('star')} Add to watchlist</button><button class="btn sm" id="sCsv">${U.icon('download')} CSV</button>` })}
        </div>
        <div class="mt">${U.note('Sample screens are for learning only. Average turnover over 20 sessions indicates liquidity. Fundamentals use the latest VNDirect data and quarterly statements. Net foreign and proprietary trading equals purchases minus sales.')}</div>`;
      let current = [];
      const read = () => { const f = {}; U.$$('[data-f]', main).forEach(e => { if (e.value !== '') f[e.dataset.f] = e.value; }); return f; };
      const run = () => {
        sf = read(); LS.set('screener', sf);
        current = applyFilter(enriched(), sf);
        $('#sCount').textContent = `${current.length} tickers`;
        $('#sBox').innerHTML = U.table([{ k: 'pick', t: '', nosort: 1, f: r => `<input type="checkbox" data-pick="${r.sym}" ${picked.has(r.sym) ? 'checked' : ''} title="Select to compare">` },
          C.sym({ name: true }), { k: 'sector', t: 'Sector', f: r => esc(M.sectorLabel(r.sector)), cls: () => 'muted' }, C.price(), C.pct(), ...viewCols(view)], current,
        { id: 'screen', sort: view === 'fund' ? 'mcapTy' : 'avgValTy', maxH: 'calc(100vh - 230px)', empty: 'No stocks match your filters.' });
      };
      U.$$('[data-f]', main).forEach(e => e.addEventListener(e.tagName === 'SELECT' ? 'change' : 'input', run));
      U.onSeg(main, 'sv', v => { view = v; LS.set('screenView', v); run(); });
      $('#sBox').onchange = e => { const c = e.target.closest('[data-pick]'); if (!c) return; if (c.checked) { if (picked.size >= 6) { c.checked = false; return U.toast('Compare up to 6 stocks', 'err'); } picked.add(c.dataset.pick); } else picked.delete(c.dataset.pick); };
      $('#sCmp').onclick = () => { const l = picked.size ? [...picked] : current.slice(0, 4).map(s => s.sym); if (!l.length) return U.toast('No stocks to compare', 'err'); location.hash = '#/compare/' + l.join(','); };
      $('#sLoad').onchange = e => {
        const v = e.target.value; if (!v) return;
        sf = v[0] === 'p' ? { ...PRESETS[+v.slice(1)][1] } : { ...saved()[+v.slice(1)].f };
        LS.set('screener', sf); LP.pages.screener.render(main);
      };
      $('#sSave').onclick = () => { const name = prompt('Screen name:'); if (!name) return; const l = saved(); l.push({ name, f: read() }); LS.set('screens', l); U.toast('Screen saved "' + name + '"', 'ok'); LP.pages.screener.render(main); };
      const del = $('#sDelS'); if (del) del.onclick = () => { const l = saved(), n = prompt('Enter the name of the screen to delete:\n' + l.map(x => '• ' + x.name).join('\n')); if (!n) return; const k = l.filter(x => x.name !== n); if (k.length === l.length) return U.toast('No screen named "' + n + '"', 'err'); LS.set('screens', k); LP.pages.screener.render(main); };
      $('#sReset').onclick = () => { sf = {}; LS.set('screener', {}); LP.pages.screener.render(main); };
      $('#sAdd').onclick = () => { const l = LP.wl.all(), w = l.find(x => x.id === $('#sWl').value) || l[0]; let k = 0; current.forEach(s => { if (!w.items.includes(s.sym)) { w.items.push(s.sym); k++; } }); LP.wl.save(l); U.toast(`Added ${k} stocks to "${w.name}"`, 'ok'); };
      $('#sCsv').onclick = () => {
        const keys = ['sym', 'ex', 'sector', 'close', 'pct', ...RANGES.map(r => r[0]).filter(k => k !== 'close' && k !== 'pct')];
        const csv = '\ufeff' + keys.join(',') + '\n' + current.map(s => keys.map(k => typeof s[k] === 'number' ? s[k].toFixed(3) : `"${String(k === 'sector' ? M.sectorLabel(s[k]) : s[k] ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `bo-loc-${M.dayKey(M.now())}.csv`; a.click();
      };
      run();
      const off = LP.bus.on('fund', () => { if (!document.activeElement || !document.activeElement.closest('[data-f]')) run(); });
      return { update: run, destroy: off };
    }
  };

  // ================= SO SÁNH MÃ =================
  LP.pages.compare = {
    title: 'Compare stocks',
    render(main, arg) {
      let syms = [...new Set(String(arg || LS.get('compare', 'FPT,VNM,HPG')).toUpperCase().split(',').map(s => s.trim()).filter(s => /^[A-Z0-9]{3,10}$/.test(s)))].slice(0, 6);
      let per = LS.get('compareN', 120), alive = true, chart = null;
      const COLORS = ['#4B9EFF', '#E8BA54', '#20C997', '#F05D68', '#C77DFF', '#36C5F0'];
      main.innerHTML = `${U.pageHead('Compare stocks', 'Compare adjusted prices rebased to 100 at the start of the period and key metrics for up to six stocks.',
        `<input id="cmpIn" value="${syms.join(', ')}" style="width:260px;text-transform:uppercase" placeholder="FPT, VNM, HPG"><button class="btn pri" id="cmpGo">Compare</button>`)}
        ${U.card('Price performance', '<div class="chart" id="cmpChart" style="height:340px"></div>', { actions: U.seg('cn', [[20, '1M'], [60, '3M'], [120, '6M'], [250, '1Y'], [500, '2Y']], per) })}
        ${U.card('Metrics', '<div id="cmpTbl"></div>', { flush: true, cls: 'mt' })}`;
      const go = () => { const v = $('#cmpIn').value.toUpperCase().split(/[\s,;]+/).filter(s => /^[A-Z0-9]{3,10}$/.test(s)); if (!v.length) return U.toast('Enter at least one ticker', 'err'); location.hash = '#/compare/' + [...new Set(v)].slice(0, 6).join(','); };
      $('#cmpGo').onclick = go; $('#cmpIn').onkeydown = e => { if (e.key === 'Enter') go(); };
      LS.set('compare', syms.join(','));
      const hist = {};
      async function load() {
        await Promise.all(syms.map(async s => { try { hist[s] = await D.history(s); } catch { hist[s] = D.bars(s) || []; } }));
        if (!alive) return; draw(); table();
      }
      function draw() {
        if (chart) { U.disposeChart(chart); chart = null; }
        chart = U.chart($('#cmpChart'), { localization: { priceFormatter: v => LP.F.n(v, 1) } }); if (!chart) return;
        syms.forEach((s, i) => {
          const b = (hist[s] || []).slice(-per - 1); if (b.length < 2) return;
          const base = b[0].close;
          chart.addLineSeries({ color: COLORS[i], lineWidth: 1.8, priceLineVisible: false, title: s }).setData(b.map(x => ({ time: x.time, value: x.close / base * 100 })));
        });
        chart.timeScale().fitContent();
      }
      async function table() {
        const Fd = FD();
        let rs = {}, core = {};
        if (Fd.available()) { try { [rs, core] = await Promise.all([Fd.ratios(syms), Fd.coreAll(syms)]); } catch { } }
        if (!alive) return;
        const rows = syms.map((s, i) => {
          const b = hist[s] || [], c = b.map(x => x.close), n = c.length - 1, sn = b.length ? D.snapOf(s, b) : null, r = rs[s] || {}, m = Fd.metrics(core[s], r, sn && sn.close) || {};
          const ret = k => n >= k ? (c[n] / c[n - k] - 1) * 100 : null;
          return { sym: s, color: COLORS[i], name: (D.metaOf(s) || {}).name, close: sn && sn.close, pct: sn && sn.pct, noTrade: sn && sn.noTrade, ref: sn && sn.ref, ceil: sn && sn.ceil, floor: sn && sn.floor,
            ret: ret(per), vol: n > 20 ? I.volatility(c, 20) : null, rsi: n > 14 ? I.rsi(c)[n] : null, avgVal: sn ? sn.avgVal20 / 1e9 : null,
            mcap: r.mcap, pe: r.pe, pb: r.pb, roe: pc100(r.roe), npY: m.npY, dy: pc100(r.dy), beta: r.beta };
        });
        const nn = (k, t, d = 1) => ({ k, t, n: 1, f: r => F.n(r[k], d) });
        $('#cmpTbl').innerHTML = U.table([{ k: 'sym', t: 'Ticker', cls: () => 'sym', sv: r => r.sym, f: r => `<i class="dot" style="background:${r.color}"></i>${r.sym}<span class="nm">${esc(r.name || '')}</span>` },
          C.price(), C.pct(), { k: 'ret', t: `Period return %`, n: 1, cls: r => cls(r.ret), f: r => F.pct(r.ret, 1) }, nn('vol', 'Volatility %'), nn('rsi', 'RSI'),
          { k: 'avgVal', t: '20D avg. value (bn)', n: 1, f: r => F.n(r.avgVal, 1) }, { k: 'mcap', t: 'Market cap (bn)', n: 1, f: r => F.ty(r.mcap) },
          nn('pe', 'P/E'), nn('pb', 'P/B', 2), nn('roe', 'ROE %'), { k: 'npY', t: 'Net income (TTM YoY)', n: 1, cls: r => cls(r.npY), f: r => F.pct(r.npY, 1) }, nn('dy', 'Div. yield %'), nn('beta', 'Beta', 2)],
        rows, { id: 'cmp', sort: 'ret' }) + (Fd.available() ? '' : `<div class="small mute2" style="padding:8px 12px">Fundamental ratios require Docker.</div>`);
      }
      U.onSeg(main, 'cn', v => { per = +v; LS.set('compareN', per); draw(); table(); });
      load();
      return { destroy() { alive = false; } };
    }
  };

  // ================= WATCHLIST =================
  LP.pages.watchlist = {
    title: 'Watchlist',
    render(main) {
      let active = LS.get('wlActive', null);
      const draw = () => {
        const lists = LP.wl.all(); const w = lists.find(l => l.id === active) || lists[0]; active = w.id;
        main.innerHTML = `
          ${U.pageHead('Watchlist', 'Organize watchlists by research, holdings, sector or strategy. Select a ticker to open its analysis.',
            `<button class="btn" id="wNew">${U.icon('plus')} New watchlist</button><button class="btn" id="wRen">Rename</button><button class="btn" id="wDel">Delete</button>`)}
          <div class="row" style="margin-bottom:12px">${U.seg('wl', lists.map(l => [l.id, `${esc(l.name)} <span class="mute2">${l.items.length}</span>`]), w.id)}</div>
          ${U.card(null, `<div class="row" style="padding:10px 12px;border-bottom:1px solid var(--line-2)"><input id="wAddSym" placeholder="Add ticker, e.g. SSI" style="width:160px;text-transform:uppercase"><button class="btn" id="wAdd">Add</button><span class="small mute2">You can also add tickers outside the ${M.UNIVERSE.length} tracked stocks. Data loads automatically.</span></div><div id="wBox"></div>`, { flush: true })}`;
        const Fd = FD(), AL = LP.alerts;
        const rows = w.items.map(sym => {
          const s = D.snapOf(sym), b = D.bars(sym), iv = Fd.inv(sym), f5 = Fd.flowSum(iv, { n: 5 }), ev = Fd.nextEvent(sym), al = AL ? AL.forSym(sym) : null;
          const extra = { note: (w.notes || {})[sym] || '', fn5: f5 && f5.fDays ? f5.fn : null, ev, evKey: ev ? ev.ex : null, al, alKey: al ? al.active * 10 + al.unread : -1 };
          return s ? { ...s, ...extra, spark: b ? b.slice(-20).map(x => x.close) : [] } : { sym, name: 'Loading…', missing: true, ...extra };
        });
        $('#wBox').innerHTML = U.table([C.sym({ name: true }), C.price(), C.chg(), C.pct(), C.vol(), C.rvol(),
          { k: 'fn5', t: 'Foreign net 5D', n: 1, cls: r => cls(r.fn5), f: r => F.ok(r.fn5) ? F.sgn(r.fn5 / 1e9, 1) : '—', tip: 'Net foreign buying over the last 5 sessions, VND billions (VNDirect finfo)' },
          { k: 'spark', t: '20 sessions', nosort: 1, f: r => U.spark(r.spark) },
          { k: 'evKey', t: 'Next event', f: r => r.ev ? `<span class="tip" title="${esc(r.ev.note)}">${esc(Fd.EVT_LABEL[r.ev.type] || r.ev.desc)} · ${F.day(r.ev.ex).slice(0, 5)}</span>` : '<span class="mute2">—</span>', tip: 'Next corporate action (ex-date) within 45 days' },
          { k: 'alKey', t: 'Alerts', f: r => `<a class="albadge ${r.al && r.al.unread ? 'hot' : r.al && r.al.active ? 'on' : ''}" href="#/alerts/${r.sym}" title="${r.al ? `${r.al.active} active alerts · ${r.al.unread} unread notifications${r.al.last ? ' · latest ' + esc(r.al.last) : ''}` : 'Set an alert for this stock'}">${U.icon('bell')}${r.al && (r.al.active || r.al.unread) ? `<span>${r.al.active}${r.al.unread ? ` · ${r.al.unread} new` : ''}</span>` : ''}</a>` },
          { k: 'note', t: 'Notes', nosort: 1, f: r => `<input data-note="${r.sym}" value="${esc(r.note)}" placeholder="Investment thesis, conditions to monitor…" style="width:220px;padding:4px 8px">` },
          { k: 'x', t: '', nosort: 1, f: r => `<button class="btn sm ghost" data-rm="${r.sym}" title="Remove from watchlist">${U.icon('x')}</button>` }], rows, { id: 'wl_' + w.id, empty: 'Add a ticker above to start your watchlist.' });
        U.onSeg(main, 'wl', v => { active = v; LS.set('wlActive', v); draw(); });
        const mut = fn => { const l = LP.wl.all(), x = l.find(q => q.id === active); fn(x, l); LP.wl.save(l); };
        const add = async () => {
          const s = $('#wAddSym').value.trim().toUpperCase(); if (!/^[A-Z0-9]{3,10}$/.test(s)) return U.toast('Invalid ticker', 'err');
          mut(x => { if (!x.items.includes(s)) x.items.push(s); }); draw();
          if (!D.has(s)) { try { await D.ensure(s); draw(); } catch { U.toast(`Could not load data ${s} – check the ticker`, 'err'); } }
        };
        $('#wAdd').onclick = add; $('#wAddSym').onkeydown = e => { if (e.key === 'Enter') add(); };
        $('#wBox').onclick = e => { const b = e.target.closest('[data-rm]'); if (b) { mut(x => { x.items = x.items.filter(s => s !== b.dataset.rm); }); draw(); } };
        $('#wBox').onchange = e => { const i = e.target.closest('[data-note]'); if (i) mut(x => { x.notes = x.notes || {}; x.notes[i.dataset.note] = i.value; }); };
        $('#wNew').onclick = () => { const n = prompt('New watchlist name:'); if (!n) return; const l = LP.wl.all(), id = 'w' + Date.now().toString(36); l.push({ id, name: n, items: [], notes: {} }); LP.wl.save(l); active = id; LS.set('wlActive', id); draw(); };
        $('#wRen').onclick = () => { const n = prompt('New name:', w.name); if (n) { mut(x => { x.name = n; }); draw(); } };
        $('#wDel').onclick = () => { const l = LP.wl.all(); if (l.length < 2) return U.toast('Keep at least one watchlist', 'err'); if (!confirm(`Delete watchlist "${w.name}"?`)) return; LP.wl.save(l.filter(q => q.id !== active)); active = null; draw(); };
        // tải dữ liệu cho mã chưa có
        rows.filter(r => r.missing).forEach(r => D.ensure(r.sym).then(() => { if (location.hash.startsWith('#/watchlist')) draw(); }).catch(() => { }));
      };
      draw();
      const upd = () => { if (document.activeElement && document.activeElement.closest('#main input')) return; draw(); };
      const offs = [LP.bus.on('fund', upd), LP.bus.on('alerts', upd)];
      return { update: upd, destroy() { offs.forEach(f => f()); } };
    }
  };

  // ================= MÁY TÍNH RỦI RO =================
  LP.pages.risk = {
    title: 'Risk calculator',
    render(main) {
      const v = Object.assign({ cap: 50000000, buy: 30000, stop: 28500, target: 33000, qty: 500, maxRisk: 2, fee: 0.15, tax: 0.1, sym: '' }, LS.get('risk', {}));
      const f = (k, l, step = 'any') => `<div class="field"><label>${l}</label><input type="number" step="${step}" data-k="${k}" value="${v[k]}"></div>`;
      main.innerHTML = `
        ${U.pageHead('Risk calculator', 'Estimate position size, potential loss and profit, and the risk/reward ratio including fees and taxes.')}
        <div class="grid g2">
          ${U.card('Inputs', `<div class="stack" style="gap:12px">
            <div class="field"><label>Get price by ticker (optional)</label><div class="row" style="flex-wrap:nowrap"><input id="rSym" placeholder="vd: FPT" value="${esc(v.sym)}" style="text-transform:uppercase;flex:1"><button class="btn" id="rFill">Fill price & ATR stop</button></div></div>
            <div class="grid g2">${f('cap', 'Capital (VND)', 1000000)}${f('maxRisk', 'Max. risk (% of capital)', 0.1)}${f('buy', 'Entry price (VND)', 50)}${f('qty', 'Quantity (shares)', 100)}${f('stop', 'Stop price (VND)', 50)}${f('target', 'Target price (VND)', 50)}${f('fee', 'Trading fee per side (%)', 0.01)}${f('tax', 'Tax on sale (%)', 0.01)}</div>
          </div>`)}
          ${U.card('Results', '<div id="rOut"></div>')}
        </div>
        <div class="mt">${U.note('Purchase value = price × shares. Potential loss = (entry price − stop price) × shares. Capital at risk = potential loss / capital. The "after-cost estimate" includes fees on both sides and tax on the sale. Slippage or consecutive limit-down sessions may prevent execution at the stop price. The 2× ATR stop is illustrative.')}</div>`;
      const calc = () => {
        U.$$('[data-k]', main).forEach(i => v[i.dataset.k] = +i.value); v.sym = $('#rSym').value.trim().toUpperCase(); LS.set('risk', v);
        const fe = v.fee / 100, tx = v.tax / 100, val = v.buy * v.qty, per = v.buy - v.stop;
        const loss = per * v.qty, gain = (v.target - v.buy) * v.qty;
        const lossF = loss + val * fe + v.stop * v.qty * (fe + tx), gainF = gain - val * fe - v.target * v.qty * (fe + tx);
        const perF = lossF / v.qty, maxQty = perF > 0 ? Math.floor(v.cap * v.maxRisk / 100 / perF / 100) * 100 : 0;
        const capQty = v.buy > 0 ? Math.floor(v.cap / (v.buy * (1 + fe)) / 100) * 100 : 0;
        const riskPct = lossF / v.cap * 100, ok = riskPct <= v.maxRisk + 1e-9, rr = loss > 0 ? gain / loss : null, rrF = lossF > 0 ? gainF / lossF : null;
        const be = v.buy * (1 + fe) / (1 - fe - tx), winNeed = rrF > 0 ? 100 / (1 + rrF) : null;
        const errs = []; if (v.stop >= v.buy) errs.push('Stop price must be below entry price.'); if (val * (1 + fe) > v.cap) errs.push('Purchase value exceeds available capital.'); if (v.qty % 100) errs.push('Use multiples of 100 shares for round lots.');
        $('#rOut').innerHTML = `
          <div class="kpis" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:14px">
            <div class="kpi"><div class="l">Capital at risk</div><div class="v ${ok ? 'up' : 'down'}">${F.n(loss / v.cap * 100, 2)}%</div><div class="s mute2">after-cost estimate ${F.n(riskPct, 2)}% · limit ${F.n(v.maxRisk, 1)}%</div></div>
            <div class="kpi"><div class="l">Risk : Reward</div><div class="v">1 : ${F.n(rr)}</div><div class="s mute2">after fees and taxes 1 : ${F.n(rrF)}</div></div>
            <div class="kpi"><div class="l">Max. shares by risk</div><div class="v">${F.v(Math.min(maxQty, capQty))}</div><div class="s mute2">by capital ${F.v(capQty)}</div></div>
          </div>
          <div class="kv">
            <span>Purchase value</span><span>${F.vnd(val)} <span class="mute2">(${F.n(val / v.cap * 100, 1)}% of capital)</span></span>
            <span>Potential loss / profit</span><span><span class="down">${F.vnd(loss)}</span> / <span class="up">${F.vnd(gain)}</span></span>
            <span>Including fees and taxes</span><span><span class="down">${F.vnd(lossF)}</span> / <span class="up">${F.vnd(gainF)}</span></span>
            <span class="tip" title="Minimum sale price to break even after fees and taxes">Break-even price</span><span>${F.vnd(be)}</span>
            <span class="tip" title="Minimum win rate for nonnegative expectancy = 1 / (1 + reward-to-risk ratio)">Minimum win rate</span><span>${winNeed != null ? F.n(winNeed, 1) + '%' : '—'}</span>
          </div>
          ${errs.length ? `<div class="terr mt-s">${errs.map(e => `<div>• ${e}</div>`).join('')}</div>` : ''}`;
      };
      U.$$('[data-k]', main).forEach(i => i.oninput = calc);
      $('#rFill').onclick = async () => {
        const s = $('#rSym').value.trim().toUpperCase(); if (!s) return;
        try {
          const b = await D.ensure(s, { trackIt: false }), A = I.atr(b), atr = A[A.length - 1] * 1000, px = b[b.length - 1].close * 1000, ex = D.metaOf(s).ex;
          const tk = p => M.roundTick(p / 1000, ex) * 1000;
          const q = U.$('[data-k="buy"]'); q.value = Math.round(tk(px)); U.$('[data-k="stop"]').value = Math.round(tk(px - 2 * atr)); U.$('[data-k="target"]').value = Math.round(tk(px + 4 * atr));
          calc(); U.toast(`${s}: price ${F.vnd(px)}, ATR14 ≈ ${F.vnd(atr)} → stop at 2× ATR, target at 4× ATR (example)`, 'ok');
        } catch { U.toast('Failed to load ticker data ' + s, 'err'); }
      };
      calc();
      return {};
    }
  };

  // ================= SAO LƯU =================
  LP.pages.backup = {
    title: 'Backup',
    render(main) {
      const S = LP.store;
      const draw = () => {
        const p = LS.get('paper', { accounts: [] }), wl = LP.wl.all(), last = LS.get('lastBackup', null), st = D.status();
        const n = S.pending(), mk = S.health && S.health.market;
        const where = S.mode === 'server'
          ? `<div class="row" style="margin-bottom:12px"><span class="badge ok">PostgreSQL · Docker</span>${n ? `<span class="badge warn">pending sync ${n}</span>` : '<span class="badge info">synced</span>'}</div>
             <div class="kv"><span>Data entries</span><span>${S.userKeys().length}</span><span>Last sync</span><span>${F.time(S.lastSync)}</span>${S.error ? `<span>Last error</span><span class="down">${esc(S.error)}</span>` : ''}</div>
             <div class="mt">${U.note('Automatic database backups are stored in <b>backups</b> at startup and every 24 hours for 30 days. The database retains the last 50 revisions.', 'info')}</div>
             <button class="btn block mt" id="bkSync">${U.icon('refresh')} Sync now</button>`
          : `<div class="row" style="margin-bottom:12px"><span class="badge warn">${S.mode === 'degraded' ? 'Database unavailable' : 'Browser only'}</span></div>
             ${U.note(S.mode === 'degraded' ? 'The server is online. Data stays in this browser and syncs once the database is ready.'
    : location.protocol === 'file:' ? 'Opening index.html directly stores data only in this browser. Start Life Planner with <b>BAT_DAU.cmd</b> (Docker) to save to the database.'
    : 'Docker is offline. Your data stays in this browser and <b>syncs automatically</b> when Docker starts at the same web address. Download a JSON backup in the meantime.')}`;
        main.innerHTML = `
          ${U.pageHead('Backup & restore', 'Back up your watchlists, screens, paper trading accounts and order history. Market data reloads from the provider.')}
          <div class="grid g2">
            ${U.card('Storage', where)}
            ${U.card('Export backup', `<div class="kv"><span>Watchlists</span><span>${wl.length}</span><span>Paper trading accounts</span><span>${p.accounts.length}</span><span>Paper orders</span><span>${LP.sum(p.accounts, a => a.orders.length)}</span><span>Last export</span><span>${last ? F.dt(last / 1000) : '<span class="ref">none yet</span>'}</span></div>
              <button class="btn pri block mt" id="bkExp">${U.icon('download')} Download backup (.json)</button>
              <div class="small mute2 mt-s">Save a copy to external storage or transfer it to another computer.</div>`)}
            ${U.card('Restore from file', `<label class="btn block" for="bkFile">${U.icon('plus')} Select backup (.json)…</label><input type="file" id="bkFile" accept=".json,application/json" hidden>
              <div class="mt-s">${U.note('Restoring will <b>replace</b> all current personal data' + (S.mode === 'server' ? ' in the database. The current version remains in database history.' : ' in this browser.'))}</div>`)}
            ${U.card('Market data cache', `<div class="kv"><span>Prices updated</span><span>${F.time(st.lastSync)}</span><span>Requests / errors / retries</span><span>${st.net.req} / ${st.net.fail} / ${st.net.retry}</span><span>Failed tickers</span><span>${st.errors.length}</span>${mk ? `<span>Server cache (hits / fetches)</span><span>${mk.hit} / ${mk.miss}</span>` : ''}</div>
              <button class="btn block mt" id="bkClear">Clear cache & reload data</button>`)}
          </div>`;
        $('#bkExp').onclick = () => {
          const data = { app: 'life-planner-investment', version: 2, exportedAt: new Date().toISOString(), data: {} };
          S.userKeys().forEach(k => { data.data[k] = localStorage.getItem(k); });
          const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
          a.download = `investment-saoluu-${M.dayKey(M.now())}.json`; a.click(); LS.set('lastBackup', Date.now()); draw();
        };
        $('#bkFile').onchange = async e => {
          const f = e.target.files[0]; e.target.value = ''; if (!f) return;
          try {
            const j = JSON.parse(await f.text());
            if (j.app !== 'life-planner-investment' || !j.data) throw new Error('This file is not a valid Life Planner backup.');
            if (!confirm(`Restore backup from ${String(j.exportedAt || '').slice(0, 10)}? This will replace current personal data.`)) return;
            await S.replaceAll(j.data);
            U.toast('Data restored', 'ok'); draw();
          } catch (err) { U.toast('Error: ' + err.message, 'err'); }
        };
        const sb = $('#bkSync');
        if (sb) sb.onclick = async () => {
          sb.disabled = true;
          try { await S.pull(); await S.push(); U.toast(S.error ? 'Sync failed: ' + S.error : 'Database synced', S.error ? 'err' : 'ok'); }
          catch (err) { U.toast('Cannot connect to the database: ' + err.message, 'err'); }
          draw();
        };
        $('#bkClear').onclick = async () => { if (!confirm('Clear and reload all cached market data? Personal data will be preserved.')) return; await D.clearCache(); location.reload(); };
      };
      draw();
      const off = LP.bus.on('store', () => { if (!document.activeElement || document.activeElement.tagName !== 'INPUT') draw(); });
      return { destroy: off };
    }
  };
})();
