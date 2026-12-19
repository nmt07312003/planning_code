/* Trang Phân tích cổ phiếu: chọn mã bất kỳ, biểu đồ nến nhiều khung, ba nhóm phân tích (kỹ thuật · dòng tiền · cơ bản),
   BCTC, đối chiếu chỉ số, so sánh ngành, khối ngoại/tự doanh, sự kiện quyền. Chỉ trình bày dữ kiện, không khuyến nghị. */
(function () {
  const LP = window.LP, D = LP.data, M = LP.mkt, I = window.IND, F = LP.F, U = LP.ui, esc = LP.esc, cls = LP.cls, LS = LP.LS;
  const $ = U.$, FD = () => LP.fund;
  const st = Object.assign({ tf: 'D', ov: { ma20: true, ma50: true, ma200: false, bb: false }, sub: 'rsi', tab: 'tech', deep: 'fs', fsType: 'Q', invN: 120, invG: 'f' }, LS.get('stockView', {}));
  const save = () => LS.set('stockView', st);
  const TF = [['15', '15 min'], ['60', '1 hour'], ['D', 'Daily'], ['W', 'Weekly'], ['M', 'Monthly']];
  const SUB = [['rsi', 'RSI'], ['macd', 'MACD'], ['mfi', 'MFI'], ['obv', 'OBV'], ['ad', 'A/D'], ['none', 'Hide']];
  const OV = [['ma10', 'MA10', '#FF8A5B'], ['ma20', 'MA20', '#E8BA54'], ['ma50', 'MA50', '#4B9EFF'], ['ma200', 'MA200', '#C77DFF'], ['ema20', 'EMA20', '#36C5F0'], ['bb', 'Bollinger', '#7D8FA3'],
    ['fibo', 'Fibonacci', '#B9A16B'], ['trend', 'Trendline', '#9BAEC1'], ['pat', 'Candlestick patterns', '#E07BB0']];
  const DEEP = [['fs', 'Financial statements'], ['ratio', 'Ratios & benchmarks'], ['peer', 'Peer comparison'], ['inv', 'Foreign & proprietary trading'], ['evt', 'Corporate actions'], ['news', 'News']];
  const ok = F.ok, fr = (x, d = 1) => ok(x) ? F.n(x * 100, d) + '%' : '—', ty = x => ok(x) ? F.ty(x) : '—';
  const T = (label, tip) => `<span class="tip" title="${esc(tip)}">${label}</span>`;

  function pickerHtml(sym) {
    const sectors = [...new Set(M.UNIVERSE.map(x => x.sector))], m = D.metaOf(sym);
    const recent = LS.get('recentStocks', []).filter(s => s !== sym).slice(0, 7);
    return `<section class="card" style="margin-bottom:14px"><div class="card-b" style="padding:10px 14px"><div class="picker">
      <input id="stPick" list="stList" value="${esc(sym)}" style="width:130px;text-transform:uppercase;font-weight:650" placeholder="Enter ticker…" autocomplete="off">
      <datalist id="stList">${M.UNIVERSE.map(x => `<option value="${x.sym}">${esc(x.name)} · ${esc(M.sectorLabel(x.sector))}</option>`).join('')}</datalist>
      <button class="btn pri" id="stGo">View</button>
      <span class="small mute2" style="margin-left:8px">or browse by sector</span>
      <select id="stSec">${sectors.map(s => `<option value="${esc(s)}" ${m.sector === s ? 'selected' : ''}>${esc(M.sectorLabel(s))}</option>`).join('')}</select>
      <select id="stSym"></select>
      <span class="spacer"></span>
      <span class="recent small mute2">${recent.length ? 'Recent' + recent.map(s => `<a href="#/stock/${s}">${s}</a>`).join('') : ''}</span>
    </div></div></section>`;
  }
  function bindPicker(root, sym) {
    const go = v => { v = (v || '').trim().toUpperCase(); if (!/^[A-Z0-9]{3,10}$/.test(v)) return U.toast('Invalid ticker', 'err'); location.hash = '#/stock/' + v; };
    $('#stGo').onclick = () => go($('#stPick').value);
    $('#stPick').onkeydown = e => { if (e.key === 'Enter') go(e.target.value); };
    $('#stPick').onfocus = e => e.target.select();
    $('#stPick').onchange = e => { const v = e.target.value.trim().toUpperCase(); if (D.metaOf(v) && M.UNIVERSE.some(x => x.sym === v)) go(v); };
    const fill = () => { const s = $('#stSec').value; $('#stSym').innerHTML = `<option value="">— Select ticker —</option>` + M.UNIVERSE.filter(x => x.sector === s).map(x => `<option value="${x.sym}" ${x.sym === sym ? 'selected' : ''}>${x.sym} · ${esc(x.name)}</option>`).join(''); };
    $('#stSec').onchange = fill; $('#stSym').onchange = e => e.target.value && go(e.target.value); fill();
  }

  LP.pages.stock = {
    title: 'Stock analysis',
    render(main, arg) {
      const sym = String(arg || LS.get('lastStock', 'FPT')).toUpperCase().trim();
      const ctx = { alive: true, sym, gen: 0, charts: [], f: {} };
      main.innerHTML = pickerHtml(sym) + `<div id="stBody">${U.skel(3)}</div>`;
      bindPicker(main, sym);
      load(ctx);
      const off = LP.bus.on('fund', () => { if (ctx.alive && ctx.hist) { fillMini(ctx); if (st.deep === 'peer') drawDeep(ctx); } });
      return { update: () => ctx.alive && ctx.hist && live(ctx), destroy: () => { ctx.alive = false; off(); } };
    }
  };

  async function load(ctx) {
    let hist = [];
    try { hist = await D.history(ctx.sym); } catch { hist = D.bars(ctx.sym) || []; }
    if (!ctx.alive) return;
    if (!hist.length) { $('#stBody').innerHTML = U.empty(`No data for <b>${esc(ctx.sym)}</b>. Check your connection and confirm the stock is listed on HOSE, HNX or UPCoM.`); return; }
    await D.ensureUpRef(ctx.sym, hist).catch(() => null);
    if (!ctx.alive) return;
    LS.set('lastStock', ctx.sym); LS.set('recentStocks', [ctx.sym, ...LS.get('recentStocks', []).filter(s => s !== ctx.sym)].slice(0, 8));
    ctx.hist = hist; body(ctx);
  }

  // ---------- Dữ liệu cơ bản / nhà đầu tư của mã (tải lười, dùng chung trong trang) ----------
  function need(ctx, k) {
    const f = ctx.f, s = ctx.sym, Fd = FD(), t = M.dayKey(M.now());
    if (!f[k]) f[k] = ({
      r: () => Fd.ratios([s]).then(x => x[s] || {}),
      q: () => Fd.statements(s, 'Q'),
      y: () => Fd.statements(s, 'Y'),
      inv: () => Fd.investors([s], M.addDays(t, -560)).then(x => x[s] || []),
      evt: () => Fd.events([s], M.addDays(t, -800), M.addDays(t, 180))
    })[k]().catch(e => { delete f[k]; throw e; });
    return f[k];
  }

  // ---------- chỉ báo trên nến ngày ----------
  function analyze(b) {
    const c = b.map(x => x.close), n = c.length - 1;
    const ma20 = I.sma(c, 20), ma50 = I.sma(c, 50), ma200 = I.sma(c, 200), rsi = I.rsi(c), mc = I.macd(c), bb = I.bollinger(c);
    const atr = I.atr(b), mfi = I.mfi(b), cmf = I.cmf(b), obv = I.obv(b), ad = I.ad(b), pv = I.pivots(b), ema20 = I.ema(c, 20);
    const y = b.slice(-250), hi52 = Math.max(...y.map(x => x.high)), lo52 = Math.min(...y.map(x => x.low));
    const ret = k => n >= k ? (c[n] / c[n - k] - 1) * 100 : null;
    const cross = [0, 1, 2, 3, 4].map(k => n - k - 1 >= 0 && mc.macd[n - k] != null && mc.signal[n - k - 1] != null ? Math.sign(mc.macd[n - k] - mc.signal[n - k]) - Math.sign(mc.macd[n - k - 1] - mc.signal[n - k - 1]) : 0).find(x => x !== 0) || 0;
    const pb = bb.up[n] != null && bb.up[n] !== bb.lo[n] ? (c[n] - bb.lo[n]) / (bb.up[n] - bb.lo[n]) : null;
    return { c, n, ma20, ma50, ma200, ema20, rsi, mc, bb, pb, atr, mfi, cmf, obv, ad, pv, hi52, lo52, ret, cross, vol: I.volatility(c, 20), obv20: obv[n] - obv[Math.max(0, n - 20)], ad20: ad[n] - ad[Math.max(0, n - 20)] };
  }

  function headHtml(ctx, s) {
    const m = D.metaOf(ctx.sym), pc = M.priceClass(s.close, s), A = ctx.A;
    const lists = LP.wl.all(), livePh = M.sessionStatus().live && s.day === M.dayKey(M.now());
    const pos = A.hi52 > A.lo52 ? (s.close - A.lo52) / (A.hi52 - A.lo52) * 100 : 50;
    const exSel = m.custom ? `<select id="exSel" title="The exchange determines daily price limits. Select the correct exchange for tickers outside the list.">${['HOSE', 'HNX', 'UPCOM'].map(x => `<option ${x === m.ex ? 'selected' : ''}>${x}</option>`).join('')}</select>${m.exGuess ? '<span class="badge warn" title="Exchange unconfirmed">exchange?</span>' : ''}` : `<span class="badge">${m.ex}</span>`;
    const stat = (l, v, c = '') => `<div><div class="l">${l}</div><div class="v ${c}">${v}</div></div>`;
    const ev = FD().nextEvent(ctx.sym);
    return `<div class="row" style="align-items:flex-start;gap:16px">
        <div style="min-width:0">
          <div class="row"><h1 class="sym-h">${esc(ctx.sym)}</h1>${exSel}<span class="badge">${esc(M.sectorLabel(m.sector))}</span><span class="muted">${esc(m.name)}</span>
            ${ev ? `<span class="badge info" title="${esc(ev.note)}">${esc(FD().EVT_LABEL[ev.type] || ev.desc)} · ${F.day(ev.ex)}</span>` : ''}</div>
          <div class="quote"><span class="px ${pc}">${F.p(s.close)}</span><span class="chg-pill ${pc}">${s.noTrade ? 'No trades' : `${F.sgn(s.chg)} · ${F.pct(s.pct)}`}</span>
            <span class="small mute2">Session ${F.day(s.day)}${livePh ? ' · <span class="up">trading</span>' : ''}${s.noTrade ? ' · no trades this session' : ''}</span></div>
        </div>
        <span class="spacer"></span>
        <div class="row"><select id="wlSel">${lists.map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('')}</select><button class="btn" id="addWl">${U.icon('star')} Watch</button>
          <a class="btn" href="#/alerts/${ctx.sym}">${U.icon('bell')} Set alert</a><a class="btn" href="#/compare/${ctx.sym}">${U.icon('compare')} Compare</a>
          <a class="btn" href="#/plans/${ctx.sym}">Plan a trade</a><a class="btn pri" href="#/paper/${ctx.sym}">Paper trading</a></div>
      </div>
      <div class="stats">
        ${stat('Reference', F.p(s.ref) + (s.refApprox ? '≈' : ''), 'ref')}${stat('Ceiling', F.p(s.ceil), 'ceil')}${stat('Floor', F.p(s.floor), 'floor')}
        ${stat('Open', F.p(s.open), M.priceClass(s.open, s))}${stat('High', F.p(s.high), M.priceClass(s.high, s))}${stat('Low', F.p(s.low), M.priceClass(s.low, s))}
        ${stat('Total vol.', F.vk(s.volume))}${stat('Est. turnover', F.ty(s.value) + ' B')}${stat('Rel. vol.', s.rvol != null ? F.n(s.rvol) + '×' : '—', s.rvol >= 2 ? 'ref' : '')}
        <div class="wide"><div class="l">52-week range ${F.p(A.lo52)} – ${F.p(A.hi52)}</div><div class="rng"><i style="left:${Math.max(0, Math.min(100, pos))}%"></i></div></div>
      </div>`;
  }

  function body(ctx) {
    const s = D.snapOf(ctx.sym, ctx.hist); ctx.A = analyze(ctx.hist);
    $('#stBody').innerHTML = `
      <section class="card"><div class="card-b" id="stHead">${headHtml(ctx, s)}</div></section>
      <div class="grid g31 mt">
        <section class="card">
          <header class="card-h">${U.seg('tf', TF, st.tf)}${U.seg('sub', SUB, st.sub)}</header>
          <div class="ovbar">${OV.map(([k, l, c]) => `<button type="button" class="chip ${st.ov[k] ? 'on' : ''}" data-ov="${k}"><i style="background:${c}"></i>${l}</button>`).join('')}</div>
          <div class="card-b" style="padding:6px 6px 8px">
            <div class="chart" id="cMain"></div><div class="chart sm" id="cSub" ${st.sub === 'none' ? 'hidden' : ''}></div>
            <div class="small mute2" style="padding:6px 8px 0">VNDirect prices are adjusted for corporate actions and may differ from actual trades before the ex-date. Intraday charts show recent data. Automatic Fibonacci levels, trend lines and patterns based on local highs and lows are illustrative. Last 60 sessions: ENG = engulfing, H = hammer, SS = shooting star, gray dot = doji.</div>
          </div>
        </section>
        <div class="stack">
          ${U.card('Analysis', '<div id="anBox"></div>', { actions: U.seg('an', [['tech', 'Technicals'], ['flow', 'Money flow'], ['fund', 'Fundamentals']], st.tab) })}
          ${U.card('Technical snapshot', checksHtml(ctx, s), { actions: '<span class="small mute2">market data only</span>' })}
        </div>
      </div>
      <section class="card mt"><header class="card-h">${U.seg('deep', DEEP, st.deep)}<div class="card-a" id="deepAct"></div></header><div class="card-b" id="deepBody"></div></section>`;
    bindHead(ctx);
    drawAn(ctx, s);
    U.onSeg($('#stBody'), 'an', v => { st.tab = v; save(); drawAn(ctx, D.snapOf(ctx.sym, ctx.hist)); });
    U.onSeg($('#stBody'), 'tf', v => { st.tf = v; save(); draw(ctx); });
    U.onSeg($('#stBody'), 'sub', v => { st.sub = v; save(); $('#cSub').hidden = v === 'none'; draw(ctx); });
    U.onSeg($('#stBody'), 'deep', v => { st.deep = v; save(); drawDeep(ctx); });
    U.$$('[data-ov]', $('#stBody')).forEach(b => b.onclick = () => { st.ov[b.dataset.ov] = !st.ov[b.dataset.ov]; b.classList.toggle('on', st.ov[b.dataset.ov]); save(); draw(ctx); });
    draw(ctx);
    drawDeep(ctx);
  }
  function bindHead(ctx) {
    $('#addWl').onclick = () => { const w = LP.wl.add(ctx.sym, $('#wlSel').value); D.track(ctx.sym); U.toast(`Added ${ctx.sym} to "${w.name}"`, 'ok'); };
    const ex = $('#exSel'); if (ex) ex.onchange = () => { D.setExchange(ctx.sym, ex.value); body(ctx); };
  }

  // ---------- Ô phân tích (bên phải) ----------
  function drawAn(ctx, s) { const b = $('#anBox'); if (!b) return; b.innerHTML = anHtml(ctx, s, st.tab); if (st.tab !== 'tech') fillMini(ctx); }
  const needDocker = what => U.note(`${what} comes from VNDirect finfo and requires the server. Start Life Planner with <b>BAT_DAU.cmd</b> (Docker).`);
  function anHtml(ctx, s, tab) {
    const A = ctx.A, n = A.n;
    if (tab === 'flow') return `<div class="kv">
      ${T('MFI(14)', 'Money Flow Index uses volume-weighted RSI with typical price (H+L+C)/3. >80 overbought, <20 oversold.')}<span>${F.n(A.mfi[n], 1)}</span>
      ${T('CMF(20)', 'Chaikin Money Flow = Σ(close location value × volume) / Σ volume over 20 sessions. >0 indicates accumulation.')}<span class="${cls(A.cmf[n])}">${F.n(A.cmf[n], 3)}</span>
      ${T('20D OBV change', 'On-Balance Volume adds volume on up days and subtracts volume on down days.')}<span class="${cls(A.obv20)}">${F.sgn(A.obv20, 0)}</span>
      ${T('20D A/D change', 'Accumulation/Distribution accumulates volume × ((C−L) − (H−C)) / (H−L).')}<span class="${cls(A.ad20)}">${F.sgn(A.ad20, 0)}</span>
      ${T('Relative Volume', 'Session volume divided by average volume over the previous 20 sessions.')}<span>${s.rvol != null ? F.n(s.rvol) + '×' : '—'}</span>
      <span>20D avg. turnover</span><span>${F.ty(s.avgVal20)} B</span></div>
      <div id="miniInv" class="mt-s"></div>
      <div class="mt">${U.note('Price and volume alone cannot establish investor intent. Turnover measures trading activity. Net buying = group purchases − group sales. Aggressor-side data is unavailable.')}</div>`;
    if (tab === 'fund') return `<div id="miniFund">${FD().available() ? U.skel(1) : needDocker('Key ratios')}</div>`;
    return `<div class="kv">
      ${T('MA20 / MA50', 'Average closing price over 20 and 50 sessions. These lagging indicators track short- and medium-term trends.')}<span>${F.p(A.ma20[n])} / ${F.p(A.ma50[n])}</span>
      ${T('MA200 · EMA20', 'MA200 averages 200 sessions. EMA20 weights recent prices more heavily and reacts faster than MA20.')}<span>${F.p(A.ma200[n])} · ${F.p(A.ema20[n])}</span>
      ${T('RSI(14)', 'RSI = 100 − 100/(1+RS), where RS = average gain / average loss over 14 sessions (Wilder). >70 overbought, <30 oversold. Strong trends may sustain extreme readings.')}<span class="${A.rsi[n] > 70 ? 'down' : A.rsi[n] < 30 ? 'up' : ''}">${F.n(A.rsi[n], 1)}</span>
      ${T('MACD / Signal', 'MACD = EMA12 − EMA26. The signal line is the 9-period EMA of MACD.')}<span>${F.n(A.mc.macd[n], 3)} / ${F.n(A.mc.signal[n], 3)}</span>
      ${T('Bollinger (20, 2σ) · %B', 'MA20 ± 2 standard deviations. %B = (price − lower band) / (upper band − lower band). 0 marks the lower band and 1 the upper band.')}<span>${F.p(A.bb.lo[n])} – ${F.p(A.bb.up[n])} · ${F.n(A.pb, 2)}</span>
      ${T('ATR(14)', '14-session average true range (Wilder), a measure of volatility for stop placement.')}<span>${F.p(A.atr[n])} <span class="mute2">(${F.n(A.atr[n] / A.c[n] * 100, 1)}%)</span></span>
      ${T('Annualized volatility', 'Standard deviation of 20 daily log returns × √250.')}<span>${F.n(A.vol, 1)}%</span>
      ${T('Support / resistance', 'Most recent swing low and high within 120 sessions (±5 sessions). Indicative only.')}<span><span class="up">${F.p(A.pv.support)}</span> / <span class="down">${F.p(A.pv.resistance)}</span></span>
      <span>Return · 1M · 3M · 6M · 1Y</span><span>${[21, 63, 126, 250].map(k => `<span class="${cls(A.ret(k))}">${F.pct(A.ret(k), 1)}</span>`).join(' · ')}</span></div>`;
  }
  async function fillMini(ctx) {
    if (!FD().available()) { const b = $('#miniInv'); if (b) b.innerHTML = `<div class="small mute2">Foreign and proprietary trading data requires Docker.</div>`; return; }
    if (st.tab === 'flow') {
      try {
        const rows = await need(ctx, 'inv'); const b = $('#miniInv'); if (!b || st.tab !== 'flow') return;
        if (!rows.length) { b.innerHTML = '<div class="small mute2">No foreign or proprietary trading data.</div>'; return; }
        const s = k => FD().flowSum(rows, { n: k }), last = rows[rows.length - 1], sk = FD().streak(rows), r = FD().ratio(ctx.sym) || {};
        b.innerHTML = `<div class="kv">
          ${T('Net foreign buying · 1D · 5D · 20D', 'Foreign purchases minus sales, including matched and negotiated trades, in VND billions.')}<span>${[1, 5, 20].map(k => `<span class="${cls(s(k).fn)}">${F.sgn(s(k).fn / 1e9, 1)}</span>`).join(' · ')}</span>
          <span>Foreign trading streak</span><span class="${cls(sk)}">${sk ? `${Math.abs(sk)} ${Math.abs(sk) === 1 ? 'session' : 'sessions'} of net ${sk > 0 ? 'buying' : 'selling'}` : '—'}</span>
          ${T('Net proprietary buying · 5D · 20D', 'Securities firms’ proprietary purchases minus sales, in VND billions.')}<span>${[5, 20].map(k => `<span class="${cls(s(k).pn)}">${F.sgn(s(k).pn / 1e9, 1)}</span>`).join(' · ')}</span>
          ${T('Foreign room available', 'Shares still available to foreign investors / total foreign ownership limit.')}<span>${ok(last.room) && last.troom ? `${F.vk(last.room)} <span class="mute2">(${F.n(last.room / last.troom * 100, 1)}%)</span>` : '—'}</span>
          <span>Foreign ownership</span><span>${fr(r.fown)}</span></div><div class="small mute2 mt-s">Data as of ${F.day(last.d)} · VNDirect finfo</div>`;
      } catch (e) { const b = $('#miniInv'); if (b) b.innerHTML = `<div class="small down">Failed to load foreign and proprietary trades. ${esc(e.message)}</div>`; }
      return;
    }
    if (st.tab !== 'fund') return;
    try {
      const [r, q] = await Promise.all([need(ctx, 'r'), need(ctx, 'q')]); const b = $('#miniFund'); if (!b || st.tab !== 'fund') return;
      const s = D.snapOf(ctx.sym, ctx.hist), m = FD().metrics(q, r, s.close) || {}, bank = m.form === 'BANK';
      b.innerHTML = `<div class="kv">
        ${T('Market cap', 'Price × shares outstanding (provider data).')}<span>${ty(r.mcap)} B</span>
        ${T('P/E · P/B', 'P/E = price / trailing EPS. P/B = price / book value per share. Provider data as of ' + (r.d ? r.d.pe : '—'))}<span>${F.n(r.pe, 1)} · ${F.n(r.pb, 2)}</span>
        ${T('EPS (TTM)', 'Trailing four-quarter profit attributable to parent shareholders / shares outstanding, in VND.')}<span>${F.v(r.eps)} ₫</span>
        ${T('ROE · ROA', 'Trailing net income / average equity or total assets over five quarters (provider data).')}<span>${fr(r.roe)} · ${fr(r.roa)}</span>
        ${bank ? T('Loan-to-deposit ratio', 'Customer loans / customer deposits from the latest quarterly financial statements.') + `<span>${fr(m.ldr)}</span>` : T('Gross margin · D/E', 'Trailing gross margin from the provider. Debt-to-equity = total borrowings / shareholders’ equity.') + `<span>${fr(r.gm)} · ${F.n(m.de, 2)}</span>`}
        ${T('Net income growth (TTM YoY)', 'Profit attributable to parent shareholders over the last four quarters compared with the preceding four quarters.')}<span class="${cls(m.npY)}">${F.pct(m.npY, 1)}</span>
        ${T('Dividend yield', 'Cash dividend per share / market price (provider data).')}<span>${fr(r.dy)}</span>
        <span>Beta · Foreign ownership</span><span>${F.n(r.beta, 2)} · ${fr(r.fown)}</span></div>
        <div class="small mute2 mt-s">Latest financial statements ${m.fd ? qLabel(m.fd) : '—'}${m.pub ? ` · recorded on ${F.day(m.pub)}` : ''}. See details below.</div>`;
    } catch (e) { const b = $('#miniFund'); if (b) b.innerHTML = U.empty('Could not load key ratios. ' + esc(e.message)); }
  }

  function checksHtml(ctx, s) {
    const A = ctx.A, n = A.n, c = A.c[n];
    const row = (l, v, k) => `<div><span class="muted">${l}</span><span class="${k}">${v}</span></div>`;
    const cmp = (x, y) => x == null || y == null ? ['—', ''] : x > y ? ['Above', 'up'] : ['Below', 'down'];
    const r1 = cmp(c, A.ma20[n]), r2 = cmp(c, A.ma50[n]), r3 = cmp(A.ma20[n], A.ma50[n]), r4 = cmp(c, A.ma200[n]);
    const rsi = A.rsi[n], rz = rsi == null ? ['—', ''] : rsi >= 70 ? ['Overbought (≥70)', 'down'] : rsi <= 30 ? ['Oversold (≤30)', 'up'] : ['Neutral', 'muted'];
    const md = A.mc.macd[n] > A.mc.signal[n] ? ['Above signal', 'up'] : ['Below signal', 'down'];
    const pos = A.hi52 > A.lo52 ? (c - A.lo52) / (A.hi52 - A.lo52) * 100 : null;
    const pats = I.patterns(ctx.hist, ctx.hist.length - 3).filter(p => p.type !== 'doji');
    return `<div class="checks">
      ${row('Price vs MA20', `${r1[0]} ${A.ma20[n] ? `(${F.pct((c / A.ma20[n] - 1) * 100, 1)})` : ''}`, r1[1])}
      ${row('Price vs MA50', `${r2[0]} ${A.ma50[n] ? `(${F.pct((c / A.ma50[n] - 1) * 100, 1)})` : ''}`, r2[1])}
      ${row('Price vs MA200', r4[0], r4[1])}
      ${row('MA20 so MA50', r3[0], r3[1])}
      ${row('RSI(14)', `${F.n(rsi, 1)} · ${rz[0]}`, rz[1])}
      ${row('MACD', md[0] + (A.cross ? ` · crossed ${A.cross > 0 ? 'above' : 'below'}` : ''), md[1])}
      ${row('Volume vs 20D average', s.rvol != null ? F.n(s.rvol) + '×' : '—', s.rvol >= 2 ? 'ref' : 'muted')}
      ${row('Position in 52-week range', pos != null ? F.n(pos, 0) + '%' : '—', 'muted')}
      ${row('Candlestick patterns · last 3 sessions', pats.length ? pats.map(p => p.label).join(', ') : 'None', pats.length ? (pats[pats.length - 1].bull ? 'up' : 'down') : 'muted')}
    </div>`;
  }

  // ---------- biểu đồ ----------
  async function draw(ctx) {
    const my = ++ctx.gen; let bars;
    const intra = st.tf === '15' || st.tf === '60';
    if (st.tf === 'D') bars = ctx.hist;
    else if (st.tf === 'W' || st.tf === 'M') bars = I.aggregate(ctx.hist, st.tf);
    else { try { bars = (await D.intraday(ctx.sym, st.tf, st.tf === '15' ? 30 : 120)).map(x => ({ ...x, time: x.time + M.VN })); } catch { bars = []; } }
    if (my !== ctx.gen || !ctx.alive || !$('#cMain')) return;
    ctx.charts.forEach(U.disposeChart); ctx.charts = [];
    if (!bars.length) { $('#cMain').innerHTML = U.empty('No data for this interval.'); $('#cSub').innerHTML = ''; return; }
    const c = bars.map(b => b.close);
    const mc = U.chart($('#cMain'), { timeScale: { timeVisible: intra, secondsVisible: false }, rightPriceScale: { scaleMargins: { top: 0.08, bottom: 0.22 } } }); if (!mc) return;
    ctx.charts.push(mc);
    const cs = mc.addCandlestickSeries({ upColor: '#20C997', downColor: '#F05D68', borderVisible: false, wickUpColor: '#20C997', wickDownColor: '#F05D68', priceFormat: { type: 'price', precision: 2, minMove: 0.01 } });
    cs.setData(bars);
    const vs = mc.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'vol', lastValueVisible: false, priceLineVisible: false });
    mc.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    vs.setData(bars.map(b => ({ time: b.time, value: b.volume, color: b.close >= b.open ? 'rgba(32,201,151,.35)' : 'rgba(240,93,104,.35)' })));
    const lineData = arr => arr.map((v, i) => v == null ? null : { time: bars[i].time, value: v }).filter(Boolean);
    const ln = (arr, color, w = 1.2, style = 0) => { const s = mc.addLineSeries({ color, lineWidth: w, lineStyle: style, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }); s.setData(lineData(arr)); return arr; };
    const ovv = {};
    if (st.ov.ma10) ovv.MA10 = ln(I.sma(c, 10), '#FF8A5B');
    if (st.ov.ma20) ovv.MA20 = ln(I.sma(c, 20), '#E8BA54');
    if (st.ov.ma50) ovv.MA50 = ln(I.sma(c, 50), '#4B9EFF');
    if (st.ov.ma200) ovv.MA200 = ln(I.sma(c, 200), '#C77DFF');
    if (st.ov.ema20) ovv.EMA20 = ln(I.ema(c, 20), '#36C5F0');
    if (st.ov.bb) { const b = I.bollinger(c); ln(b.up, '#7D8FA3', 1, 2); ln(b.lo, '#7D8FA3', 1, 2); }
    if (st.tf === 'D') {
      const A = ctx.A;
      if (A.pv.support) cs.createPriceLine({ price: A.pv.support, color: 'rgba(32,201,151,.7)', lineStyle: 2, lineWidth: 1, title: 'Support' });
      if (A.pv.resistance) cs.createPriceLine({ price: A.pv.resistance, color: 'rgba(240,93,104,.7)', lineStyle: 2, lineWidth: 1, title: 'Resistance' });
    }
    if (st.ov.fibo) {
      const fb = I.fibo(bars, intra ? 200 : st.tf === 'D' ? 120 : 60);
      if (fb) fb.levels.forEach(l => cs.createPriceLine({ price: l.p, color: l.r === 0 || l.r === 1 ? 'rgba(185,161,107,.75)' : 'rgba(185,161,107,.45)', lineStyle: 1, lineWidth: 1, axisLabelVisible: false, title: `Fib ${F.n(l.r * 100, 1)}%` }));
    }
    if (st.ov.trend) {
      const tl = I.trendlines(bars);
      const seg = (t, color) => { if (!t) return; const s = mc.addLineSeries({ color, lineWidth: 1.5, lineStyle: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }); s.setData([{ time: bars[t.i1].time, value: t.p1 }, { time: bars[t.i2].time, value: t.p2 }, ...(t.n > t.i2 ? [{ time: bars[t.n].time, value: t.pe }] : [])]); };
      seg(tl.sup, 'rgba(32,201,151,.85)'); seg(tl.res, 'rgba(240,93,104,.85)');
    }
    if (st.ov.pat) {
      const ps = I.patterns(bars, Math.max(1, bars.length - 60)), SHORT = { bull_engulf: 'ENG', bear_engulf: 'ENG', hammer: 'H', shooting: 'SS', doji: '' };
      cs.setMarkers(ps.map(p => ({ time: bars[p.i].time, position: p.bull === false ? 'aboveBar' : 'belowBar', color: p.bull === true ? '#20C997' : p.bull === false ? '#F05D68' : '#7D8FA3', shape: p.bull === true ? 'arrowUp' : p.bull === false ? 'arrowDown' : 'circle', size: p.type === 'doji' ? 0.5 : 1, text: SHORT[p.type] })));
    }
    // chú giải OHLC theo con trỏ
    const lg = document.createElement('div'); lg.className = 'legend'; $('#cMain').appendChild(lg);
    const idx = new Map(bars.map((b, i) => [b.time, i]));
    const show = i => {
      const b = bars[i], p = bars[i - 1], ch = p ? (b.close / p.close - 1) * 100 : null, k = cls(b.close - (p ? p.close : b.open));
      lg.innerHTML = `<span>O <b class="${k}">${F.p(b.open)}</b></span><span>H <b class="${k}">${F.p(b.high)}</b></span><span>L <b class="${k}">${F.p(b.low)}</b></span><span>C <b class="${k}">${F.p(b.close)}</b></span><span><b class="${k}">${F.pct(ch)}</b></span><span>Vol. <b>${F.vk(b.volume)}</b></span>` +
        Object.entries(ovv).map(([nm, arr]) => `<span>${nm} <b>${F.p(arr[i])}</b></span>`).join('');
    };
    show(bars.length - 1);
    mc.subscribeCrosshairMove(p => { const i = p && p.time != null ? idx.get(p.time) : null; show(i != null ? i : bars.length - 1); });
    ctx.series = { cs, vs };
    // chỉ báo phụ
    if (st.sub !== 'none') {
      const sc = U.chart($('#cSub'), { timeScale: { visible: false } }); ctx.charts.push(sc);
      const sl = (arr, color) => { const s = sc.addLineSeries({ color, lineWidth: 1.3, priceLineVisible: false }); s.setData(lineData(arr)); return s; };
      if (st.sub === 'rsi') { const s = sl(I.rsi(c), '#E8BA54'); [70, 30].forEach(p => s.createPriceLine({ price: p, color: '#3E4D5E', lineStyle: 2, lineWidth: 1, axisLabelVisible: true })); }
      if (st.sub === 'mfi') { const s = sl(I.mfi(bars), '#36C5F0'); [80, 20].forEach(p => s.createPriceLine({ price: p, color: '#3E4D5E', lineStyle: 2, lineWidth: 1, axisLabelVisible: true })); }
      if (st.sub === 'obv') sl(I.obv(bars), '#4B9EFF');
      if (st.sub === 'ad') sl(I.ad(bars), '#20C997');
      if (st.sub === 'macd') {
        const m = I.macd(c);
        sc.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false }).setData(m.hist.map((v, i) => v == null ? null : { time: bars[i].time, value: v, color: v >= 0 ? 'rgba(32,201,151,.55)' : 'rgba(240,93,104,.55)' }).filter(Boolean));
        sl(m.macd, '#4B9EFF'); sl(m.signal, '#E8BA54');
      }
      let lock = false;
      const sync = (a, b) => a.timeScale().subscribeVisibleLogicalRangeChange(r => { if (!r || lock) return; lock = true; b.timeScale().setVisibleLogicalRange(r); lock = false; });
      sync(mc, sc); sync(sc, mc);
    }
    const showN = { D: 150, W: 110, M: 72 }[st.tf] || 220;
    mc.timeScale().setVisibleLogicalRange({ from: bars.length - showN, to: bars.length + 3 });
  }

  // ================= Phân tích chuyên sâu (BCTC, chỉ số, ngành, nhà đầu tư, sự kiện) =================
  const qLabel = fd => { const [y, m] = fd.split('-'); return `Q${Math.ceil(+m / 3)}/${y.slice(2)}`; };
  async function drawDeep(ctx) {
    const box = $('#deepBody'), act = $('#deepAct'); if (!box) return;
    const tab = st.deep; act.innerHTML = '';
    if (ctx.invChart) { U.disposeChart(ctx.invChart); ctx.invChart = null; }
    if (!FD().available()) { box.innerHTML = needDocker('Financial statements, ratios, foreign and proprietary trades, corporate actions and news'); return; }
    box.innerHTML = U.skel(2);
    try {
      if (tab === 'fs') await deepFs(ctx, box, act);
      else if (tab === 'ratio') await deepRatio(ctx, box);
      else if (tab === 'peer') await deepPeer(ctx, box);
      else if (tab === 'inv') await deepInv(ctx, box, act);
      else if (tab === 'evt') await deepEvt(ctx, box); else if (tab === 'news') await deepNews(ctx, box);
    } catch (e) { if (st.deep === tab && $('#deepBody')) box.innerHTML = U.empty('Could not load data. ' + esc(e.message)); }
  }

  // ---- BCTC ----
  async function deepFs(ctx, box, act) {
    act.innerHTML = U.seg('fsT', [['Q', 'Quarterly'], ['Y', 'Annual']], st.fsType);
    U.onSeg(act, 'fsT', v => { st.fsType = v; save(); drawDeep(ctx); });
    const data = await need(ctx, st.fsType === 'Y' ? 'y' : 'q'); if (st.deep !== 'fs' || !$('#deepBody')) return;
    if (!data || !data.periods.length) { box.innerHTML = U.empty('No financial statements available for this ticker.'); return; }
    const all = data.periods, bank = data.form === 'BANK', Q = st.fsType !== 'Y', K = Q ? 8 : 6, lag = Q ? 4 : 1;
    const start = Math.max(0, all.length - K), cols = all.slice(start);
    const val = (i, k) => all[i] && ok(all[i].v[k]) ? all[i].v[k] : null;
    const chg = (i, k) => { const a = val(i, k), b = val(i - lag, k); return ok(a) && ok(b) && b !== 0 ? (a - b) / Math.abs(b) * 100 : null; };
    const dbt = i => { const v = all[i].v; return ok(v.stDebt) || ok(v.ltDebt) ? (v.stDebt || 0) + (v.ltDebt || 0) : null; };
    const R = (label, fn, fmt, tip, o = {}) => ({ label, fn, fmt, tip, ...o });
    const money = x => ty(x), pc = x => ok(x) ? F.n(x, 1) + '%' : '—', pcs = x => `<span class="${cls(x)}">${F.pct(x, 1)}</span>`;
    const rows = [
      { h: 'Income statement (VND bn)' },
      R(bank ? 'Total operating income' : 'Net revenue', i => val(i, 'rev'), money, bank ? 'Net interest income + fees + foreign exchange + securities + other income' : 'Revenue net of deductions'),
      bank ? R('Net interest income', i => val(i, 'nii'), money) : R('Gross profit', i => val(i, 'gp'), money),
      bank ? R('Credit loss provisions', i => val(i, 'prov'), money) : R('Operating profit', i => val(i, 'op'), money),
      R('Profit before tax', i => val(i, 'pbt'), money),
      R('Net income attributable to parent shareholders', i => val(i, 'np'), money, '', { b: 1 }),
      R('EPS (VND)', i => val(i, 'eps'), x => F.v(x), 'Reported basic earnings per share'),
      { h: 'Growth & margins' },
      R(`${bank ? 'Operating income' : 'Doanh thu'} ${Q ? 'YoY' : 'YoY'}`, i => chg(i, 'rev'), pcs, Q ? 'Compared with the same quarter last year' : ''),
      R(`Net income attributable to parent shareholders ${Q ? 'YoY' : 'YoY'}`, i => chg(i, 'np'), pcs),
      ...(bank ? [] : [R('Gross margin', i => { const a = val(i, 'gp'), b = val(i, 'rev'); return ok(a) && b ? a / b * 100 : null; }, pc, 'Gross profit / net revenue')]),
      R('Net margin (ROS)', i => { const a = val(i, 'np'), b = val(i, 'rev'); return ok(a) && b ? a / b * 100 : null; }, pc, 'Net income attributable to parent shareholders / revenue (operating income)'),
      { h: 'Balance sheet (VND bn, period end)' },
      R('Total assets', i => val(i, 'assets'), money),
      R('Shareholders’ equity', i => val(i, 'equity'), money),
      ...(bank ? [R('Loans to customers', i => val(i, 'loans'), money), R('Customer deposits', i => val(i, 'deposits'), money),
        R('Loan-to-deposit ratio', i => { const a = val(i, 'loans'), b = val(i, 'deposits'); return ok(a) && b ? a / b * 100 : null; }, pc)]
        : [R('Cash and cash equivalents', i => val(i, 'cash'), money), R('Total borrowings', i => dbt(i), money),
          R('Debt-to-equity (D/E)', i => { const a = dbt(i), b = val(i, 'equity'); return ok(a) && b ? a / b : null; }, x => F.n(x, 2))]),
      R('Liabilities / equity', i => { const a = val(i, 'liab'), b = val(i, 'equity'); return ok(a) && b ? a / b : null; }, x => F.n(x, 2)),
      { h: 'Cash flow statement (VND bn)' },
      R('Operating cash flow (CFO)', i => val(i, 'cfo'), money),
      R('Investing cash flow (CFI)', i => val(i, 'cfi'), money),
      R('Financing cash flow (CFF)', i => val(i, 'cff'), money),
      ...(bank ? [] : [R('Free cash flow (FCF)', i => { const a = val(i, 'cfo'), b = val(i, 'capex'); return ok(a) && ok(b) ? a + b : null; }, money, 'FCF = operating cash flow − capital expenditures')])
    ];
    const idx = cols.map((_, j) => start + j);
    box.innerHTML = `<div class="tbl fs-tbl"><table><thead><tr><th>Metric</th>${cols.map(p => `<th class="num">${Q ? qLabel(p.fd) : p.fd.slice(0, 4)}</th>`).join('')}<th>Trend</th></tr></thead><tbody>
      ${rows.map(r => r.h ? `<tr class="sec-row"><td colspan="${cols.length + 2}">${r.h}</td></tr>` :
        `<tr><td class="${r.b ? 'b' : ''}">${r.tip ? T(r.label, r.tip) : r.label}</td>${idx.map(i => `<td class="num${r.b ? ' b' : ''}">${r.fmt(r.fn(i))}</td>`).join('')}<td>${U.spark(idx.map(i => r.fn(i)), { color: 'var(--accent)' })}</td></tr>`).join('')}
      <tr class="sec-row"><td colspan="${cols.length + 2}">Source</td></tr>
      <tr><td>${T('First reported', 'The date the statement first appeared in the source approximates its publication date. Use it to avoid "look-ahead bias" in backtests.')}</td>${cols.map(p => `<td class="num mute2">${F.day(p.pub)}</td>`).join('')}<td></td></tr>
      </tbody></table></div>
      <div class="small mute2 mt-s">Reporting format ${{ NON_FINANCE: 'corporate', BANK: 'banking', SECURITIES: 'securities', INSURANCE: 'insurance' }[data.form] || '—'} · consolidated figures from VNDirect finfo · quarterly figures cover individual quarters.</div>`;
  }

  // ---- Chỉ số & đối chiếu ----
  async function deepRatio(ctx, box) {
    const [r, q] = await Promise.all([need(ctx, 'r'), need(ctx, 'q')]); if (st.deep !== 'ratio' || !$('#deepBody')) return;
    const s = D.snapOf(ctx.sym, ctx.hist), m = FD().metrics(q, r, s.close) || {}, d = r.d || {}, bank = m.form === 'BANK';
    const rows = [
      ['Market cap (VND bn)', ty(r.mcap), ok(r.shares) ? ty(s.close * 1000 * r.shares) : '—', 'Price × shares outstanding', d.mcap],
      ['P/E', F.n(r.pe, 2), F.n(m.peCalc, 2), 'Current price / (trailing net income attributable to parent shareholders / shares outstanding)', d.pe],
      ['P/B', F.n(r.pb, 2), F.n(m.pbCalc, 2), 'Market cap / latest quarter-end equity, including non-controlling interests', d.pb],
      ['P/S', F.n(r.ps, 2), ok(r.mcap) && m.revT ? F.n(r.mcap / m.revT, 2) : '—', 'Market cap / trailing revenue', d.ps],
      ['EPS (TTM, VND)', F.v(r.eps), F.v(m.epsT), 'Trailing earnings attributable to parent shareholders / current shares outstanding', d.eps],
      ['ROE', fr(r.roe), fr(m.roe), 'Trailing earnings attributable to parent shareholders / five-quarter average equity', d.roe],
      ['ROA', fr(r.roa), fr(m.roa), 'Trailing earnings attributable to parent shareholders / five-quarter average assets', d.roa],
      ['ROIC', fr(r.roic), '—', 'Provider calculation (net operating profit after tax / five-quarter average invested capital)', d.roic],
      ...(bank ? [['Loan-to-deposit ratio (simple)', '—', fr(m.ldr), 'Customer loans / customer deposits', m.fd]] : [
        ['Gross margin (TTM)', fr(r.gm), fr(m.gm), 'Trailing gross profit / trailing net revenue', d.gm],
        ['Debt-to-equity (D/E)', '—', F.n(m.de, 2), '(Current + non-current borrowings) / quarter-end equity', m.fd],
        ['EV / EBITDA', '—', F.n(m.evEbitda, 1), 'EV = market cap + borrowings − cash. EBITDA ≈ pretax income + interest expense + depreciation and amortization (TTM)', m.fd],
        ['Free cash flow (TTM, VND bn)', '—', ty(m.fcfT), 'Operating cash flow − capital expenditures (TTM)', m.fd]]),
      ['Net margin (TTM)', '—', fr(m.nm), 'Net income attributable to parent shareholders / revenue (operating income), trailing four quarters', m.fd],
      ['Dividend yield', fr(r.dy), '—', 'Cash dividends over 12 months / market price', d.dy],
      ['Beta', F.n(r.beta, 2), '—', 'Sensitivity of stock returns to market returns (provider data)', d.beta],
      ['Foreign ownership · free float', `${fr(r.fown)} · ${fr(r.ff)}`, '—', 'Percentage held by foreign investors and percentage available for public trading', d.fown]
    ];
    box.innerHTML = `<div class="tbl"><table><thead><tr><th>Metrics</th><th class="num">VNDirect</th><th class="num">Calculated from statements</th><th>Calculation</th><th class="num">Provider data as of</th></tr></thead><tbody>
      ${rows.map(x => `<tr><td class="b">${x[0]}</td><td class="num">${x[1]}</td><td class="num">${x[2]}</td><td class="small muted">${x[3]}</td><td class="num mute2">${F.day(x[4])}</td></tr>`).join('')}</tbody></table></div>
      <div class="mt">${U.note(`Figures may differ. The provider uses prices as of ${F.day(d.pe)} and may exclude exceptional items. Local calculations use the price of ${F.p(s.close)} on ${F.day(s.day)} and statements for ${m.fd ? qLabel(m.fd) : '—'}. Check the original statements for large discrepancies.`)}</div>`;
  }

  // ---- So sánh ngành ----
  async function deepPeer(ctx, box) {
    const meta = D.metaOf(ctx.sym), peers = M.UNIVERSE.filter(m => m.sector === meta.sector).map(m => m.sym);
    if (!peers.includes(ctx.sym)) peers.unshift(ctx.sym);
    const [rs, core] = await Promise.all([FD().ratios(peers), FD().coreAll(peers)]); if (st.deep !== 'peer' || !$('#deepBody')) return;
    const rows = peers.map(sym => {
      const r = rs[sym] || {}, s = D.snapOf(sym), m = FD().metrics(core[sym], r, s && s.close) || {}, b = D.bars(sym);
      const c = b ? b.map(x => x.close) : [], n = c.length - 1;
      return { sym, name: (D.metaOf(sym) || {}).name, close: s && s.close, pct: s && s.pct, noTrade: s && s.noTrade, ref: s && s.ref, ceil: s && s.ceil, floor: s && s.floor,
        p60: n >= 60 ? (c[n] / c[n - 60] - 1) * 100 : null, mcap: r.mcap, pe: r.pe, pb: r.pb, roe: ok(r.roe) ? r.roe * 100 : null, roa: ok(r.roa) ? r.roa * 100 : null,
        gm: ok(r.gm) ? r.gm * 100 : null, npY: m.npY, dy: ok(r.dy) ? r.dy * 100 : null, fown: ok(r.fown) ? r.fown * 100 : null, me: sym === ctx.sym };
    });
    const med = k => LP.median(rows.map(r => r[k]).filter(x => ok(x) && (k !== 'pe' || x > 0)));
    const C = LP.cols, n1 = (k, t, d = 1, tip) => ({ k, t, n: 1, f: r => F.n(r[k], d), tip });
    const me = rows.find(r => r.me) || {}, vs = (k, l, d = 1, suf = '') => { const m = med(k); return `<span>${l} <b>${F.n(me[k], d)}${suf}</b> <span class="mute2">/ ${F.n(m, d)}${suf}</span></span>`; };
    box.innerHTML = `<div class="peer-sum small">${esc(ctx.sym)} vs sector median ${vs('pe', 'P/E')}${vs('pb', 'P/B', 2)}${vs('roe', 'ROE', 1, '%')}${vs('roa', 'ROA', 1, '%')}${vs('npY', 'Net income (TTM YoY)', 1, '%')}${vs('dy', 'Dividend', 1, '%')}${vs('p60', '60D %', 1, '%')}</div>` + U.table([
      { k: 'sym', t: 'Ticker', cls: r => r.me ? 'sym me' : 'sym', sv: r => r.sym, f: r => `${r.sym}<span class="nm">${esc(r.name || '')}</span>` },
      C.price(), C.pct(),
      { k: 'p60', t: '60D %', n: 1, cls: r => cls(r.p60), f: r => F.pct(r.p60, 1) },
      { k: 'mcap', t: 'Market cap (bn)', n: 1, f: r => ty(r.mcap) },
      n1('pe', 'P/E', 1), n1('pb', 'P/B', 2), n1('roe', 'ROE %', 1), n1('roa', 'ROA %', 1), n1('gm', 'Gross margin %', 1, 'Trailing gross margin, excludes banks'),
      { k: 'npY', t: 'Net income (TTM YoY)', n: 1, cls: r => cls(r.npY), f: r => F.pct(r.npY, 1), tip: 'Trailing profit attributable to parent shareholders vs the preceding four quarters' },
      n1('dy', 'Div. yield %', 1), n1('fown', 'Foreign ownership %', 1)
    ], rows, { id: 'peer_' + ctx.sym, sort: 'mcap', href: r => r.me ? null : '#/stock/' + r.sym, maxH: '460px' }) +
      `<div class="small mute2 mt-s">Sector "${esc(M.sectorLabel(meta.sector))}" as classified in this app (${peers.length} stocks). Medians after the slash use available values and exclude negative P/E ratios. Select a ticker for analysis.</div>`;
  }

  // ---- Khối ngoại & tự doanh ----
  async function deepInv(ctx, box, act) {
    act.innerHTML = U.seg('invG', [['f', 'Foreign investors'], ['p', 'Proprietary trading']], st.invG) + U.seg('invN', [[60, '60D'], [120, '120D'], [250, '1 year']], st.invN);
    U.onSeg(act, 'invG', v => { st.invG = v; save(); drawDeep(ctx); }); U.onSeg(act, 'invN', v => { st.invN = +v; save(); drawDeep(ctx); });
    const rows = await need(ctx, 'inv'); if (st.deep !== 'inv' || !$('#deepBody')) return;
    if (!rows.length) { box.innerHTML = U.empty('Foreign and proprietary trading data unavailable for this ticker.'); return; }
    const g = st.invG, k = g === 'f' ? 'fn' : 'pn', shown = rows.slice(-st.invN), S = n => FD().flowSum(rows, { n }), last = rows[rows.length - 1];
    const per = [1, 5, 20, 60, 250];
    box.innerHTML = `<div class="grid g31">
      <div><div class="chart" id="invChart" style="height:280px"></div><div class="small mute2" style="padding:4px 6px">Bars show ${g === 'f' ? 'foreign' : 'proprietary'} net buying per session (VND bn). Lines show cumulative net buying over the displayed period.</div></div>
      <div><div class="tbl"><table><thead><tr><th>Period</th><th class="num">Buy</th><th class="num">Sell</th><th class="num">Net</th></tr></thead><tbody>
        ${per.map(n => { const s = S(n); const b = g === 'f' ? s.fb : s.pb, sl = g === 'f' ? s.fs : s.ps, nn = g === 'f' ? s.fn : s.pn; return `<tr><td>${n === 1 ? 'Session ' + F.day(last.d) : n + ' sessions'}</td><td class="num">${F.ty(b)}</td><td class="num">${F.ty(sl)}</td><td class="num b ${cls(nn)}">${F.sgn(nn / 1e9, 1)}</td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="kv mt">${g === 'f' ? `<span>Streak</span><span class="${cls(FD().streak(rows))}">${FD().streak(rows) ? Math.abs(FD().streak(rows)) + ' sessions ' + (FD().streak(rows) > 0 ? 'net buying' : 'net selling') : '—'}</span>
        <span>Available room</span><span>${ok(last.room) && last.troom ? `${F.vk(last.room)} cp (${F.n(last.room / last.troom * 100, 1)}%)` : '—'}</span>` :
        `<span>Streak</span><span class="${cls(FD().streak(rows, 'pn'))}">${FD().streak(rows, 'pn') ? Math.abs(FD().streak(rows, 'pn')) + ' sessions ' + (FD().streak(rows, 'pn') > 0 ? 'net buying' : 'net selling') : '—'}</span>`}
        <span>Data through</span><span>${F.day(last.d)}</span></div></div></div>
      <div class="mt">${U.note('Net buying equals purchases minus sales, including matched and negotiated trades. Group flows alone cannot establish investor intent or predict future prices.')}</div>`;
    const el = $('#invChart'), c = U.chart(el, { rightPriceScale: { visible: true }, leftPriceScale: { visible: true, borderColor: '#293646' } }); if (!c) return;
    ctx.invChart = c;
    const tm = d => Date.parse(d + 'T00:00:00Z') / 1000;
    const hs = c.addHistogramSeries({ priceScaleId: 'left', priceLineVisible: false, lastValueVisible: false, priceFormat: { type: 'price', precision: 1, minMove: 0.1 } });
    hs.setData(shown.filter(x => ok(x[k])).map(x => ({ time: tm(x.d), value: x[k] / 1e9, color: x[k] >= 0 ? 'rgba(32,201,151,.7)' : 'rgba(240,93,104,.7)' })));
    let cum = 0; const cl = c.addLineSeries({ color: '#E8BA54', lineWidth: 1.6, priceLineVisible: false, priceFormat: { type: 'price', precision: 0, minMove: 1 } });
    cl.setData(shown.filter(x => ok(x[k])).map(x => ({ time: tm(x.d), value: (cum += x[k] / 1e9) })));
    c.timeScale().fitContent();
  }

  // ---- Sự kiện quyền ----
  async function deepEvt(ctx, box) {
    const items = await need(ctx, 'evt'); if (st.deep !== 'evt' || !$('#deepBody')) return;
    const t = M.dayKey(M.now()), list = items.filter(e => e.code === ctx.sym).sort((a, b) => (b.ex || '') < (a.ex || '') ? -1 : 1);
    if (!list.length) { box.innerHTML = U.empty('No corporate actions reported from two years ago through the next six months.'); return; }
    box.innerHTML = `<div class="tbl" style="max-height:420px"><table><thead><tr><th>Ex-date / event date</th><th>Type</th><th>Description</th><th class="num">Announcement date</th><th class="num">Execution date</th></tr></thead><tbody>
      ${list.map(e => `<tr class="${e.ex >= t ? 'upcoming' : ''}"><td class="num b">${F.day(e.ex)}${e.ex >= t ? ' <span class="badge info">upcoming</span>' : ''}</td><td>${esc(FD().EVT_LABEL[e.type] || e.desc)}</td><td class="small">${esc(e.note)}</td><td class="num mute2">${F.day(e.disc)}</td><td class="num mute2">${F.day(e.pay)}</td></tr>`).join('')}
      </tbody></table></div><div class="small mute2 mt-s">Source: VNDirect finfo · corporate actions. Chart prices reflect adjustments for dividends and share issues after the ex-date.</div>`;
  }

  // ---- News ----
  async function deepNews(ctx, box) {
    const items = await FD().news([ctx.sym], 40); if (st.deep !== 'news' || !$('#deepBody')) return;
    box.innerHTML = LP.newsList(items, `No news tagged ${esc(ctx.sym)} in the source feed.`) +
      `<div class="small mute2 mt-s">Headlines tagged ${esc(ctx.sym)} by the VNDirect finfo news feed, in their original language. The feed may miss or mis-tag articles; nothing here is verified or a recommendation. <a href="#/news/${ctx.sym}">More news →</a></div>`;
  }

  // ---------- cập nhật trong phiên ----------
  async function live(ctx) {
    try {
      let fresh = D.bars(ctx.sym);
      if (!fresh) fresh = M.sessionStatus().live ? await D.recent(ctx.sym) : null;
      if (!fresh || !fresh.length || !ctx.alive) return;
      ctx.hist = D.merge(ctx.hist, fresh.slice(-3));
      const s = D.snapOf(ctx.sym, ctx.hist); ctx.A = analyze(ctx.hist);
      const h = $('#stHead'); if (h) { h.innerHTML = headHtml(ctx, s); bindHead(ctx); }
      if (st.tf === 'D' && ctx.series) { const b = ctx.hist[ctx.hist.length - 1]; ctx.series.cs.update(b); ctx.series.vs.update({ time: b.time, value: b.volume, color: b.close >= b.open ? 'rgba(32,201,151,.35)' : 'rgba(240,93,104,.35)' }); }
    } catch (e) { console.warn(e); }
  }
})();
