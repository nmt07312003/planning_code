/* Trang thị trường: Tổng quan, Bảng giá, Dòng tiền & Heatmap + các phép tính tổng hợp dùng chung. */
(function () {
  const LP = window.LP, D = LP.data, M = LP.mkt, F = LP.F, U = LP.ui, esc = LP.esc, cls = LP.cls, LS = LP.LS;
  const $ = U.$;

  // ================= Tính toán tổng hợp =================
  const calc = (LP.calc = {});
  const val = b => M.typical(b) * b.volume * 1000;
  calc.breadth = snaps => {
    const r = { up: 0, down: 0, eq: 0, ceil: 0, floor: 0, none: 0, total: snaps.length, value: 0, spikes: 0 };
    for (const s of snaps) {
      if (s.noTrade) { r.none++; continue; }
      const pc = M.priceClass(s.close, s);
      if (pc === 'ceil') r.ceil++; if (pc === 'floor') r.floor++;
      if (s.chg > 1e-9) r.up++; else if (s.chg < -1e-9) r.down++; else r.eq++;
      r.value += s.value || 0; if (s.rvol >= 2) r.spikes++;
    }
    return r;
  };
  // Kỳ phân tích theo lịch giao dịch (ngày có nến VN-Index): N phiên, tuần/tháng/quý/năm đến nay, hoặc từ–đến
  calc.range = (per, from, to) => {
    const ds = (D.bars('VNINDEX') || []).map(b => M.dayKey(b.time)), last = ds[ds.length - 1];
    if (!last) return null;
    let f, t = last, label;
    if (/^\d+$/.test(per)) { const n = +per; f = ds[Math.max(0, ds.length - n)]; label = n === 1 ? 'Latest session' : n + ' sessions'; }
    else if (per === 'W') { f = M.addDays(last, -((new Date(last + 'T00:00:00Z').getUTCDay() + 6) % 7)); label = 'This week'; }
    else if (per === 'M') { f = last.slice(0, 8) + '01'; label = 'This month'; }
    else if (per === 'Q') { const m = +last.slice(5, 7); f = `${last.slice(0, 4)}-${String((Math.ceil(m / 3) - 1) * 3 + 1).padStart(2, '0')}-01`; label = 'This quarter'; }
    else if (per === 'Y') { f = last.slice(0, 4) + '-01-01'; label = 'Year to date'; }
    else { f = from || M.addDays(last, -30); t = to && to < last ? to : last; if (f > t) [f, t] = [t, f]; label = 'Custom'; }
    const days = ds.filter(d => d >= f && d <= t);
    return days.length ? { from: days[0], to: days[days.length - 1], days, n: days.length, label, last } : null;
  };
  const tSec = k => Date.parse(k + 'T00:00:00Z') / 1000;
  const lb = (b, t) => { let lo = 0, hi = b.length; while (lo < hi) { const m = (lo + hi) >> 1; if (b[m].time < t) lo = m + 1; else hi = m; } return lo; };
  calc.span = (b, rg) => { const i0 = lb(b, tSec(rg.from)), i1 = lb(b, tSec(rg.to) + 86400) - 1; return i1 >= i0 ? [i0, i1] : null; };
  // Theo ngành trong kỳ (số phiên N hoặc khoảng ngày rg): % trung bình cộng, % theo vốn hóa, trung vị, giá trị GD, tỷ trọng so kỳ trước cùng độ dài
  calc.sectorStats = (snaps, r = 1) => {
    const rg = r && typeof r === 'object' ? r : null, N = rg ? rg.n : r, rat = LP.fund ? LP.fund.state.ratios : {};
    const g = new Map(); let tot = 0, totPrev = 0;
    for (const s of snaps) {
      const b = D.bars(s.sym); if (!b) continue;
      const n = b.length; let ret = null, v = 0, pv = 0;
      if (N === 1 && (!rg || rg.to === rg.last)) { if (!s.noTrade) { ret = s.pct; v = s.value || 0; if (n > 1) pv = val(b[n - 2]); } }
      else if (rg) {
        const sp = calc.span(b, rg);
        if (sp) {
          const [i0, i1] = sp, k = i1 - i0 + 1;
          if (i0 > 0) ret = (b[i1].close / b[i0 - 1].close - 1) * 100;
          for (let i = i0; i <= i1; i++) v += val(b[i]);
          for (let i = Math.max(0, i0 - k); i < i0; i++) pv += val(b[i]);
        }
      } else {
        if (n > N) ret = (b[n - 1].close / b[n - 1 - N].close - 1) * 100;
        for (let i = Math.max(0, n - N); i < n; i++) v += val(b[i]);
        for (let i = Math.max(0, n - 2 * N); i < n - N; i++) pv += val(b[i]);
      }
      const mcap = rat[s.sym] && rat[s.sym].mcap > 0 ? rat[s.sym].mcap : null;
      if (!g.has(s.sector)) g.set(s.sector, { name: s.sector, items: [], rets: [], val: 0, pv: 0, up: 0, down: 0, wr: 0, wc: 0 });
      const x = g.get(s.sector); x.items.push({ ...s, pr: ret, pval: v, mcap });
      if (ret != null) { x.rets.push(ret); if (ret > 0) x.up++; else if (ret < 0) x.down++; if (mcap) { x.wr += mcap * ret; x.wc += mcap; } }
      x.val += v; x.pv += pv; tot += v; totPrev += pv;
    }
    return [...g.values()].map(x => {
      const share = tot ? x.val / tot * 100 : 0, prevShare = totPrev ? x.pv / totPrev * 100 : 0;
      return { ...x, n: x.items.length, ret: LP.mean(x.rets), wret: x.wc ? x.wr / x.wc : null, mcap: x.wc || null, med: LP.median(x.rets), share, prevShare, dShare: share - prevShare };
    });
  };
  // Tỷ trọng giá trị giao dịch của từng ngành qua các phiên (để thấy luân chuyển dòng tiền)
  calc.shareSeries = (days = 20) => {
    const vni = D.bars('VNINDEX'); if (!vni) return {};
    const ds = vni.slice(-days).map(b => M.dayKey(b.time)), idx = new Map(ds.map((d, i) => [d, i]));
    const per = {}, tot = new Array(ds.length).fill(0);
    for (const m of M.UNIVERSE) {
      const b = D.bars(m.sym); if (!b) continue;
      const arr = per[m.sector] || (per[m.sector] = new Array(ds.length).fill(0));
      for (let i = Math.max(0, b.length - days - 5); i < b.length; i++) { const j = idx.get(M.dayKey(b[i].time)); if (j == null) continue; const v = val(b[i]); arr[j] += v; tot[j] += v; }
    }
    for (const k in per) per[k] = per[k].map((v, j) => tot[j] ? v / tot[j] * 100 : null);
    return per;
  };

  // ================= Cột bảng dùng chung =================
  const pcls = (r, k) => r.noTrade ? 'mute2' : M.priceClass(r[k], r);
  LP.cols = {
    sym: (o = {}) => ({ k: 'sym', t: 'Ticker', cls: () => 'sym', sv: r => r.sym, f: r => `${r.sym}${o.ex && r.ex ? `<span class="ex">${r.ex === 'UPCOM' ? 'UPC' : r.ex}</span>` : ''}${o.name && r.name ? `<span class="nm">${esc(r.name)}</span>` : ''}` }),
    price: (k = 'close', t = 'Price') => ({ k, t, n: 1, flash: true, cls: r => pcls(r, k) + (k === 'close' ? ' b' : ''), f: r => r.noTrade || r[k] == null ? '—' : F.p(r[k]) }),
    chg: () => ({ k: 'chg', t: '+/-', n: 1, flash: true, cls: r => pcls(r, 'close'), f: r => r.noTrade ? '—' : F.sgn(r.chg) }),
    pct: () => ({ k: 'pct', t: '%', n: 1, flash: true, cls: r => pcls(r, 'close'), f: r => r.noTrade ? '<span class="mute2" title="No trades this session">No trades</span>' : F.pct(r.pct) }),
    vol: (t = 'Vol.') => ({ k: 'volume', t, n: 1, flash: true, f: r => F.v(r.volume) }),
    val: () => ({ k: 'value', t: 'Value (bn)', n: 1, f: r => F.ty(r.value), tip: 'Estimated trading value = typical price (high + low + close) / 3 × volume' }),
    rvol: () => ({ k: 'rvol', t: 'Rel. vol.', n: 1, cls: r => r.rvol >= 2 ? 'ref b' : '', f: r => r.noTrade ? '—' : F.n(r.rvol) + '×', tip: 'Session volume divided by average volume over the previous 20 sessions' })
  };
  const C = LP.cols;

  // ================= TỔNG QUAN =================
  const ov = { rank: 'gain', ex: '' };
  function indexCard(ix) {
    const s = D.indexSnap(ix.sym);
    if (!s) return U.card(null, `<div class="muted">${ix.name}</div>${U.empty('Insufficient data')}`, { cls: 'idx' });
    return `<section class="card idx"><div class="card-b">
      <div class="row"><span class="muted b">${ix.name}</span><span class="spacer"></span><span class="small mute2">${F.day(s.day)}</span></div>
      <div class="row" style="align-items:baseline;margin-top:6px;gap:10px"><span class="v ${cls(s.chg)}">${F.n(s.close)}</span><span class="chg-pill ${cls(s.chg)}">${F.sgn(s.chg)} · ${F.pct(s.pct)}</span></div>
      <div class="chart xs" id="ix_${ix.sym}"></div>
      <div class="row small" style="justify-content:space-between;margin-top:4px"><span class="mute2">Vol. <span class="muted">${F.vk(s.volume)}</span></span>
        <span class="mute2">vs 20D avg <b class="${s.rvol >= 1 ? 'up' : 'down'}">${F.n((s.rvol || 0) * 100, 0)}%</b></span>
        <span class="mute2">H/L <span class="muted">${F.n(s.high)} / ${F.n(s.low)}</span></span></div>
    </div></section>`;
  }
  async function indexChart(ix) {
    const el = document.getElementById('ix_' + ix.sym), s = D.indexSnap(ix.sym); if (!el || !s) return;
    let pts = [];
    try { pts = (await D.intradayDay(ix.sym, '1', s.day)).map(b => ({ time: b.time + M.VN, value: b.close })); } catch { }
    if (!document.body.contains(el)) return;
    const intra = pts.length > 10;
    if (!intra) pts = (D.bars(ix.sym) || []).slice(-60).map(b => ({ time: b.time, value: b.close }));
    const c = U.chart(el, { rightPriceScale: { visible: false }, timeScale: { visible: false }, grid: { vertLines: { visible: false }, horzLines: { visible: false } }, handleScroll: false, handleScale: false, crosshair: { vertLine: { visible: false }, horzLine: { visible: false } } });
    if (!c || !pts.length) return;
    const base = intra ? s.ref : pts[0].value;
    const sr = c.addBaselineSeries({ baseValue: { type: 'price', price: base }, topLineColor: '#20C997', topFillColor1: 'rgba(32,201,151,.25)', topFillColor2: 'rgba(32,201,151,0)', bottomLineColor: '#F05D68', bottomFillColor1: 'rgba(240,93,104,0)', bottomFillColor2: 'rgba(240,93,104,.25)', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
    sr.setData(pts); sr.createPriceLine({ price: base, color: 'rgba(232,186,84,.6)', lineStyle: 2, lineWidth: 1, axisLabelVisible: false });
    c.timeScale().fitContent();
  }
  function breadthHtml(br) {
    const t = br.total || 1, p = x => (x / t * 100).toFixed(1) + '%';
    return `<div class="breadth"><i style="width:${p(br.up)};background:var(--up)"></i><i style="width:${p(br.eq)};background:var(--ref)"></i><i style="width:${p(br.down)};background:var(--down)"></i><i style="width:${p(br.none)};background:var(--line)"></i></div>
      <div class="legend3"><span class="up">▲ ${br.up} up${br.ceil ? ` <span class="ceil">(${br.ceil} at ceiling)</span>` : ''}</span><span class="ref">■ ${br.eq}</span><span class="down">▼ ${br.down} down${br.floor ? ` <span class="floor">(${br.floor} at floor)</span>` : ''}</span></div>
      <div class="kv mt-s"><span>Tracked / no trades</span><span>${br.total} / ${br.none}</span><span>Est. trading value</span><span>${F.ty(br.value)} B</span><span>Volume ≥ 2× 20D average</span><span>${br.spikes}</span></div>`;
  }
  function sbar(g, maxAbs) {
    const w = Math.min(50, Math.abs(g.ret || 0) / (maxAbs || 1) * 50), up = (g.ret || 0) >= 0;
    return `<div class="sbar" title="${esc(M.sectorLabel(g.name))}: ${g.up} up / ${g.down} down, ${g.n} tickers"><span class="nm">${esc(M.sectorLabel(g.name))}</span><div class="trk"><i class="fill" style="${up ? 'left' : 'right'}:50%;width:${w}%;background:var(--${up ? 'up' : 'down'})"></i></div><span class="val ${cls(g.ret)}">${F.pct(g.ret)}</span></div>`;
  }
  function briefHtml(snaps, sec, br) {
    const v = D.indexSnap('VNINDEX'); if (!v) return U.empty('VN-Index data unavailable');
    const live = M.sessionStatus().live && v.day === M.dayKey(M.now());
    const s3 = sec.filter(g => g.n >= 3 && g.ret != null).sort((a, b) => b.ret - a.ret);
    const traded = snaps.filter(s => !s.noTrade);
    const topV = traded.slice().sort((a, b) => b.value - a.value).slice(0, 3);
    const spikes = traded.filter(s => s.rvol >= 2).sort((a, b) => b.rvol - a.rvol).slice(0, 5);
    const ceil = traded.filter(s => M.priceClass(s.close, s) === 'ceil').map(s => s.sym);
    const floor = traded.filter(s => M.priceClass(s.close, s) === 'floor').map(s => s.sym);
    const sym = s => `<a href="#/stock/${s.sym}"><b>${s.sym}</b></a>`;
    const facts = [
      `The VN-Index ${live ? 'is' : 'closed'} at ${F.n(v.close)}, <b class="${cls(v.chg)}">${F.sgn(v.chg)} points (${F.pct(v.pct)})</b> from the previous close.`,
      `VN-Index trading volume was <b>${F.n((v.rvol || 0) * 100, 0)}%</b> of the 20-day average${live ? ' (session in progress)' : ''}.`,
      `Of ${br.total} tracked stocks, <span class="up">${br.up} rose</span>, <span class="ref">${br.eq} were flat</span> and <span class="down">${br.down} fell</span>.`,
      s3.length ? `Leading sectors · <b>${esc(M.sectorLabel(s3[0].name))}</b> <span class="${cls(s3[0].ret)}">${F.pct(s3[0].ret)}</span>${s3[1] ? `, ${esc(M.sectorLabel(s3[1].name))} <span class="${cls(s3[1].ret)}">${F.pct(s3[1].ret)}</span>` : ''}. Weakest sector · <b>${esc(M.sectorLabel(s3[s3.length - 1].name))}</b> <span class="${cls(s3[s3.length - 1].ret)}">${F.pct(s3[s3.length - 1].ret)}</span>.` : '',
      topV.length ? `Highest turnover · ${topV.map(s => `${sym(s)} ${F.ty(s.value)} B`).join(', ')}.` : '',
      spikes.length ? `Volume ≥ 2× 20D average · ${spikes.map(s => `${sym(s)} ${F.n(s.rvol, 1)}×`).join(', ')}.` : 'No stocks traded at twice their 20-day average volume.',
      ceil.length || floor.length ? `${ceil.length ? `At ceiling · <span class="ceil">${ceil.join(', ')}</span>. ` : ''}${floor.length ? `At floor · <span class="floor">${floor.join(', ')}</span>.` : ''}` : ''
    ].filter(Boolean);
    const noteKey = 'brief_' + v.day;
    return `<div class="small mute2" style="margin-bottom:8px">SESSION SUMMARY · market data for ${F.day(v.day)}</div>
      <ul class="facts">${facts.map(f => `<li><span>${f}</span></li>`).join('')}</ul>
      <div class="small mute2" style="margin:14px 0 6px">YOUR NOTES · saved by date</div>
      <textarea id="briefNote" rows="3" style="width:100%" placeholder="What to watch next session, possible scenarios and your plan…">${esc(LS.get(noteKey, ''))}</textarea>`;
  }
  const NEED_DOCKER = 'VNDirect financial data requires the server. Start Life Planner with <b>BAT_DAU.cmd</b> (Docker).';
  const tyS = x => F.ok(x) ? F.sgn(x / 1e9, 1) : '—';
  const symA = s => `<a href="#/stock/${s}"><b>${s}</b></a>`;
  // Khối ngoại & tự doanh toàn thị trường (cổ phiếu, mọi sàn) – phiên gần nhất và 5 phiên
  async function fillOvInv() {
    const box = $('#ovInv'), Fd = LP.fund; if (!box) return;
    if (!Fd.available()) { box.innerHTML = U.note(NEED_DOCKER); return; }
    try {
      const days = (await Fd.market(Fd.tradingDays(5))).filter(d => !d.error && d.f && d.f.n > 0);
      if (!document.body.contains(box)) return;
      if (!days.length) { box.innerHTML = U.empty('Recent foreign and proprietary trading data is unavailable.'); return; }
      const L = days[days.length - 1], sum = (g, ex) => days.reduce((a, d) => a + (d[g] && d[g][ex] ? d[g][ex].n : 0), 0);
      const exs = g => ['HOSE', 'HNX', 'UPCOM'].map(ex => `${ex === 'UPCOM' ? 'UPCoM' : ex} <span class="${cls(L[g][ex].n)}">${tyS(L[g][ex].n)}</span>`).join(' · ');
      const top = (arr, k) => arr.slice(0, k).map(([c, v]) => `${symA(c)} <span class="${cls(v)}">${tyS(v)}</span>`).join(', ') || '—';
      box.innerHTML = `<div class="kv">
        <span>Net foreign buying on ${F.day(L.d)}</span><span class="b ${cls(L.f.ALL.n)}">${tyS(L.f.ALL.n)} B</span>
        <span class="small">by exchange</span><span class="small">${exs('f')}</span>
        <span>Net foreign buying ${days.length} sessions</span><span class="${cls(sum('f', 'ALL'))}">${tyS(sum('f', 'ALL'))} B</span>
        <span>Net proprietary buying on ${F.day(L.d)}</span><span class="b ${cls(L.p.ALL.n)}">${tyS(L.p.ALL.n)} B</span>
        <span>Net proprietary buying ${days.length} sessions</span><span class="${cls(sum('p', 'ALL'))}">${tyS(sum('p', 'ALL'))} B</span></div>
        <div class="small mt-s"><span class="mute2">Top foreign net buys</span> ${top(L.f.buy, 4)}</div>
        <div class="small mt-s"><span class="mute2">Top foreign net sells</span> ${top(L.f.sell, 4)}</div>
        <div class="small mute2 mt-s">VND billions · matched and negotiated trades · VNDirect finfo${L.p.n ? '' : ' · proprietary trading data pending for this session'}</div>`;
    } catch (e) { if (document.body.contains(box)) box.innerHTML = U.empty('Failed to load foreign and proprietary trades. ' + esc(e.message)); }
  }
  function fillOvEvt() {
    const box = $('#ovEvt'), Fd = LP.fund; if (!box) return;
    if (!Fd.available()) { box.innerHTML = U.note(NEED_DOCKER); return; }
    const S = Fd.state; if (!S.at.evts) { box.innerHTML = S.err.evts ? U.empty('Failed to load corporate actions. ' + esc(S.err.evts)) : U.skel(1); return; }
    const t = M.dayKey(M.now()), lim = M.addDays(t, 21);
    const list = S.evts.filter(e => e.ex && e.ex >= t && e.ex <= lim).sort((a, b) => a.ex < b.ex ? -1 : a.ex > b.ex ? 1 : a.code < b.code ? -1 : 1);
    box.innerHTML = list.length ? `<div class="evlist">${list.slice(0, 10).map(e => `<div><span class="d">${F.day(e.ex).slice(0, 5)}</span>${symA(e.code)}<span class="badge">${esc(Fd.EVT_LABEL[e.type] || e.desc)}</span><span class="small muted ell" title="${esc(e.note)}">${esc(e.note)}</span></div>`).join('')}</div>
      ${list.length > 10 ? `<div class="small mute2 mt-s">+${list.length - 10} more events</div>` : ''}<div class="small mute2 mt-s">Ex-dates and events over the next three weeks · tracked stocks · VNDirect finfo</div>`
      : U.empty('No corporate actions for tracked stocks in the next three weeks.');
  }
  function drawRank() {
    const box = $('#rankBox'); if (!box) return;
    const all = D.snaps().filter(s => !ov.ex || s.ex === ov.ex), tr = all.filter(s => !s.noTrade);
    const pick = { gain: () => tr.slice().sort((a, b) => b.pct - a.pct), lose: () => tr.slice().sort((a, b) => a.pct - b.pct), val: () => tr.slice().sort((a, b) => b.value - a.value), vol: () => tr.slice().sort((a, b) => b.volume - a.volume), rvol: () => tr.slice().sort((a, b) => (b.rvol || 0) - (a.rvol || 0)) }[ov.rank];
    box.innerHTML = U.table([C.sym({ name: true }), { k: 'sector', t: 'Sector', f: r => esc(M.sectorLabel(r.sector)), cls: () => 'muted' }, C.price(), C.pct(), C.vol(), C.val(), C.rvol()], pick().slice(0, 12), { id: 'rank_' + ov.rank });
  }
  LP.pages.overview = {
    title: 'Overview',
    render(main) {
      const draw = () => {
        const snaps = D.snaps(); if (!snaps.length) { main.innerHTML = U.empty('No market data available.'); return; }
        const br = calc.breadth(snaps), sec = calc.sectorStats(snaps, 1).filter(g => g.n >= 2 && g.ret != null).sort((a, b) => b.ret - a.ret);
        const maxAbs = Math.max(0.5, ...sec.map(g => Math.abs(g.ret)));
        const st = M.sessionStatus();
        main.innerHTML = `
          ${U.pageHead('Market overview', `Session ${F.day(D.marketDay())} · ${st.label} · prices in thousands of VND · liquidity across ${snaps.length} tracked stocks`)}
          <div class="grid g4">${M.INDICES.map(indexCard).join('')}</div>
          <div class="grid g31 mt">
            ${U.card('Stock rankings', '<div id="rankBox"></div>', { flush: true, actions: U.seg('rank', [['gain', 'Top gainers'], ['lose', 'Top losers'], ['val', 'Value'], ['vol', 'Volume'], ['rvol', 'Volume spikes']], ov.rank) + U.seg('rex', [['', 'All'], ['HOSE', 'HOSE'], ['HNX', 'HNX'], ['UPCOM', 'UPCoM']], ov.ex) })}
            <div class="stack">
              ${U.card('Market breadth', breadthHtml(br))}
              ${U.card('Sector performance · session', sec.map(g => sbar(g, maxAbs)).join('') || U.empty('Insufficient data'), { actions: '<a class="small" href="#/flow">Details →</a>' })}
            </div>
          </div>
          <div class="grid g21 mt">
            ${U.card('Session recap', briefHtml(snaps, sec, br))}
            <div class="stack">
              ${U.card('Foreign & proprietary trading', '<div id="ovInv">' + U.skel(1) + '</div>', { actions: '<a class="small" href="#/flow">Details →</a>' })}
              ${U.card('Upcoming corporate actions', '<div id="ovEvt"></div>')}
            </div>
          </div>`;
        M.INDICES.forEach(indexChart);
        drawRank(); fillOvInv(); fillOvEvt();
        U.onSeg(main, 'rank', v => { ov.rank = v; drawRank(); });
        U.onSeg(main, 'rex', v => { ov.ex = v; drawRank(); });
        const ta = $('#briefNote'); if (ta) ta.oninput = () => LS.set('brief_' + D.indexSnap('VNINDEX').day, ta.value);
      };
      draw();
      const off = LP.bus.on('fund', fillOvEvt);
      return { update() { if (document.activeElement && document.activeElement.id === 'briefNote') return; const y = main.scrollTop; U.disposeCharts(); draw(); main.scrollTop = y; }, destroy: off };
    }
  };

  // ================= BẢNG GIÁ =================
  const bs = { ex: '', sec: '', q: '' };
  LP.pages.board = {
    title: 'Price board',
    render(main) {
      const sectors = [...new Set(M.UNIVERSE.map(m => m.sector))];
      main.innerHTML = `${U.pageHead('Price board', `Prices in thousands of VND · colors <span class="ceil">ceiling</span> · <span class="up">up</span> · <span class="ref">reference</span> · <span class="down">down</span> · <span class="floor">floor</span> · refreshes during market hours`,
        U.seg('bex', [['', 'All'], ['HOSE', 'HOSE'], ['HNX', 'HNX'], ['UPCOM', 'UPCoM']], bs.ex) +
        `<select id="bSec"><option value="">All sectors</option>${sectors.map(s => `<option value="${esc(s)}" ${s === bs.sec ? 'selected' : ''}>${esc(M.sectorLabel(s))}</option>`).join('')}</select><input id="bQ" placeholder="Filter tickers" style="width:110px" value="${esc(bs.q)}">`)}
        <section class="card"><div class="card-b flush" id="bBox"></div></section>
        <div class="note mt">Price limits use the reference price and exchange bands (HOSE ±7%, HNX ±10%, UPCoM ±15%), rounded to the tick size. UPCoM uses the previous session’s volume-weighted average price during continuous trading. An approximation is marked ≈. Prices are adjusted for corporate actions and may differ slightly from official quotes.</div>`;
      const cols = [
        C.sym({ ex: true }),
        { k: 'ref', t: 'Ref.', n: 1, cls: () => 'ref', f: r => F.p(r.ref) + (r.refApprox ? '<sup title="Estimated">≈</sup>' : '') },
        { k: 'ceil', t: 'Ceiling', n: 1, cls: () => 'ceil', f: r => F.p(r.ceil) },
        { k: 'floor', t: 'Floor', n: 1, cls: () => 'floor', f: r => F.p(r.floor) },
        C.price('close', 'Price'), C.chg(), C.pct(),
        C.price('open', 'Open'), C.price('high', 'High'), C.price('low', 'Low'),
        C.vol('Total vol.'), C.val(), C.rvol()
      ];
      const groups = [{ t: '', span: 1 }, { t: 'Reference price', span: 3 }, { t: 'Matched trades', span: 3 }, { t: 'Intraday', span: 3 }, { t: 'Liquidity', span: 3 }];
      const rows = () => D.snaps().filter(s => (!bs.ex || s.ex === bs.ex) && (!bs.sec || s.sector === bs.sec) && (!bs.q || s.sym.includes(bs.q)));
      $('#bBox').innerHTML = U.table(cols, rows(), { id: 'board', sort: 'value', groups, maxH: 'calc(100vh - 250px)' });
      const redraw = () => U.refreshTable('board', rows());
      U.onSeg(main, 'bex', v => { bs.ex = v; redraw(); });
      $('#bSec').onchange = e => { bs.sec = e.target.value; redraw(); };
      $('#bQ').oninput = e => { bs.q = e.target.value.trim().toUpperCase(); redraw(); };
      return { update: redraw };
    }
  };

  // ================= DÒNG TIỀN & HEATMAP =================
  const fs = Object.assign({ per: '1', from: '', to: '', size: 'value', color: 'pct', ex: '', sec: '', ig: 'f' }, LS.get('flowView', {}));
  const saveFs = () => LS.set('flowView', fs);
  const PER = [['1', '1D'], ['5', '5D'], ['10', '10D'], ['20', '20D'], ['60', '60D'], ['W', 'Week'], ['M', 'Month'], ['Q', 'Quarter'], ['Y', 'Year'], ['C', 'Date range']];
  const EXS = [['', 'All exchanges'], ['HOSE', 'HOSE'], ['HNX', 'HNX'], ['UPCOM', 'UPCoM']];
  function squarify(items, x, y, w, h) {
    const out = [], total = items.reduce((a, b) => a + b.w, 0);
    if (!total || w <= 0 || h <= 0) return out;
    const scale = w * h / total; let rest = items.map(x => ({ it: x.it, a: x.w * scale }));
    let rx = x, ry = y, rw = w, rh = h;
    const worst = (row, side) => { const s = row.reduce((a, b) => a + b.a, 0); let mx = 0, mn = Infinity; row.forEach(c => { mx = Math.max(mx, c.a); mn = Math.min(mn, c.a); }); return Math.max(side * side * mx / (s * s), s * s / (side * side * mn)); };
    while (rest.length) {
      const side = Math.min(rw, rh); let row = [rest[0]], i = 1;
      while (i < rest.length && worst(row.concat(rest[i]), side) <= worst(row, side)) row.push(rest[i++]);
      const s = row.reduce((a, b) => a + b.a, 0), thick = s / side; let off = 0;
      for (const c of row) { const len = c.a / thick; out.push(rw >= rh ? { it: c.it, x: rx, y: ry + off, w: thick, h: len } : { it: c.it, x: rx + off, y: ry, w: len, h: thick }); off += len; }
      if (rw >= rh) { rx += thick; rw -= thick; } else { ry += thick; rh -= thick; }
      rest = rest.slice(row.length);
    }
    return out;
  }
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  function heatColor(p, sat) {
    if (p == null) return '#1E2834';
    const x = Math.max(-1, Math.min(1, p / sat));
    const c = x >= 0 ? mix([44, 54, 66], [14, 138, 102], x) : mix([44, 54, 66], [178, 46, 60], -x);
    return `rgb(${c.join(',')})`;
  }
  // Màu: % giá trong kỳ, hoặc khối ngoại/tự doanh mua ròng (tỷ đồng). Diện tích: giá trị GD trong kỳ, vốn hóa, hoặc bằng nhau.
  function drawHeat(sec, rg, hasInv) {
    const el = $('#heat'); if (!el) return;
    const W = el.clientWidth, H = el.clientHeight, key = fs.color === 'pct' || !hasInv ? 'pr' : fs.color;
    let sat;
    if (key === 'pr') sat = 3 * Math.sqrt(rg.n);
    else { const a = sec.flatMap(g => g.items.map(s => Math.abs(s[key] || 0))).filter(x => x > 0).sort((x, y) => x - y); sat = Math.max(1e9, a[Math.floor(a.length * 0.85)] || 0); }
    const anyCap = sec.some(g => g.mcap);
    const wOf = s => fs.size === 'eq' || (fs.size === 'mcap' && !anyCap) ? 1 : fs.size === 'mcap' ? Math.max(s.mcap || 0, 1) : Math.max(s.pval || 0, 1);
    const fmt = v => key === 'pr' ? F.pct(v) : F.ok(v) ? F.sgn(v / 1e9, 1) : '—';
    const groups = sec.map(g => ({ it: g, w: g.items.reduce((a, s) => a + wOf(s), 0) })).filter(g => g.w > 0).sort((a, b) => b.w - a.w);
    let html = '';
    for (const r of squarify(groups, 0, 0, W, H)) {
      const items = r.it.items.map(s => ({ it: s, w: wOf(s) })).sort((a, b) => b.w - a.w);
      for (const c of squarify(items, r.x, r.y + 17, r.w, Math.max(r.h - 17, 1))) {
        const s = c.it, big = c.w > 40 && c.h > 26;
        const tip = `${s.sym} · ${s.name}\n${rg.label}: ${F.pct(s.pr)}\nTrading value: ${F.ty(s.pval)} B${s.mcap ? `\nMarket cap: ${F.ty(s.mcap)} B` : ''}${hasInv ? `\nNet foreign buying: ${fmtTy(s.fn)} bn\nNet proprietary buying: ${fmtTy(s.pn)} B` : ''}`;
        html += `<div class="cell" data-sym="${s.sym}" title="${esc(tip)}" style="left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px;background:${heatColor(s[key], sat)}">${big ? `<b>${s.sym}</b>${c.h > 40 ? fmt(s[key]) : ''}` : ''}</div>`;
      }
      const gv = key === 'pr' ? (fs.size === 'mcap' && r.it.wret != null ? r.it.wret : r.it.ret) : r.it[key];
      html += `<div class="sec" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"><span>${esc(M.sectorLabel(r.it.name))} · <span class="${cls(gv)}">${fmt(gv)}${key === 'pr' ? '' : ' B'}</span></span></div>`;
    }
    el.innerHTML = html || U.empty('No stocks match these filters.');
    el.onclick = e => { const c = e.target.closest('[data-sym]'); if (c) location.hash = '#/stock/' + c.dataset.sym; };
    const sc = $('#heatScale');
    if (sc) {
      const lab = v => key === 'pr' ? F.n(v, 1) + '%' : F.n(v / 1e9, 0) + ' B';
      sc.innerHTML = `<span>${key === 'pr' ? 'Price change (%)' : key === 'fn' ? 'Net foreign buying' : 'Net proprietary buying'}: ≤ −${lab(sat)}</span>${[-1, -1 / 3, 0, 1 / 3, 1].map(k => `<i style="background:${heatColor(k * sat, sat)}"></i>`).join('')}<span>≥ +${lab(sat)}</span>
        <span class="mute2" style="margin-left:12px">Tile size ${fs.size === 'eq' ? 'equal' : fs.size === 'mcap' ? (anyCap ? 'market cap (provider)' : 'market cap unavailable, showing equal tiles') : 'period turnover'}</span>
        ${fs.color !== 'pct' && !hasInv ? '<span class="down" style="margin-left:12px">Investor data unavailable. Colors show price change instead.</span>' : ''}`;
    }
  }
  const fmtTy = v => F.ok(v) ? F.sgn(v / 1e9, 1) : '—';
  LP.pages.flow = {
    title: 'Money flow & heatmap',
    render(main) {
      const Fd = LP.fund, sectors = [...new Set(M.UNIVERSE.map(m => m.sector))];
      let rg = null, sec = [], alive = true, chart = null;
      const inv = { key: '', items: null, at: 0, err: null, busy: false }, mk = { key: '', days: null, err: null, busy: false };
      const snapsF = () => D.snaps().filter(s => (!fs.ex || s.ex === fs.ex) && (!fs.sec || s.sector === fs.sec));
      const hasInv = () => !!(inv.items && inv.key === rg.from + '|' + rg.to);
      function compute() {
        sec = calc.sectorStats(snapsF(), rg);
        if (!hasInv()) return;
        for (const g of sec) {
          g.fn = null; g.pn = null;
          for (const s of g.items) {
            const x = Fd.flowSum(inv.items[s.sym], { from: rg.from, to: rg.to });
            s.fn = x && x.fDays ? x.fn : null; s.pn = x && x.pDays ? x.pn : null;
            if (s.fn != null) g.fn = (g.fn || 0) + s.fn; if (s.pn != null) g.pn = (g.pn || 0) + s.pn;
          }
        }
      }
      // Dữ liệu nhà đầu tư cho đúng kỳ đang xem (dùng lại bộ nhớ nền 120 ngày nếu đủ)
      async function ensureInv() {
        if (!Fd.available() || !rg) return;
        const key = rg.from + '|' + rg.to, live = M.sessionStatus().live && rg.to === M.dayKey(M.now());
        if (inv.busy || (inv.key === key && inv.items && (!live || Date.now() - inv.at < 3 * 60e3))) return;
        inv.busy = true;
        try {
          if (Fd.state.loading) await Fd.state.loading.catch(() => null);
          const S = Fd.state;
          const items = S.at.inv && S.invFrom <= rg.from && (!live || Date.now() - S.at.inv < 3 * 60e3) ? S.inv : await Fd.investors(M.UNIVERSE.map(m => m.sym), rg.from, rg.to);
          Object.assign(inv, { key, items, at: Date.now(), err: null });
        } catch (e) { inv.err = e.message; inv.key = key; inv.items = null; }
        finally { inv.busy = false; }
        if (alive) paint(true);
      }
      async function ensureMkt() {
        if (!Fd.available() || !rg || rg.n > 60) return;
        const key = rg.days.join(','), live = M.sessionStatus().live;
        if (mk.busy || (mk.key === key && mk.days && !live)) return;
        mk.busy = true;
        try { const d = await Fd.marketRange(rg.days); Object.assign(mk, { key, days: d, err: null }); }
        catch (e) { Object.assign(mk, { key, days: null, err: e.message }); }
        finally { mk.busy = false; }
        if (alive) paintInv();
      }
      function paintInv() {
        const box = $('#invBox'); if (!box) return;
        if (!Fd.available()) { box.innerHTML = U.note(NEED_DOCKER); return; }
        const g = fs.ig, k = g === 'f' ? 'fn' : 'pn', who = g === 'f' ? 'Foreign investors' : 'Proprietary trading';
        let html = '';
        // tổng toàn thị trường
        if (rg.n > 60) html += `<div class="small mute2">Market totals are available for up to 60 sessions. Figures below cover tracked stocks.</div>`;
        else if (mk.key !== rg.days.join(',') || !mk.days) html += mk.err ? `<div class="small down">Could not load market totals. ${esc(mk.err)}</div>` : U.skel(1);
        else {
          const days = mk.days.filter(d => !d.error && d[g] && d[g].n > 0), miss = rg.n - days.length;
          const sum = (ex, f) => days.reduce((a, d) => a + d[g][ex][f], 0);
          html += `<div class="tbl"><table><thead><tr><th>${who} · ${days.length} sessions</th><th class="num">Buy</th><th class="num">Sell</th><th class="num">Net (bn)</th></tr></thead><tbody>
            ${[['ALL', 'Entire market'], ['HOSE', 'HOSE'], ['HNX', 'HNX'], ['UPCOM', 'UPCoM']].map(([ex, l]) => `<tr><td class="${ex === 'ALL' ? 'b' : ''}">${l}</td><td class="num">${F.ty(sum(ex, 'b'))}</td><td class="num">${F.ty(sum(ex, 's'))}</td><td class="num b ${cls(sum(ex, 'n'))}">${fmtTy(sum(ex, 'n'))}</td></tr>`).join('')}
            </tbody></table></div>${miss > 0 ? `<div class="small mute2 mt-s">Missing ${who.toLowerCase()} data for ${miss} ${miss === 1 ? 'session' : 'sessions'}.</div>` : ''}
            <div class="chart" id="invMk" style="height:150px;margin-top:8px"></div>`;
        }
        // xếp hạng trong các mã theo dõi
        if (hasInv()) {
          const rows = sec.flatMap(x => x.items).filter(s => s[k] != null);
          const buy = rows.filter(s => s[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, 6), sell = rows.filter(s => s[k] < 0).sort((a, b) => a[k] - b[k]).slice(0, 6);
          const li = arr => arr.length ? arr.map(s => `<div><a href="#/stock/${s.sym}"><b>${s.sym}</b></a><span class="${cls(s[k])}">${fmtTy(s[k])}</span></div>`).join('') : '<div class="mute2">—</div>';
          html += `<div class="grid g2 mt-s toplists"><div><div class="small mute2">Top net buys</div>${li(buy)}</div><div><div class="small mute2">Top net sells</div>${li(sell)}</div></div>
            <div class="small mute2 mt-s">Rankings across ${rows.length} tracked stocks${fs.ex || fs.sec ? ' (filtered)' : ''} · VND billions</div>`;
        } else html += inv.err ? `<div class="small down mt-s">Could not load data by ticker. ${esc(inv.err)}</div>` : `<div class="mt-s">${U.skel(1)}</div>`;
        html += `<div class="small mute2 mt-s">Net buying = purchases − sales (matched and negotiated trades) · VNDirect finfo</div>`;
        if (chart) { U.disposeChart(chart); chart = null; }
        box.innerHTML = html;
        const el = $('#invMk');
        if (el && mk.days) {
          chart = U.chart(el, { rightPriceScale: { scaleMargins: { top: 0.1, bottom: 0.05 } }, timeScale: { borderVisible: false } }); if (!chart) return;
          const pts = mk.days.filter(d => !d.error && d[g] && d[g].n > 0).map(d => ({ time: tSec(d.d), v: d[g].ALL.n / 1e9 }));
          chart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false, priceFormat: { type: 'price', precision: 0, minMove: 1 } })
            .setData(pts.map(p => ({ time: p.time, value: p.v, color: p.v >= 0 ? 'rgba(32,201,151,.7)' : 'rgba(240,93,104,.7)' })));
          let c = 0; chart.addLineSeries({ color: '#E8BA54', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false }).setData(pts.map(p => ({ time: p.time, value: (c += p.v) })));
          chart.timeScale().fitContent();
        }
      }
      function secTable() {
        const shares = calc.shareSeries(20), iv = hasInv();
        const html = U.table([
          { k: 'name', t: 'Sector', f: r => esc(M.sectorLabel(r.name)), cls: () => 'b' }, { k: 'n', t: 'Stocks', n: 1 },
          { k: 'ret', t: 'Avg. %', n: 1, cls: r => cls(r.ret), f: r => F.pct(r.ret), tip: 'Arithmetic mean of price changes across stocks in the sector' },
          { k: 'wret', t: '% theo VH', n: 1, cls: r => cls(r.wret), f: r => F.pct(r.wret), tip: 'Σ(market cap × return) / Σ market cap, using current market caps from VNDirect' },
          { k: 'med', t: 'Median', n: 1, cls: r => cls(r.med), f: r => F.pct(r.med) },
          { k: 'up', t: 'Adv./Dec.', n: 1, f: r => `<span class="up">${r.up}</span> / <span class="down">${r.down}</span>` },
          { k: 'val', t: 'Value (bn)', n: 1, f: r => F.ty(r.val) }, { k: 'share', t: 'Share', n: 1, f: r => F.n(r.share, 1) + '%' },
          { k: 'dShare', t: 'Δ share', n: 1, cls: r => cls(r.dShare), f: r => F.sgn(r.dShare, 1), tip: 'Change in turnover share versus the preceding period of equal length' },
          { k: 'fn', t: 'Foreign net', n: 1, cls: r => cls(r.fn), f: r => iv ? fmtTy(r.fn) : '…', tip: 'Net foreign buying across tracked sector stocks during this period, VND billions' },
          { k: 'pn', t: 'Prop. net', n: 1, cls: r => cls(r.pn), f: r => iv ? fmtTy(r.pn) : '…', tip: 'Net proprietary buying over the period, VND billions' },
          { k: 'sp', t: '20D share', nosort: 1, f: r => U.spark(shares[r.name], { color: 'var(--accent)', fill: true }) }
        ], sec, { id: 'secTbl', sort: 'val', nav: false });
        const el = $('#secTbl'); if (el) el.innerHTML = html;
      }
      function anomTable() {
        const anom = snapsF().filter(s => !s.noTrade && s.rvol >= 2 && (s.avgVal20 || 0) >= 1e9).sort((a, b) => b.rvol - a.rvol);
        const el = $('#anom'); if (el) el.innerHTML = U.table([C.sym({ name: true }), { k: 'sector', t: 'Sector', f: r => esc(M.sectorLabel(r.sector)), cls: () => 'muted' }, C.price(), C.pct(), C.rvol(), { k: 'value', t: 'Value (bn)', n: 1, f: r => F.ty(r.value) }, { k: 'avgVal20', t: '20D avg. value', n: 1, f: r => F.ty(r.avgVal20) }], anom, { id: 'anom', sort: 'rvol', empty: 'No stocks met these conditions in the latest session.', maxH: '420px' });
      }
      function paint(withInv) { compute(); drawHeat(sec, rg, hasInv()); secTable(); anomTable(); if (withInv !== false) paintInv(); }
      const draw = () => {
        rg = calc.range(fs.per, fs.from, fs.to);
        if (!rg) { main.innerHTML = U.empty('VN-Index data is needed to determine the period.'); return; }
        main.innerHTML = `
          ${U.pageHead('Money flow & heatmap', `${rg.label}: <b>${F.day(rg.from)}${rg.n > 1 ? ' – ' + F.day(rg.to) : ''}</b> · ${rg.n} ${rg.n === 1 ? 'session' : 'sessions'}. <b>Turnover measures trading activity</b>. Net flows are available only for foreign and proprietary trades.`)}
          <section class="card"><div class="card-b filters">
            <span class="small mute2">Period</span>${U.seg('fper', PER, fs.per)}
            ${fs.per === 'C' ? `<input type="date" id="fFrom" value="${fs.from || rg.from}" max="${rg.last}"><span class="mute2">→</span><input type="date" id="fTo" value="${fs.to || rg.to}" max="${rg.last}">` : ''}
            <span class="spacer"></span>${U.seg('fex', EXS, fs.ex)}
            <select id="fSec"><option value="">All sectors</option>${sectors.map(s => `<option value="${esc(s)}" ${s === fs.sec ? 'selected' : ''}>${esc(M.sectorLabel(s))}</option>`).join('')}</select>
          </div></section>
          ${U.card(`Heatmap${fs.sec ? ' · ' + esc(M.sectorLabel(fs.sec)) : ' by sector'}`, '<div class="heat" id="heat"></div><div class="scale mt-s" id="heatScale"></div>', { cls: 'mt', actions: '<span class="small mute2">Color</span>' + U.seg('fcol', [['pct', 'Price change (%)'], ['fn', 'Net foreign buying'], ['pn', 'Net proprietary buying']], fs.color) + '<span class="small mute2">Size</span>' + U.seg('fsz', [['value', 'Trading value'], ['mcap', 'Market cap'], ['eq', 'Equal']], fs.size) })}
          <div class="grid g21 mt">
            ${U.card('Sector rotation', '<div id="secTbl"></div>', { flush: true })}
            ${U.card('Investor groups', '<div id="invBox"></div>', { actions: U.seg('fig', [['f', 'Foreign investors'], ['p', 'Proprietary trading']], fs.ig) })}
          </div>
          ${U.card('Unusual trading activity · latest session', '<div id="anom"></div>', { flush: true, cls: 'mt', actions: '<span class="small mute2">Volume ≥ 2× 20D average · 20D average turnover ≥ VND 1 billion</span>' })}
          <div class="note mt">Return = adjusted closing price at period end / adjusted close immediately before the period − 1. Estimated turnover = typical price × volume. Sector share = sector turnover / turnover of all tracked stocks. Δ share compares consecutive periods of equal length. In-app sectors cover ${M.UNIVERSE.length} tracked stocks.</div>`;
        U.onSeg(main, 'fper', v => { fs.per = v; saveFs(); draw(); });
        U.onSeg(main, 'fex', v => { fs.ex = v; saveFs(); paint(); });
        U.onSeg(main, 'fcol', v => { fs.color = v; saveFs(); drawHeat(sec, rg, hasInv()); });
        U.onSeg(main, 'fsz', v => { fs.size = v; saveFs(); drawHeat(sec, rg, hasInv()); });
        U.onSeg(main, 'fig', v => { fs.ig = v; saveFs(); paintInv(); });
        $('#fSec').onchange = e => { fs.sec = e.target.value; saveFs(); draw(); };
        const fFrom = $('#fFrom'), fTo = $('#fTo');
        if (fFrom) fFrom.onchange = fTo.onchange = () => { fs.from = fFrom.value; fs.to = fTo.value; saveFs(); draw(); };
        paint(); ensureInv(); ensureMkt();
      };
      draw();
      const onResize = () => rg && drawHeat(sec, rg, hasInv());
      window.addEventListener('resize', onResize);
      const off = LP.bus.on('fund', () => { if (rg) { compute(); drawHeat(sec, rg, hasInv()); secTable(); } });
      return {
        update() {
          const r = calc.range(fs.per, fs.from, fs.to);
          if (!r || !rg || r.from !== rg.from || r.to !== rg.to) { const y = main.scrollTop; draw(); main.scrollTop = y; return; }
          rg = r; paint(false); ensureInv(); ensureMkt();
        },
        destroy() { alive = false; off(); window.removeEventListener('resize', onResize); }
      };
    }
  };
})();
