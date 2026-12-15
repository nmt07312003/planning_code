/* Trang Phân tích cổ phiếu: chọn mã bất kỳ, biểu đồ nến nhiều khung, ba nhóm phân tích (kỹ thuật · dòng tiền · cơ bản),
   BCTC, đối chiếu chỉ số, so sánh ngành, khối ngoại/tự doanh, sự kiện quyền. Chỉ trình bày dữ kiện, không khuyến nghị. */
(function () {
  const LP = window.LP, D = LP.data, M = LP.mkt, I = window.IND, F = LP.F, U = LP.ui, esc = LP.esc, cls = LP.cls, LS = LP.LS;
  const $ = U.$, FD = () => LP.fund;
  const st = Object.assign({ tf: 'D', ov: { ma20: true, ma50: true, ma200: false, bb: false }, sub: 'rsi', tab: 'tech', deep: 'fs', fsType: 'Q', invN: 120, invG: 'f' }, LS.get('stockView', {}));
  const save = () => LS.set('stockView', st);
  const TF = [['15', '15 phút'], ['60', '1 giờ'], ['D', 'Ngày'], ['W', 'Tuần'], ['M', 'Tháng']];
  const SUB = [['rsi', 'RSI'], ['macd', 'MACD'], ['mfi', 'MFI'], ['obv', 'OBV'], ['ad', 'A/D'], ['none', 'Ẩn']];
  const OV = [['ma10', 'MA10', '#FF8A5B'], ['ma20', 'MA20', '#E8BA54'], ['ma50', 'MA50', '#4B9EFF'], ['ma200', 'MA200', '#C77DFF'], ['ema20', 'EMA20', '#36C5F0'], ['bb', 'Bollinger', '#7D8FA3'],
    ['fibo', 'Fibonacci', '#B9A16B'], ['trend', 'Trendline', '#9BAEC1'], ['pat', 'Mẫu hình nến', '#E07BB0']];
  const DEEP = [['fs', 'Báo cáo tài chính'], ['ratio', 'Chỉ số & đối chiếu'], ['peer', 'So sánh ngành'], ['inv', 'Khối ngoại & tự doanh'], ['evt', 'Sự kiện quyền']];
  const ok = F.ok, fr = (x, d = 1) => ok(x) ? F.n(x * 100, d) + '%' : '—', ty = x => ok(x) ? F.ty(x) : '—';
  const T = (label, tip) => `<span class="tip" title="${esc(tip)}">${label}</span>`;

  function pickerHtml(sym) {
    const sectors = [...new Set(M.UNIVERSE.map(x => x.sector))], m = D.metaOf(sym);
    const recent = LS.get('recentStocks', []).filter(s => s !== sym).slice(0, 7);
    return `<section class="card" style="margin-bottom:14px"><div class="card-b" style="padding:10px 14px"><div class="picker">
      <input id="stPick" list="stList" value="${esc(sym)}" style="width:130px;text-transform:uppercase;font-weight:650" placeholder="Gõ mã…" autocomplete="off">
      <datalist id="stList">${M.UNIVERSE.map(x => `<option value="${x.sym}">${esc(x.name)} · ${esc(x.sector)}</option>`).join('')}</datalist>
      <button class="btn pri" id="stGo">Xem</button>
      <span class="small mute2" style="margin-left:8px">hoặc theo ngành</span>
      <select id="stSec">${sectors.map(s => `<option ${m.sector === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
      <select id="stSym"></select>
      <span class="spacer"></span>
      <span class="recent small mute2">${recent.length ? 'Gần đây:' + recent.map(s => `<a href="#/stock/${s}">${s}</a>`).join('') : ''}</span>
    </div></div></section>`;
  }
  function bindPicker(root, sym) {
    const go = v => { v = (v || '').trim().toUpperCase(); if (!/^[A-Z0-9]{3,10}$/.test(v)) return U.toast('Mã không hợp lệ', 'err'); location.hash = '#/stock/' + v; };
    $('#stGo').onclick = () => go($('#stPick').value);
    $('#stPick').onkeydown = e => { if (e.key === 'Enter') go(e.target.value); };
    $('#stPick').onfocus = e => e.target.select();
    $('#stPick').onchange = e => { const v = e.target.value.trim().toUpperCase(); if (D.metaOf(v) && M.UNIVERSE.some(x => x.sym === v)) go(v); };
    const fill = () => { const s = $('#stSec').value; $('#stSym').innerHTML = `<option value="">— chọn mã —</option>` + M.UNIVERSE.filter(x => x.sector === s).map(x => `<option value="${x.sym}" ${x.sym === sym ? 'selected' : ''}>${x.sym} · ${esc(x.name)}</option>`).join(''); };
    $('#stSec').onchange = fill; $('#stSym').onchange = e => e.target.value && go(e.target.value); fill();
  }

  LP.pages.stock = {
    title: 'Phân tích cổ phiếu',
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
    if (!hist.length) { $('#stBody').innerHTML = U.empty(`Không có dữ liệu cho mã <b>${esc(ctx.sym)}</b>. Mã phải đang niêm yết trên HOSE, HNX hoặc UPCoM; hoặc kiểm tra kết nối mạng.`); return; }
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
    const exSel = m.custom ? `<select id="exSel" title="Sàn quyết định biên độ trần/sàn – mã ngoài danh sách cần bạn chọn đúng sàn">${['HOSE', 'HNX', 'UPCOM'].map(x => `<option ${x === m.ex ? 'selected' : ''}>${x}</option>`).join('')}</select>${m.exGuess ? '<span class="badge warn" title="Chưa xác nhận sàn">sàn?</span>' : ''}` : `<span class="badge">${m.ex}</span>`;
    const stat = (l, v, c = '') => `<div><div class="l">${l}</div><div class="v ${c}">${v}</div></div>`;
    const ev = FD().nextEvent(ctx.sym);
    return `<div class="row" style="align-items:flex-start;gap:16px">
        <div style="min-width:0">
          <div class="row"><h1 class="sym-h">${esc(ctx.sym)}</h1>${exSel}<span class="badge">${esc(m.sector)}</span><span class="muted">${esc(m.name)}</span>
            ${ev ? `<span class="badge info" title="${esc(ev.note)}">${esc(FD().EVT_LABEL[ev.type] || ev.desc)} · ${F.day(ev.ex)}</span>` : ''}</div>
          <div class="quote"><span class="px ${pc}">${F.p(s.close)}</span><span class="chg-pill ${pc}">${s.noTrade ? 'Không GD' : `${F.sgn(s.chg)} · ${F.pct(s.pct)}`}</span>
            <span class="small mute2">Phiên ${F.day(s.day)}${livePh ? ' · <span class="up">đang giao dịch</span>' : ''}${s.noTrade ? ' · không có giao dịch trong phiên hiện tại' : ''}</span></div>
        </div>
        <span class="spacer"></span>
        <div class="row"><select id="wlSel">${lists.map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('')}</select><button class="btn" id="addWl">${U.icon('star')} Theo dõi</button>
          <a class="btn" href="#/alerts/${ctx.sym}">${U.icon('bell')} Đặt cảnh báo</a><a class="btn" href="#/compare/${ctx.sym}">${U.icon('compare')} So sánh</a>
          <a class="btn pri" href="#/paper/${ctx.sym}">Giao dịch giả lập</a></div>
      </div>
      <div class="stats">
        ${stat('Tham chiếu', F.p(s.ref) + (s.refApprox ? '≈' : ''), 'ref')}${stat('Trần', F.p(s.ceil), 'ceil')}${stat('Sàn', F.p(s.floor), 'floor')}
        ${stat('Mở cửa', F.p(s.open), M.priceClass(s.open, s))}${stat('Cao', F.p(s.high), M.priceClass(s.high, s))}${stat('Thấp', F.p(s.low), M.priceClass(s.low, s))}
        ${stat('Tổng KL', F.vk(s.volume))}${stat('GT ước tính', F.ty(s.value) + ' tỷ')}${stat('KL/TB20', s.rvol != null ? F.n(s.rvol) + '×' : '—', s.rvol >= 2 ? 'ref' : '')}
        <div class="wide"><div class="l">Biên 52 tuần ${F.p(A.lo52)} – ${F.p(A.hi52)}</div><div class="rng"><i style="left:${Math.max(0, Math.min(100, pos))}%"></i></div></div>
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
            <div class="small mute2" style="padding:6px 8px 0">Giá đã điều chỉnh theo sự kiện quyền (nguồn VNDirect) – có thể khác giá khớp thực tế trước ngày GDKHQ. Khung phút/giờ: dữ liệu gần đây. Fibonacci, trendline, mẫu hình được vẽ tự động từ đỉnh/đáy – chỉ minh họa. Mẫu hình (60 phiên): NC = nhấn chìm, B = búa, SB = sao băng, chấm xám = doji.</div>
          </div>
        </section>
        <div class="stack">
          ${U.card('Phân tích', '<div id="anBox"></div>', { actions: U.seg('an', [['tech', 'Kỹ thuật'], ['flow', 'Dòng tiền'], ['fund', 'Cơ bản']], st.tab) })}
          ${U.card('Trạng thái kỹ thuật', checksHtml(ctx, s), { actions: '<span class="small mute2">dữ kiện · không phải khuyến nghị</span>' })}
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
    $('#addWl').onclick = () => { const w = LP.wl.add(ctx.sym, $('#wlSel').value); D.track(ctx.sym); U.toast(`Đã thêm ${ctx.sym} vào "${w.name}"`, 'ok'); };
    const ex = $('#exSel'); if (ex) ex.onchange = () => { D.setExchange(ctx.sym, ex.value); body(ctx); };
  }

  // ---------- Ô phân tích (bên phải) ----------
  function drawAn(ctx, s) { const b = $('#anBox'); if (!b) return; b.innerHTML = anHtml(ctx, s, st.tab); if (st.tab !== 'tech') fillMini(ctx); }
  const needDocker = what => U.note(`${what} lấy từ VNDirect finfo – nguồn này chỉ gọi được qua server. Hãy mở Life Planner bằng <b>BAT_DAU.cmd</b> (Docker).`);
  function anHtml(ctx, s, tab) {
    const A = ctx.A, n = A.n;
    if (tab === 'flow') return `<div class="kv">
      ${T('MFI(14)', 'Money Flow Index: RSI có trọng số khối lượng, dùng giá điển hình (H+L+C)/3. >80 quá mua, <20 quá bán.')}<span>${F.n(A.mfi[n], 1)}</span>
      ${T('CMF(20)', 'Chaikin Money Flow: Σ(vị trí giá đóng trong biên độ × KL) / ΣKL, 20 phiên. >0: áp lực tích lũy.')}<span class="${cls(A.cmf[n])}">${F.n(A.cmf[n], 3)}</span>
      ${T('OBV thay đổi 20 phiên', 'On-Balance Volume: cộng KL phiên tăng, trừ KL phiên giảm.')}<span class="${cls(A.obv20)}">${F.sgn(A.obv20, 0)}</span>
      ${T('A/D thay đổi 20 phiên', 'Accumulation/Distribution: cộng dồn KL × ((C−L) − (H−C)) / (H−L).')}<span class="${cls(A.ad20)}">${F.sgn(A.ad20, 0)}</span>
      ${T('Relative Volume', 'KL phiên / TB KL 20 phiên trước.')}<span>${s.rvol != null ? F.n(s.rvol) + '×' : '—'}</span>
      <span>GT TB20 phiên</span><span>${F.ty(s.avgVal20)} tỷ</span></div>
      <div id="miniInv" class="mt-s"></div>
      <div class="mt">${U.note('Chỉ báo giá–khối lượng không chứng minh ý định của nhà đầu tư; thanh khoản không phải dòng tiền ròng. Mua ròng = giá trị mua − giá trị bán của nhóm. Mua/bán chủ động: chưa có nguồn.')}</div>`;
    if (tab === 'fund') return `<div id="miniFund">${FD().available() ? U.skel(1) : needDocker('Chỉ số cơ bản')}</div>`;
    return `<div class="kv">
      ${T('MA20 / MA50', 'Trung bình giá đóng cửa 20/50 phiên – xu hướng ngắn/trung hạn; trễ so với giá.')}<span>${F.p(A.ma20[n])} / ${F.p(A.ma50[n])}</span>
      ${T('MA200 · EMA20', 'MA200: trung bình 200 phiên. EMA20: trung bình hàm mũ 20 phiên, phản ứng nhanh hơn MA20.')}<span>${F.p(A.ma200[n])} · ${F.p(A.ema20[n])}</span>
      ${T('RSI(14)', 'RSI = 100 − 100/(1+RS), RS = TB tăng / TB giảm 14 phiên (Wilder). >70 quá mua, <30 quá bán; trong xu hướng mạnh có thể ở vùng cực lâu.')}<span class="${A.rsi[n] > 70 ? 'down' : A.rsi[n] < 30 ? 'up' : ''}">${F.n(A.rsi[n], 1)}</span>
      ${T('MACD / Signal', 'MACD = EMA12 − EMA26; Signal = EMA9 của MACD.')}<span>${F.n(A.mc.macd[n], 3)} / ${F.n(A.mc.signal[n], 3)}</span>
      ${T('Bollinger (20, 2σ) · %B', 'MA20 ± 2 độ lệch chuẩn. %B = (giá − dải dưới) / (dải trên − dải dưới): 0 = chạm dải dưới, 1 = chạm dải trên.')}<span>${F.p(A.bb.lo[n])} – ${F.p(A.bb.up[n])} · ${F.n(A.pb, 2)}</span>
      ${T('ATR(14)', 'Biên độ thực trung bình 14 phiên (Wilder) – tham khảo để đặt dừng lỗ theo biến động.')}<span>${F.p(A.atr[n])} <span class="mute2">(${F.n(A.atr[n] / A.c[n] * 100, 1)}%)</span></span>
      ${T('Biến động năm', 'Độ lệch chuẩn lợi suất log 20 phiên × √250.')}<span>${F.n(A.vol, 1)}%</span>
      ${T('Hỗ trợ / Kháng cự', 'Đáy/đỉnh cục bộ gần nhất trong 120 phiên (±5 phiên). Chỉ tham khảo.')}<span><span class="up">${F.p(A.pv.support)}</span> / <span class="down">${F.p(A.pv.resistance)}</span></span>
      <span>Hiệu suất 1T · 3T · 6T · 1N</span><span>${[21, 63, 126, 250].map(k => `<span class="${cls(A.ret(k))}">${F.pct(A.ret(k), 1)}</span>`).join(' · ')}</span></div>`;
  }
  async function fillMini(ctx) {
    if (!FD().available()) { const b = $('#miniInv'); if (b) b.innerHTML = `<div class="small mute2">Khối ngoại/tự doanh: cần chạy bằng Docker.</div>`; return; }
    if (st.tab === 'flow') {
      try {
        const rows = await need(ctx, 'inv'); const b = $('#miniInv'); if (!b || st.tab !== 'flow') return;
        if (!rows.length) { b.innerHTML = '<div class="small mute2">Không có dữ liệu khối ngoại/tự doanh.</div>'; return; }
        const s = k => FD().flowSum(rows, { n: k }), last = rows[rows.length - 1], sk = FD().streak(rows), r = FD().ratio(ctx.sym) || {};
        b.innerHTML = `<div class="kv">
          ${T('Khối ngoại ròng 1P · 5P · 20P', 'Giá trị mua − bán của nhà đầu tư nước ngoài (khớp lệnh + thỏa thuận), tỷ đồng.')}<span>${[1, 5, 20].map(k => `<span class="${cls(s(k).fn)}">${F.sgn(s(k).fn / 1e9, 1)}</span>`).join(' · ')}</span>
          <span>Chuỗi NN liên tiếp</span><span class="${cls(sk)}">${sk ? `${Math.abs(sk)} phiên ${sk > 0 ? 'mua' : 'bán'} ròng` : '—'}</span>
          ${T('Tự doanh ròng 5P · 20P', 'Giá trị mua − bán của khối tự doanh công ty chứng khoán, tỷ đồng.')}<span>${[5, 20].map(k => `<span class="${cls(s(k).pn)}">${F.sgn(s(k).pn / 1e9, 1)}</span>`).join(' · ')}</span>
          ${T('Room NN còn lại', 'Số cổ phiếu nhà đầu tư nước ngoài còn được mua / tổng room.')}<span>${ok(last.room) && last.troom ? `${F.vk(last.room)} <span class="mute2">(${F.n(last.room / last.troom * 100, 1)}%)</span>` : '—'}</span>
          <span>Sở hữu NN</span><span>${fr(r.fown)}</span></div><div class="small mute2 mt-s">Dữ liệu ngày ${F.day(last.d)} · VNDirect finfo</div>`;
      } catch (e) { const b = $('#miniInv'); if (b) b.innerHTML = `<div class="small down">Không tải được khối ngoại/tự doanh: ${esc(e.message)}</div>`; }
      return;
    }
    if (st.tab !== 'fund') return;
    try {
      const [r, q] = await Promise.all([need(ctx, 'r'), need(ctx, 'q')]); const b = $('#miniFund'); if (!b || st.tab !== 'fund') return;
      const s = D.snapOf(ctx.sym, ctx.hist), m = FD().metrics(q, r, s.close) || {}, bank = m.form === 'BANK';
      b.innerHTML = `<div class="kv">
        ${T('Vốn hóa', 'Giá × số cổ phiếu lưu hành (nguồn).')}<span>${ty(r.mcap)} tỷ</span>
        ${T('P/E · P/B', 'P/E = giá / EPS 4 quý gần nhất; P/B = giá / giá trị sổ sách mỗi cổ phiếu. Số của nguồn, ngày ' + (r.d ? r.d.pe : '—'))}<span>${F.n(r.pe, 1)} · ${F.n(r.pb, 2)}</span>
        ${T('EPS 4 quý', 'LNST công ty mẹ 4 quý gần nhất / số CP lưu hành, đồng.')}<span>${F.v(r.eps)} đ</span>
        ${T('ROE · ROA', 'LNST 4 quý / VCSH (hoặc tổng tài sản) bình quân 5 quý – số của nguồn.')}<span>${fr(r.roe)} · ${fr(r.roa)}</span>
        ${bank ? T('Cho vay / tiền gửi', 'LDR đơn giản = cho vay khách hàng / tiền gửi khách hàng (BCTC quý gần nhất).') + `<span>${fr(m.ldr)}</span>` : T('Biên LN gộp · D/E', 'Biên gộp 4 quý (nguồn); D/E = nợ vay (ngắn + dài hạn) / VCSH (tự tính).') + `<span>${fr(r.gm)} · ${F.n(m.de, 2)}</span>`}
        ${T('LNST 4 quý so cùng kỳ', 'Tổng LNST công ty mẹ 4 quý gần nhất so với 4 quý liền trước đó (tự tính).')}<span class="${cls(m.npY)}">${F.pct(m.npY, 1)}</span>
        ${T('Cổ tức / thị giá', 'Cổ tức tiền công ty mẹ / thị giá (nguồn).')}<span>${fr(r.dy)}</span>
        <span>Beta · Sở hữu NN</span><span>${F.n(r.beta, 2)} · ${fr(r.fown)}</span></div>
        <div class="small mute2 mt-s">BCTC gần nhất: ${m.fd ? qLabel(m.fd) : '—'}${m.pub ? ` · nguồn ghi nhận ${F.day(m.pub)}` : ''}. Chi tiết ở mục bên dưới.</div>`;
    } catch (e) { const b = $('#miniFund'); if (b) b.innerHTML = U.empty('Không tải được chỉ số cơ bản: ' + esc(e.message)); }
  }

  function checksHtml(ctx, s) {
    const A = ctx.A, n = A.n, c = A.c[n];
    const row = (l, v, k) => `<div><span class="muted">${l}</span><span class="${k}">${v}</span></div>`;
    const cmp = (x, y) => x == null || y == null ? ['—', ''] : x > y ? ['Trên', 'up'] : ['Dưới', 'down'];
    const r1 = cmp(c, A.ma20[n]), r2 = cmp(c, A.ma50[n]), r3 = cmp(A.ma20[n], A.ma50[n]), r4 = cmp(c, A.ma200[n]);
    const rsi = A.rsi[n], rz = rsi == null ? ['—', ''] : rsi >= 70 ? ['Quá mua (≥70)', 'down'] : rsi <= 30 ? ['Quá bán (≤30)', 'up'] : ['Trung tính', 'muted'];
    const md = A.mc.macd[n] > A.mc.signal[n] ? ['Trên Signal', 'up'] : ['Dưới Signal', 'down'];
    const pos = A.hi52 > A.lo52 ? (c - A.lo52) / (A.hi52 - A.lo52) * 100 : null;
    const pats = I.patterns(ctx.hist, ctx.hist.length - 3).filter(p => p.type !== 'doji');
    return `<div class="checks">
      ${row('Giá so MA20', `${r1[0]} ${A.ma20[n] ? `(${F.pct((c / A.ma20[n] - 1) * 100, 1)})` : ''}`, r1[1])}
      ${row('Giá so MA50', `${r2[0]} ${A.ma50[n] ? `(${F.pct((c / A.ma50[n] - 1) * 100, 1)})` : ''}`, r2[1])}
      ${row('Giá so MA200', r4[0], r4[1])}
      ${row('MA20 so MA50', r3[0], r3[1])}
      ${row('RSI(14)', `${F.n(rsi, 1)} · ${rz[0]}`, rz[1])}
      ${row('MACD', md[0] + (A.cross ? ` · vừa cắt ${A.cross > 0 ? 'lên' : 'xuống'}` : ''), md[1])}
      ${row('KL phiên so TB20', s.rvol != null ? F.n(s.rvol) + '×' : '—', s.rvol >= 2 ? 'ref' : 'muted')}
      ${row('Vị trí trong biên 52 tuần', pos != null ? F.n(pos, 0) + '%' : '—', 'muted')}
      ${row('Mẫu hình nến 3 phiên gần nhất', pats.length ? pats.map(p => p.label).join(', ') : 'Không có', pats.length ? (pats[pats.length - 1].bull ? 'up' : 'down') : 'muted')}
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
    if (!bars.length) { $('#cMain').innerHTML = U.empty('Không có dữ liệu khung thời gian này.'); $('#cSub').innerHTML = ''; return; }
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
      if (A.pv.support) cs.createPriceLine({ price: A.pv.support, color: 'rgba(32,201,151,.7)', lineStyle: 2, lineWidth: 1, title: 'Hỗ trợ' });
      if (A.pv.resistance) cs.createPriceLine({ price: A.pv.resistance, color: 'rgba(240,93,104,.7)', lineStyle: 2, lineWidth: 1, title: 'Kháng cự' });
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
      const ps = I.patterns(bars, Math.max(1, bars.length - 60)), SHORT = { bull_engulf: 'NC', bear_engulf: 'NC', hammer: 'B', shooting: 'SB', doji: '' };
      cs.setMarkers(ps.map(p => ({ time: bars[p.i].time, position: p.bull === false ? 'aboveBar' : 'belowBar', color: p.bull === true ? '#20C997' : p.bull === false ? '#F05D68' : '#7D8FA3', shape: p.bull === true ? 'arrowUp' : p.bull === false ? 'arrowDown' : 'circle', size: p.type === 'doji' ? 0.5 : 1, text: SHORT[p.type] })));
    }
    // chú giải OHLC theo con trỏ
    const lg = document.createElement('div'); lg.className = 'legend'; $('#cMain').appendChild(lg);
    const idx = new Map(bars.map((b, i) => [b.time, i]));
    const show = i => {
      const b = bars[i], p = bars[i - 1], ch = p ? (b.close / p.close - 1) * 100 : null, k = cls(b.close - (p ? p.close : b.open));
      lg.innerHTML = `<span>O <b class="${k}">${F.p(b.open)}</b></span><span>H <b class="${k}">${F.p(b.high)}</b></span><span>L <b class="${k}">${F.p(b.low)}</b></span><span>C <b class="${k}">${F.p(b.close)}</b></span><span><b class="${k}">${F.pct(ch)}</b></span><span>KL <b>${F.vk(b.volume)}</b></span>` +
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
    if (!FD().available()) { box.innerHTML = needDocker('Báo cáo tài chính, chỉ số cơ bản, khối ngoại/tự doanh và sự kiện quyền'); return; }
    box.innerHTML = U.skel(2);
    try {
      if (tab === 'fs') await deepFs(ctx, box, act);
      else if (tab === 'ratio') await deepRatio(ctx, box);
      else if (tab === 'peer') await deepPeer(ctx, box);
      else if (tab === 'inv') await deepInv(ctx, box, act);
      else if (tab === 'evt') await deepEvt(ctx, box);
    } catch (e) { if (st.deep === tab && $('#deepBody')) box.innerHTML = U.empty('Không tải được dữ liệu: ' + esc(e.message)); }
  }

  // ---- BCTC ----
  async function deepFs(ctx, box, act) {
    act.innerHTML = U.seg('fsT', [['Q', 'Theo quý'], ['Y', 'Theo năm']], st.fsType);
    U.onSeg(act, 'fsT', v => { st.fsType = v; save(); drawDeep(ctx); });
    const data = await need(ctx, st.fsType === 'Y' ? 'y' : 'q'); if (st.deep !== 'fs' || !$('#deepBody')) return;
    if (!data || !data.periods.length) { box.innerHTML = U.empty('Nguồn chưa có BCTC cho mã này.'); return; }
    const all = data.periods, bank = data.form === 'BANK', Q = st.fsType !== 'Y', K = Q ? 8 : 6, lag = Q ? 4 : 1;
    const start = Math.max(0, all.length - K), cols = all.slice(start);
    const val = (i, k) => all[i] && ok(all[i].v[k]) ? all[i].v[k] : null;
    const chg = (i, k) => { const a = val(i, k), b = val(i - lag, k); return ok(a) && ok(b) && b !== 0 ? (a - b) / Math.abs(b) * 100 : null; };
    const dbt = i => { const v = all[i].v; return ok(v.stDebt) || ok(v.ltDebt) ? (v.stDebt || 0) + (v.ltDebt || 0) : null; };
    const R = (label, fn, fmt, tip, o = {}) => ({ label, fn, fmt, tip, ...o });
    const money = x => ty(x), pc = x => ok(x) ? F.n(x, 1) + '%' : '—', pcs = x => `<span class="${cls(x)}">${F.pct(x, 1)}</span>`;
    const rows = [
      { h: 'Kết quả kinh doanh (tỷ đồng)' },
      R(bank ? 'Tổng thu nhập hoạt động' : 'Doanh thu thuần', i => val(i, 'rev'), money, bank ? 'Thu nhập lãi thuần + dịch vụ + ngoại hối + chứng khoán + khác' : 'Doanh thu sau giảm trừ'),
      bank ? R('Thu nhập lãi thuần', i => val(i, 'nii'), money) : R('Lợi nhuận gộp', i => val(i, 'gp'), money),
      bank ? R('Chi phí dự phòng rủi ro tín dụng', i => val(i, 'prov'), money) : R('LN thuần từ HĐKD', i => val(i, 'op'), money),
      R('Lợi nhuận trước thuế', i => val(i, 'pbt'), money),
      R('LNST công ty mẹ', i => val(i, 'np'), money, '', { b: 1 }),
      R('EPS (đồng)', i => val(i, 'eps'), x => F.v(x), 'Lãi cơ bản trên cổ phiếu theo báo cáo'),
      { h: 'Tăng trưởng & biên lợi nhuận' },
      R(`${bank ? 'Thu nhập HĐ' : 'Doanh thu'} ${Q ? 'so cùng kỳ' : 'so năm trước'}`, i => chg(i, 'rev'), pcs, Q ? 'So với cùng quý năm trước' : ''),
      R(`LNST CĐ mẹ ${Q ? 'so cùng kỳ' : 'so năm trước'}`, i => chg(i, 'np'), pcs),
      ...(bank ? [] : [R('Biên LN gộp', i => { const a = val(i, 'gp'), b = val(i, 'rev'); return ok(a) && b ? a / b * 100 : null; }, pc, 'Lợi nhuận gộp / doanh thu thuần')]),
      R('Biên LN ròng (ROS)', i => { const a = val(i, 'np'), b = val(i, 'rev'); return ok(a) && b ? a / b * 100 : null; }, pc, 'LNST công ty mẹ / doanh thu (thu nhập hoạt động)'),
      { h: 'Cân đối kế toán (tỷ đồng, cuối kỳ)' },
      R('Tổng tài sản', i => val(i, 'assets'), money),
      R('Vốn chủ sở hữu', i => val(i, 'equity'), money),
      ...(bank ? [R('Cho vay khách hàng', i => val(i, 'loans'), money), R('Tiền gửi khách hàng', i => val(i, 'deposits'), money),
        R('Cho vay / tiền gửi', i => { const a = val(i, 'loans'), b = val(i, 'deposits'); return ok(a) && b ? a / b * 100 : null; }, pc)]
        : [R('Tiền & tương đương tiền', i => val(i, 'cash'), money), R('Nợ vay (ngắn + dài hạn)', i => dbt(i), money),
          R('Nợ vay / VCSH (D/E)', i => { const a = dbt(i), b = val(i, 'equity'); return ok(a) && b ? a / b : null; }, x => F.n(x, 2))]),
      R('Nợ phải trả / VCSH', i => { const a = val(i, 'liab'), b = val(i, 'equity'); return ok(a) && b ? a / b : null; }, x => F.n(x, 2)),
      { h: 'Lưu chuyển tiền tệ (tỷ đồng)' },
      R('Từ hoạt động kinh doanh (CFO)', i => val(i, 'cfo'), money),
      R('Từ hoạt động đầu tư (CFI)', i => val(i, 'cfi'), money),
      R('Từ hoạt động tài chính (CFF)', i => val(i, 'cff'), money),
      ...(bank ? [] : [R('Dòng tiền tự do (FCF)', i => { const a = val(i, 'cfo'), b = val(i, 'capex'); return ok(a) && ok(b) ? a + b : null; }, money, 'FCF = CFO − chi mua sắm TSCĐ')])
    ];
    const idx = cols.map((_, j) => start + j);
    box.innerHTML = `<div class="tbl fs-tbl"><table><thead><tr><th>Chỉ tiêu</th>${cols.map(p => `<th class="num">${Q ? qLabel(p.fd) : p.fd.slice(0, 4)}</th>`).join('')}<th>Xu hướng</th></tr></thead><tbody>
      ${rows.map(r => r.h ? `<tr class="sec-row"><td colspan="${cols.length + 2}">${r.h}</td></tr>` :
        `<tr><td class="${r.b ? 'b' : ''}">${r.tip ? T(r.label, r.tip) : r.label}</td>${idx.map(i => `<td class="num${r.b ? ' b' : ''}">${r.fmt(r.fn(i))}</td>`).join('')}<td>${U.spark(idx.map(i => r.fn(i)), { color: 'var(--accent)' })}</td></tr>`).join('')}
      <tr class="sec-row"><td colspan="${cols.length + 2}">Nguồn</td></tr>
      <tr><td>${T('Ngày nguồn ghi nhận', 'Ngày báo cáo xuất hiện trong dữ liệu nguồn – xấp xỉ ngày công bố. Dùng để tránh "nhìn trước" khi kiểm định.')}</td>${cols.map(p => `<td class="num mute2">${F.day(p.pub)}</td>`).join('')}<td></td></tr>
      </tbody></table></div>
      <div class="small mute2 mt-s">Mẫu báo cáo: ${{ NON_FINANCE: 'doanh nghiệp', BANK: 'ngân hàng', SECURITIES: 'chứng khoán', INSURANCE: 'bảo hiểm' }[data.form] || '—'} · số liệu hợp nhất theo nguồn VNDirect finfo · số quý là số riêng từng quý (đã kiểm tra: 4 quý cộng lại bằng số cả năm).</div>`;
  }

  // ---- Chỉ số & đối chiếu ----
  async function deepRatio(ctx, box) {
    const [r, q] = await Promise.all([need(ctx, 'r'), need(ctx, 'q')]); if (st.deep !== 'ratio' || !$('#deepBody')) return;
    const s = D.snapOf(ctx.sym, ctx.hist), m = FD().metrics(q, r, s.close) || {}, d = r.d || {}, bank = m.form === 'BANK';
    const rows = [
      ['Vốn hóa (tỷ đồng)', ty(r.mcap), ok(r.shares) ? ty(s.close * 1000 * r.shares) : '—', 'Giá × số CP lưu hành', d.mcap],
      ['P/E', F.n(r.pe, 2), F.n(m.peCalc, 2), 'Giá hiện tại / (LNST công ty mẹ 4 quý / số CP lưu hành)', d.pe],
      ['P/B', F.n(r.pb, 2), F.n(m.pbCalc, 2), 'Vốn hóa / VCSH cuối quý gần nhất (tự tính dùng VCSH gồm cả lợi ích CĐ không kiểm soát)', d.pb],
      ['P/S', F.n(r.ps, 2), ok(r.mcap) && m.revT ? F.n(r.mcap / m.revT, 2) : '—', 'Vốn hóa / doanh thu 4 quý', d.ps],
      ['EPS 4 quý (đồng)', F.v(r.eps), F.v(m.epsT), 'LNST công ty mẹ 4 quý / số CP lưu hành hiện tại', d.eps],
      ['ROE', fr(r.roe), fr(m.roe), 'LNST công ty mẹ 4 quý / VCSH bình quân 5 quý', d.roe],
      ['ROA', fr(r.roa), fr(m.roa), 'LNST công ty mẹ 4 quý / tổng tài sản bình quân 5 quý', d.roa],
      ['ROIC', fr(r.roic), '—', 'Nguồn tính (lợi nhuận hoạt động sau thuế / vốn đầu tư bình quân 5 quý)', d.roic],
      ...(bank ? [['Cho vay / tiền gửi (LDR đơn giản)', '—', fr(m.ldr), 'Cho vay khách hàng / tiền gửi khách hàng', m.fd]] : [
        ['Biên LN gộp 4 quý', fr(r.gm), fr(m.gm), 'LN gộp 4 quý / doanh thu thuần 4 quý', d.gm],
        ['Nợ vay / VCSH (D/E)', '—', F.n(m.de, 2), '(Vay ngắn hạn + vay dài hạn) / VCSH cuối quý', m.fd],
        ['EV / EBITDA', '—', F.n(m.evEbitda, 1), 'EV = vốn hóa + nợ vay − tiền; EBITDA ≈ LNTT + chi phí lãi vay + khấu hao (4 quý)', m.fd],
        ['Dòng tiền tự do 4 quý (tỷ)', '—', ty(m.fcfT), 'CFO − chi mua sắm TSCĐ, 4 quý', m.fd]]),
      ['Biên LN ròng 4 quý (ROS)', '—', fr(m.nm), 'LNST công ty mẹ / doanh thu (thu nhập hoạt động), 4 quý', m.fd],
      ['Cổ tức / thị giá', fr(r.dy), '—', 'Cổ tức tiền 12 tháng / thị giá', d.dy],
      ['Beta', F.n(r.beta, 2), '—', 'Độ nhạy của lợi suất cổ phiếu so với thị trường (nguồn)', d.beta],
      ['Sở hữu nước ngoài · free float', `${fr(r.fown)} · ${fr(r.ff)}`, '—', 'Tỷ lệ sở hữu NN; tỷ lệ cổ phiếu chuyển nhượng tự do', d.fown]
    ];
    box.innerHTML = `<div class="tbl"><table><thead><tr><th>Chỉ số</th><th class="num">Nguồn (VNDirect)</th><th class="num">Tự tính từ BCTC</th><th>Công thức tự tính</th><th class="num">Ngày dữ liệu nguồn</th></tr></thead><tbody>
      ${rows.map(x => `<tr><td class="b">${x[0]}</td><td class="num">${x[1]}</td><td class="num">${x[2]}</td><td class="small muted">${x[3]}</td><td class="num mute2">${F.day(x[4])}</td></tr>`).join('')}</tbody></table></div>
      <div class="mt">${U.note(`Hai cột lệch nhau là bình thường: nguồn dùng giá ngày ${F.day(d.pe)} và có thể loại trừ khoản bất thường; cột tự tính dùng giá ${F.p(s.close)} phiên ${F.day(s.day)} và BCTC quý ${m.fd ? qLabel(m.fd) : '—'}. Chênh lệch lớn → nên kiểm tra lại BCTC gốc.`)}</div>`;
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
    box.innerHTML = `<div class="peer-sum small">${esc(ctx.sym)} so với trung vị ngành: ${vs('pe', 'P/E')}${vs('pb', 'P/B', 2)}${vs('roe', 'ROE', 1, '%')}${vs('roa', 'ROA', 1, '%')}${vs('npY', 'LNST 4Q YoY', 1, '%')}${vs('dy', 'Cổ tức', 1, '%')}${vs('p60', '% 60P', 1, '%')}</div>` + U.table([
      { k: 'sym', t: 'Mã', cls: r => r.me ? 'sym me' : 'sym', sv: r => r.sym, f: r => `${r.sym}<span class="nm">${esc(r.name || '')}</span>` },
      C.price(), C.pct(),
      { k: 'p60', t: '% 60P', n: 1, cls: r => cls(r.p60), f: r => F.pct(r.p60, 1) },
      { k: 'mcap', t: 'Vốn hóa (tỷ)', n: 1, f: r => ty(r.mcap) },
      n1('pe', 'P/E', 1), n1('pb', 'P/B', 2), n1('roe', 'ROE %', 1), n1('roa', 'ROA %', 1), n1('gm', 'Biên gộp %', 1, 'Biên LN gộp 4 quý – không áp dụng cho ngân hàng'),
      { k: 'npY', t: 'LNST 4Q YoY', n: 1, cls: r => cls(r.npY), f: r => F.pct(r.npY, 1), tip: 'LNST công ty mẹ 4 quý gần nhất so với 4 quý liền trước (tự tính)' },
      n1('dy', 'Cổ tức %', 1), n1('fown', 'Sở hữu NN %', 1)
    ], rows, { id: 'peer_' + ctx.sym, sort: 'mcap', href: r => r.me ? null : '#/stock/' + r.sym, maxH: '460px' }) +
      `<div class="small mute2 mt-s">Ngành "${esc(meta.sector)}" theo phân loại của web (${peers.length} mã). Trung vị (sau dấu /) tính trên các mã có dữ liệu; P/E bỏ qua giá trị âm. Nhấn mã để mở trang phân tích.</div>`;
  }

  // ---- Khối ngoại & tự doanh ----
  async function deepInv(ctx, box, act) {
    act.innerHTML = U.seg('invG', [['f', 'Khối ngoại'], ['p', 'Tự doanh']], st.invG) + U.seg('invN', [[60, '60P'], [120, '120P'], [250, '1 năm']], st.invN);
    U.onSeg(act, 'invG', v => { st.invG = v; save(); drawDeep(ctx); }); U.onSeg(act, 'invN', v => { st.invN = +v; save(); drawDeep(ctx); });
    const rows = await need(ctx, 'inv'); if (st.deep !== 'inv' || !$('#deepBody')) return;
    if (!rows.length) { box.innerHTML = U.empty('Nguồn chưa có dữ liệu khối ngoại/tự doanh cho mã này.'); return; }
    const g = st.invG, k = g === 'f' ? 'fn' : 'pn', shown = rows.slice(-st.invN), S = n => FD().flowSum(rows, { n }), last = rows[rows.length - 1];
    const per = [1, 5, 20, 60, 250];
    box.innerHTML = `<div class="grid g31">
      <div><div class="chart" id="invChart" style="height:280px"></div><div class="small mute2" style="padding:4px 6px">Cột: ${g === 'f' ? 'khối ngoại' : 'tự doanh'} mua ròng mỗi phiên (tỷ đồng). Đường: lũy kế trong kỳ hiển thị.</div></div>
      <div><div class="tbl"><table><thead><tr><th>Kỳ</th><th class="num">Mua</th><th class="num">Bán</th><th class="num">Ròng</th></tr></thead><tbody>
        ${per.map(n => { const s = S(n); const b = g === 'f' ? s.fb : s.pb, sl = g === 'f' ? s.fs : s.ps, nn = g === 'f' ? s.fn : s.pn; return `<tr><td>${n === 1 ? 'Phiên ' + F.day(last.d) : n + ' phiên'}</td><td class="num">${F.ty(b)}</td><td class="num">${F.ty(sl)}</td><td class="num b ${cls(nn)}">${F.sgn(nn / 1e9, 1)}</td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="kv mt">${g === 'f' ? `<span>Chuỗi liên tiếp</span><span class="${cls(FD().streak(rows))}">${FD().streak(rows) ? Math.abs(FD().streak(rows)) + ' phiên ' + (FD().streak(rows) > 0 ? 'mua ròng' : 'bán ròng') : '—'}</span>
        <span>Room còn lại</span><span>${ok(last.room) && last.troom ? `${F.vk(last.room)} cp (${F.n(last.room / last.troom * 100, 1)}%)` : '—'}</span>` :
        `<span>Chuỗi liên tiếp</span><span class="${cls(FD().streak(rows, 'pn'))}">${FD().streak(rows, 'pn') ? Math.abs(FD().streak(rows, 'pn')) + ' phiên ' + (FD().streak(rows, 'pn') > 0 ? 'mua ròng' : 'bán ròng') : '—'}</span>`}
        <span>Dữ liệu đến</span><span>${F.day(last.d)}</span></div></div></div>
      <div class="mt">${U.note('Mua ròng = giá trị mua − giá trị bán của nhóm (gồm khớp lệnh và thỏa thuận theo nguồn). Đây là dữ kiện về một nhóm nhà đầu tư, không cho biết ý định hay xu hướng giá tương lai.')}</div>`;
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
    if (!list.length) { box.innerHTML = U.empty('Không có sự kiện quyền trong khoảng 2 năm qua đến 6 tháng tới theo nguồn.'); return; }
    box.innerHTML = `<div class="tbl" style="max-height:420px"><table><thead><tr><th>Ngày GDKHQ / diễn ra</th><th>Loại</th><th>Nội dung</th><th class="num">Ngày công bố</th><th class="num">Ngày thực hiện</th></tr></thead><tbody>
      ${list.map(e => `<tr class="${e.ex >= t ? 'upcoming' : ''}"><td class="num b">${F.day(e.ex)}${e.ex >= t ? ' <span class="badge info">sắp tới</span>' : ''}</td><td>${esc(FD().EVT_LABEL[e.type] || e.desc)}</td><td class="small">${esc(e.note)}</td><td class="num mute2">${F.day(e.disc)}</td><td class="num mute2">${F.day(e.pay)}</td></tr>`).join('')}
      </tbody></table></div><div class="small mute2 mt-s">Nguồn: VNDirect finfo · sự kiện quyền. Giá trên biểu đồ đã điều chỉnh theo các sự kiện chia cổ tức/phát hành sau ngày GDKHQ.</div>`;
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
