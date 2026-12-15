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
    ['Thanh khoản đột biến', { rvol_min: 2, avgValTy_min: 10 }],
    ['RSI vùng quá bán', { rsi_max: 30, avgValTy_min: 5 }],
    ['Xu hướng tăng (Giá > MA20 > MA50)', { trend: 'up', avgValTy_min: 5 }],
    ['Gần đỉnh 52 tuần (≤ 5%)', { fromHigh_max: 5 }],
    ['MACD vừa cắt lên (3 phiên)', { macd: 'cross' }],
    ['Định giá thấp, ROE cao (P/E ≤ 12, ROE ≥ 15%)', { pe_min: 0.1, pe_max: 12, roe_min: 15, avgValTy_min: 5 }],
    ['Lợi nhuận tăng trưởng (LNST 4Q ≥ +20%)', { npY_min: 20, avgValTy_min: 5 }],
    ['Khối ngoại mua ròng 5 phiên', { fn5_min: 0.1, avgValTy_min: 10 }],
    ['Cổ tức tiền ≥ 5%', { dy_min: 5 }]
  ];
  // [khóa, nhãn, nhóm, chú thích công thức]
  const RANGES = [
    ['close', 'Giá (nghìn đ)', 'scope'], ['mcapTy', 'Vốn hóa (tỷ đ)', 'scope', 'Giá × số CP lưu hành (nguồn VNDirect)'],
    ['pe', 'P/E', 'fund', 'Giá / EPS 4 quý (nguồn)'], ['pb', 'P/B', 'fund', 'Giá / giá trị sổ sách mỗi CP (nguồn)'], ['roe', 'ROE (%)', 'fund', 'LNST 4 quý / VCSH bình quân (nguồn)'], ['roa', 'ROA (%)', 'fund'],
    ['eps', 'EPS 4 quý (đ)', 'fund'], ['npY', 'LNST 4Q so cùng kỳ (%)', 'fund', 'Tổng LNST công ty mẹ 4 quý gần nhất so với 4 quý trước đó (tự tính từ BCTC)'], ['revY', 'Doanh thu 4Q so cùng kỳ (%)', 'fund'],
    ['dy', 'Cổ tức / thị giá (%)', 'fund'], ['de', 'Nợ vay / VCSH (lần)', 'fund', '(Vay ngắn + dài hạn) / VCSH – không áp dụng ngân hàng'], ['gm', 'Biên LN gộp (%)', 'fund'],
    ['pct', '% phiên', 'tech'], ['p5', '% 5 phiên', 'tech'], ['p20', '% 20 phiên', 'tech'], ['p60', '% 60 phiên', 'tech'], ['rsi', 'RSI(14)', 'tech'], ['pctB', '%B Bollinger', 'tech', '0 = dải dưới, 1 = dải trên'],
    ['fromHigh', '% dưới đỉnh 52T', 'tech'], ['vol20', 'Biến động năm (%)', 'tech'], ['beta', 'Beta', 'tech', 'Nguồn VNDirect'],
    ['mfi', 'MFI(14)', 'flow'], ['cmf', 'CMF(20)', 'flow'], ['rvol', 'KL / TB20 (lần)', 'flow'], ['avgValTy', 'GT TB20 (tỷ đ)', 'flow'],
    ['fn5', 'Khối ngoại ròng 5P (tỷ)', 'flow'], ['fn20', 'Khối ngoại ròng 20P (tỷ)', 'flow'], ['pn5', 'Tự doanh ròng 5P (tỷ)', 'flow'], ['pn20', 'Tự doanh ròng 20P (tỷ)', 'flow'], ['fown', 'Sở hữu NN (%)', 'flow']];
  const GROUPS = [['scope', 'Phạm vi'], ['fund', 'Cơ bản'], ['tech', 'Kỹ thuật'], ['flow', 'Dòng tiền']];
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
  const VIEWS = [['tech', 'Kỹ thuật'], ['fund', 'Cơ bản'], ['flow', 'Dòng tiền']];
  function viewCols(v) {
    const nn = (k, t, d = 1, tip) => ({ k, t, n: 1, f: r => F.n(r[k], d), tip }), sg = (k, t, tip) => ({ k, t, n: 1, cls: r => cls(r[k]), f: r => F.ok(r[k]) ? F.sgn(r[k], 1) : '—', tip });
    if (v === 'fund') return [{ k: 'mcapTy', t: 'Vốn hóa (tỷ)', n: 1, f: r => F.n(r.mcapTy, 0) }, nn('pe', 'P/E'), nn('pb', 'P/B', 2), nn('roe', 'ROE %'), nn('roa', 'ROA %'), { k: 'eps', t: 'EPS', n: 1, f: r => F.v(r.eps) },
      { k: 'npY', t: 'LNST 4Q YoY', n: 1, cls: r => cls(r.npY), f: r => F.pct(r.npY, 1), tip: 'Tổng LNST công ty mẹ 4 quý gần nhất so với 4 quý trước đó' }, nn('dy', 'Cổ tức %'), nn('de', 'D/E', 2), { k: 'fsDate', t: 'BCTC', f: r => r.fsDate ? 'Q' + Math.ceil(+r.fsDate.slice(5, 7) / 3) + '/' + r.fsDate.slice(2, 4) : '—', cls: () => 'mute2' }];
    if (v === 'flow') return [nn('mfi', 'MFI'), nn('cmf', 'CMF', 3), { k: 'obvUp', t: 'OBV 20P', f: r => r.obvUp == null ? '—' : r.obvUp ? '<span class="up">tăng</span>' : '<span class="down">giảm</span>' }, C.rvol(),
      { k: 'avgValTy', t: 'GT TB20', n: 1, f: r => F.n(r.avgValTy, 1), tip: 'Giá trị giao dịch TB 20 phiên, tỷ đồng' },
      sg('fn5', 'NN 5P', 'Khối ngoại ròng 5 phiên, tỷ đồng'), sg('fn20', 'NN 20P'), { k: 'fStreak', t: 'Chuỗi NN', n: 1, cls: r => cls(r.fStreak), f: r => r.fStreak ? `${Math.abs(r.fStreak)} ${r.fStreak > 0 ? 'mua' : 'bán'}` : '—', tip: 'Số phiên mua/bán ròng liên tiếp gần nhất của khối ngoại' },
      sg('pn5', 'TD 5P', 'Tự doanh ròng 5 phiên, tỷ đồng'), sg('pn20', 'TD 20P'), nn('fown', 'Sở hữu NN %')];
    return [{ k: 'p20', t: '% 20P', n: 1, cls: r => cls(r.p20), f: r => F.pct(r.p20, 1) },
      { k: 'rsi', t: 'RSI', n: 1, cls: r => r.rsi >= 70 ? 'down' : r.rsi <= 30 ? 'up' : '', f: r => F.n(r.rsi, 1) }, nn('pctB', '%B', 2), nn('mfi', 'MFI'),
      C.rvol(), { k: 'avgValTy', t: 'GT TB20', n: 1, f: r => F.n(r.avgValTy, 1), tip: 'Giá trị giao dịch TB 20 phiên, tỷ đồng' },
      { k: 'fromHigh', t: 'Dưới đỉnh 52T', n: 1, f: r => F.n(r.fromHigh, 1) + '%' }, nn('beta', 'Beta', 2),
      { k: 'spark', t: '30 phiên', nosort: 1, f: r => U.spark(r.spark) }];
  }
  LP.pages.screener = {
    title: 'Bộ lọc',
    render(main) {
      const sectors = [...new Set(M.UNIVERSE.map(m => m.sector))], fundOk = FD().available();
      const saved = () => LS.get('screens', []);
      let view = LS.get('screenView', 'tech');
      const picked = new Set();
      const rng = ([k, l, , tip]) => `<div class="field"><label${tip ? ` class="tip" title="${esc(tip)}"` : ''}>${l}</label><div class="row" style="flex-wrap:nowrap"><input data-f="${k}_min" placeholder="từ" type="number" step="any" style="width:50%" value="${sf[k + '_min'] ?? ''}"><input data-f="${k}_max" placeholder="đến" type="number" step="any" style="width:50%" value="${sf[k + '_max'] ?? ''}"></div></div>`;
      const sel = (k, l, opts) => `<div class="field"><label>${l}</label><select data-f="${k}">${opts.map(([v, t]) => `<option value="${v}" ${String(sf[k] ?? '') === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`;
      const extra = {
        scope: `<div class="grid g2">${sel('ex', 'Sàn', [['', 'Tất cả'], ['HOSE', 'HOSE'], ['HNX', 'HNX'], ['UPCOM', 'UPCoM']])}${sel('sector', 'Ngành', [['', 'Tất cả'], ...sectors.map(s => [s, s])])}</div>`,
        fund: fundOk ? '' : `<div class="small down">Cần chạy bằng Docker để có dữ liệu cơ bản.</div>`,
        tech: sel('trend', 'Xu hướng (MA)', [['', 'Bất kỳ'], ['up', 'Giá > MA20 > MA50'], ['down', 'Giá < MA20 < MA50'], ['a20', 'Giá trên MA20'], ['b20', 'Giá dưới MA20'], ['a50', 'Giá trên MA50'], ['a200', 'Giá trên MA200'], ['gx', 'MA20 vừa cắt lên MA50 (≤ 5 phiên)']]) +
          sel('macd', 'MACD', [['', 'Bất kỳ'], ['up', 'MACD > Signal'], ['dn', 'MACD < Signal'], ['cross', 'Vừa cắt lên (≤ 3 phiên)']]),
        flow: sel('obv', 'OBV 20 phiên', [['', 'Bất kỳ'], ['up', 'Tăng'], ['dn', 'Giảm']]) + sel('fstreak', 'Chuỗi khối ngoại', [['', 'Bất kỳ'], ['3', 'Mua ròng ≥ 3 phiên liên tiếp'], ['5', 'Mua ròng ≥ 5 phiên liên tiếp'], ['-3', 'Bán ròng ≥ 3 phiên liên tiếp'], ['-5', 'Bán ròng ≥ 5 phiên liên tiếp']])
      };
      main.innerHTML = `
        ${U.pageHead('Bộ lọc cổ phiếu', `Lọc trong ${M.UNIVERSE.length} mã theo dõi theo bốn nhóm tiêu chí: phạm vi, cơ bản, kỹ thuật, dòng tiền. Mã thiếu dữ liệu của một tiêu chí sẽ không thỏa tiêu chí đó.`,
          `<select id="sLoad"><option value="">Mẫu / bộ lọc đã lưu…</option><optgroup label="Mẫu học tập">${PRESETS.map((p, i) => `<option value="p${i}">${esc(p[0])}</option>`).join('')}</optgroup>${saved().length ? `<optgroup label="Đã lưu">${saved().map((p, i) => `<option value="s${i}">${esc(p.name)}</option>`).join('')}</optgroup>` : ''}</select>
           <button class="btn" id="sSave">Lưu bộ lọc</button>${saved().length ? '<button class="btn" id="sDelS">Xóa bộ lọc đã lưu…</button>' : ''}<button class="btn" id="sReset">Xóa điều kiện</button>`)}
        <div class="grid gside">
          ${U.card('Điều kiện', `<div class="stack" style="gap:12px">
            ${sel('logic', 'Kết hợp điều kiện', [['and', 'Thỏa TẤT CẢ (AND)'], ['or', 'Thỏa BẤT KỲ (OR)']])}
            ${GROUPS.map(([g, l]) => `<details class="fgrp" ${g === 'scope' || g === 'tech' || RANGES.some(([k, , gg]) => gg === g && (sf[k + '_min'] != null || sf[k + '_max'] != null)) ? 'open' : ''}><summary>${l}</summary><div class="stack" style="gap:10px">${extra[g]}${RANGES.filter(r => r[2] === g).map(rng).join('')}</div></details>`).join('')}
          </div>`)}
          ${U.card('Kết quả', '<div id="sBox"></div>', { flush: true, actions: `${U.seg('sv', VIEWS, view)}<span class="small mute2" id="sCount"></span><button class="btn sm" id="sCmp" title="So sánh các mã đã tích chọn">${U.icon('compare')} So sánh</button><select id="sWl">${LP.wl.all().map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('')}</select><button class="btn sm" id="sAdd">${U.icon('star')} Thêm vào watchlist</button><button class="btn sm" id="sCsv">${U.icon('download')} CSV</button>` })}
        </div>
        <div class="mt">${U.note('Các mẫu lọc chỉ nhằm học tập, không phải khuyến nghị mua bán. Nên luôn kèm điều kiện thanh khoản (GT TB20) để tránh mã khó khớp lệnh. Chỉ số cơ bản: số mới nhất của nguồn VNDirect và BCTC quý gần nhất; khối ngoại/tự doanh: tổng giá trị mua − bán.')}</div>`;
      let current = [];
      const read = () => { const f = {}; U.$$('[data-f]', main).forEach(e => { if (e.value !== '') f[e.dataset.f] = e.value; }); return f; };
      const run = () => {
        sf = read(); LS.set('screener', sf);
        current = applyFilter(enriched(), sf);
        $('#sCount').textContent = `${current.length} mã`;
        $('#sBox').innerHTML = U.table([{ k: 'pick', t: '', nosort: 1, f: r => `<input type="checkbox" data-pick="${r.sym}" ${picked.has(r.sym) ? 'checked' : ''} title="Chọn để so sánh">` },
          C.sym({ name: true }), { k: 'sector', t: 'Ngành', cls: () => 'muted' }, C.price(), C.pct(), ...viewCols(view)], current,
        { id: 'screen', sort: view === 'fund' ? 'mcapTy' : 'avgValTy', maxH: 'calc(100vh - 230px)', empty: 'Không có mã nào thỏa điều kiện.' });
      };
      U.$$('[data-f]', main).forEach(e => e.addEventListener(e.tagName === 'SELECT' ? 'change' : 'input', run));
      U.onSeg(main, 'sv', v => { view = v; LS.set('screenView', v); run(); });
      $('#sBox').onchange = e => { const c = e.target.closest('[data-pick]'); if (!c) return; if (c.checked) { if (picked.size >= 6) { c.checked = false; return U.toast('So sánh tối đa 6 mã', 'err'); } picked.add(c.dataset.pick); } else picked.delete(c.dataset.pick); };
      $('#sCmp').onclick = () => { const l = picked.size ? [...picked] : current.slice(0, 4).map(s => s.sym); if (!l.length) return U.toast('Chưa có mã để so sánh', 'err'); location.hash = '#/compare/' + l.join(','); };
      $('#sLoad').onchange = e => {
        const v = e.target.value; if (!v) return;
        sf = v[0] === 'p' ? { ...PRESETS[+v.slice(1)][1] } : { ...saved()[+v.slice(1)].f };
        LS.set('screener', sf); LP.pages.screener.render(main);
      };
      $('#sSave').onclick = () => { const name = prompt('Tên bộ lọc:'); if (!name) return; const l = saved(); l.push({ name, f: read() }); LS.set('screens', l); U.toast('Đã lưu bộ lọc "' + name + '"', 'ok'); LP.pages.screener.render(main); };
      const del = $('#sDelS'); if (del) del.onclick = () => { const l = saved(), n = prompt('Nhập tên bộ lọc cần xóa:\n' + l.map(x => '• ' + x.name).join('\n')); if (!n) return; const k = l.filter(x => x.name !== n); if (k.length === l.length) return U.toast('Không có bộ lọc tên "' + n + '"', 'err'); LS.set('screens', k); LP.pages.screener.render(main); };
      $('#sReset').onclick = () => { sf = {}; LS.set('screener', {}); LP.pages.screener.render(main); };
      $('#sAdd').onclick = () => { const l = LP.wl.all(), w = l.find(x => x.id === $('#sWl').value) || l[0]; let k = 0; current.forEach(s => { if (!w.items.includes(s.sym)) { w.items.push(s.sym); k++; } }); LP.wl.save(l); U.toast(`Đã thêm ${k} mã vào "${w.name}"`, 'ok'); };
      $('#sCsv').onclick = () => {
        const keys = ['sym', 'ex', 'sector', 'close', 'pct', ...RANGES.map(r => r[0]).filter(k => k !== 'close' && k !== 'pct')];
        const csv = '\ufeff' + keys.join(',') + '\n' + current.map(s => keys.map(k => typeof s[k] === 'number' ? s[k].toFixed(3) : `"${String(s[k] ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `bo-loc-${M.dayKey(M.now())}.csv`; a.click();
      };
      run();
      const off = LP.bus.on('fund', () => { if (!document.activeElement || !document.activeElement.closest('[data-f]')) run(); });
      return { update: run, destroy: off };
    }
  };

  // ================= SO SÁNH MÃ =================
  LP.pages.compare = {
    title: 'So sánh mã',
    render(main, arg) {
      let syms = [...new Set(String(arg || LS.get('compare', 'FPT,VNM,HPG')).toUpperCase().split(',').map(s => s.trim()).filter(s => /^[A-Z0-9]{3,10}$/.test(s)))].slice(0, 6);
      let per = LS.get('compareN', 120), alive = true, chart = null;
      const COLORS = ['#4B9EFF', '#E8BA54', '#20C997', '#F05D68', '#C77DFF', '#36C5F0'];
      main.innerHTML = `${U.pageHead('So sánh mã', 'Giá chuẩn hóa về 100 tại đầu kỳ (giá điều chỉnh) và các chỉ số chính đặt cạnh nhau. Tối đa 6 mã.',
        `<input id="cmpIn" value="${syms.join(', ')}" style="width:260px;text-transform:uppercase" placeholder="FPT, VNM, HPG"><button class="btn pri" id="cmpGo">So sánh</button>`)}
        ${U.card('Hiệu suất giá', '<div class="chart" id="cmpChart" style="height:340px"></div>', { actions: U.seg('cn', [[20, '1T'], [60, '3T'], [120, '6T'], [250, '1N'], [500, '2N']], per) })}
        ${U.card('Chỉ số', '<div id="cmpTbl"></div>', { flush: true, cls: 'mt' })}`;
      const go = () => { const v = $('#cmpIn').value.toUpperCase().split(/[\s,;]+/).filter(s => /^[A-Z0-9]{3,10}$/.test(s)); if (!v.length) return U.toast('Nhập ít nhất một mã', 'err'); location.hash = '#/compare/' + [...new Set(v)].slice(0, 6).join(','); };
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
        $('#cmpTbl').innerHTML = U.table([{ k: 'sym', t: 'Mã', cls: () => 'sym', sv: r => r.sym, f: r => `<i class="dot" style="background:${r.color}"></i>${r.sym}<span class="nm">${esc(r.name || '')}</span>` },
          C.price(), C.pct(), { k: 'ret', t: `% kỳ`, n: 1, cls: r => cls(r.ret), f: r => F.pct(r.ret, 1) }, nn('vol', 'Biến động %'), nn('rsi', 'RSI'),
          { k: 'avgVal', t: 'GT TB20 (tỷ)', n: 1, f: r => F.n(r.avgVal, 1) }, { k: 'mcap', t: 'Vốn hóa (tỷ)', n: 1, f: r => F.ty(r.mcap) },
          nn('pe', 'P/E'), nn('pb', 'P/B', 2), nn('roe', 'ROE %'), { k: 'npY', t: 'LNST 4Q YoY', n: 1, cls: r => cls(r.npY), f: r => F.pct(r.npY, 1) }, nn('dy', 'Cổ tức %'), nn('beta', 'Beta', 2)],
        rows, { id: 'cmp', sort: 'ret' }) + (Fd.available() ? '' : `<div class="small mute2" style="padding:8px 12px">Chỉ số cơ bản cần chạy bằng Docker.</div>`);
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
          ${U.pageHead('Watchlist', 'Nhiều danh sách theo dõi: đang nghiên cứu, đang nắm giữ, theo ngành hoặc chiến lược. Nhấn mã để mở trang phân tích.',
            `<button class="btn" id="wNew">${U.icon('plus')} Danh sách mới</button><button class="btn" id="wRen">Đổi tên</button><button class="btn" id="wDel">Xóa</button>`)}
          <div class="row" style="margin-bottom:12px">${U.seg('wl', lists.map(l => [l.id, `${esc(l.name)} <span class="mute2">${l.items.length}</span>`]), w.id)}</div>
          ${U.card(null, `<div class="row" style="padding:10px 12px;border-bottom:1px solid var(--line-2)"><input id="wAddSym" placeholder="Thêm mã, vd: SSI" style="width:160px;text-transform:uppercase"><button class="btn" id="wAdd">Thêm</button><span class="small mute2">Mã ngoài ${M.UNIVERSE.length} mã có sẵn cũng thêm được – web sẽ tự tải và theo dõi.</span></div><div id="wBox"></div>`, { flush: true })}`;
        const Fd = FD(), AL = LP.alerts;
        const rows = w.items.map(sym => {
          const s = D.snapOf(sym), b = D.bars(sym), iv = Fd.inv(sym), f5 = Fd.flowSum(iv, { n: 5 }), ev = Fd.nextEvent(sym), al = AL ? AL.forSym(sym) : null;
          const extra = { note: (w.notes || {})[sym] || '', fn5: f5 && f5.fDays ? f5.fn : null, ev, evKey: ev ? ev.ex : null, al, alKey: al ? al.active * 10 + al.unread : -1 };
          return s ? { ...s, ...extra, spark: b ? b.slice(-20).map(x => x.close) : [] } : { sym, name: 'Đang tải…', missing: true, ...extra };
        });
        $('#wBox').innerHTML = U.table([C.sym({ name: true }), C.price(), C.chg(), C.pct(), C.vol(), C.rvol(),
          { k: 'fn5', t: 'NN ròng 5P', n: 1, cls: r => cls(r.fn5), f: r => F.ok(r.fn5) ? F.sgn(r.fn5 / 1e9, 1) : '—', tip: 'Khối ngoại mua ròng 5 phiên gần nhất, tỷ đồng (nguồn VNDirect finfo)' },
          { k: 'spark', t: '20 phiên', nosort: 1, f: r => U.spark(r.spark) },
          { k: 'evKey', t: 'Sự kiện tới', f: r => r.ev ? `<span class="tip" title="${esc(r.ev.note)}">${esc(Fd.EVT_LABEL[r.ev.type] || r.ev.desc)} · ${F.day(r.ev.ex).slice(0, 5)}</span>` : '<span class="mute2">—</span>', tip: 'Sự kiện quyền gần nhất (ngày GDKHQ) trong 45 ngày tới' },
          { k: 'alKey', t: 'Cảnh báo', f: r => `<a class="albadge ${r.al && r.al.unread ? 'hot' : r.al && r.al.active ? 'on' : ''}" href="#/alerts/${r.sym}" title="${r.al ? `${r.al.active} cảnh báo đang bật · ${r.al.unread} thông báo chưa đọc${r.al.last ? ' · gần nhất: ' + esc(r.al.last) : ''}` : 'Đặt cảnh báo cho mã này'}">${U.icon('bell')}${r.al && (r.al.active || r.al.unread) ? `<span>${r.al.active}${r.al.unread ? ` · ${r.al.unread} mới` : ''}</span>` : ''}</a>` },
          { k: 'note', t: 'Ghi chú', nosort: 1, f: r => `<input data-note="${r.sym}" value="${esc(r.note)}" placeholder="Luận điểm, điều kiện theo dõi…" style="width:220px;padding:4px 8px">` },
          { k: 'x', t: '', nosort: 1, f: r => `<button class="btn sm ghost" data-rm="${r.sym}" title="Bỏ khỏi danh sách">${U.icon('x')}</button>` }], rows, { id: 'wl_' + w.id, empty: 'Danh sách trống – thêm mã ở ô phía trên.' });
        U.onSeg(main, 'wl', v => { active = v; LS.set('wlActive', v); draw(); });
        const mut = fn => { const l = LP.wl.all(), x = l.find(q => q.id === active); fn(x, l); LP.wl.save(l); };
        const add = async () => {
          const s = $('#wAddSym').value.trim().toUpperCase(); if (!/^[A-Z0-9]{3,10}$/.test(s)) return U.toast('Mã không hợp lệ', 'err');
          mut(x => { if (!x.items.includes(s)) x.items.push(s); }); draw();
          if (!D.has(s)) { try { await D.ensure(s); draw(); } catch { U.toast(`Không tải được dữ liệu ${s} – kiểm tra lại mã`, 'err'); } }
        };
        $('#wAdd').onclick = add; $('#wAddSym').onkeydown = e => { if (e.key === 'Enter') add(); };
        $('#wBox').onclick = e => { const b = e.target.closest('[data-rm]'); if (b) { mut(x => { x.items = x.items.filter(s => s !== b.dataset.rm); }); draw(); } };
        $('#wBox').onchange = e => { const i = e.target.closest('[data-note]'); if (i) mut(x => { x.notes = x.notes || {}; x.notes[i.dataset.note] = i.value; }); };
        $('#wNew').onclick = () => { const n = prompt('Tên danh sách mới:'); if (!n) return; const l = LP.wl.all(), id = 'w' + Date.now().toString(36); l.push({ id, name: n, items: [], notes: {} }); LP.wl.save(l); active = id; LS.set('wlActive', id); draw(); };
        $('#wRen').onclick = () => { const n = prompt('Tên mới:', w.name); if (n) { mut(x => { x.name = n; }); draw(); } };
        $('#wDel').onclick = () => { const l = LP.wl.all(); if (l.length < 2) return U.toast('Cần giữ ít nhất một danh sách', 'err'); if (!confirm(`Xóa danh sách "${w.name}"?`)) return; LP.wl.save(l.filter(q => q.id !== active)); active = null; draw(); };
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
    title: 'Máy tính rủi ro',
    render(main) {
      const v = Object.assign({ cap: 50000000, buy: 30000, stop: 28500, target: 33000, qty: 500, maxRisk: 2, fee: 0.15, tax: 0.1, sym: '' }, LS.get('risk', {}));
      const f = (k, l, step = 'any') => `<div class="field"><label>${l}</label><input type="number" step="${step}" data-k="${k}" value="${v[k]}"></div>`;
      main.innerHTML = `
        ${U.pageHead('Máy tính rủi ro', 'Tính khối lượng, lỗ/lãi giả định và Risk:Reward trước khi vào lệnh – bao gồm phí và thuế.')}
        <div class="grid g2">
          ${U.card('Thông số', `<div class="stack" style="gap:12px">
            <div class="field"><label>Lấy giá từ mã (tùy chọn)</label><div class="row" style="flex-wrap:nowrap"><input id="rSym" placeholder="vd: FPT" value="${esc(v.sym)}" style="text-transform:uppercase;flex:1"><button class="btn" id="rFill">Điền giá & dừng lỗ theo ATR</button></div></div>
            <div class="grid g2">${f('cap', 'Vốn (đ)', 1000000)}${f('maxRisk', 'Rủi ro tối đa / vốn (%)', 0.1)}${f('buy', 'Giá mua (đ)', 50)}${f('qty', 'Khối lượng (cp)', 100)}${f('stop', 'Giá dừng lỗ (đ)', 50)}${f('target', 'Giá mục tiêu (đ)', 50)}${f('fee', 'Phí GD mỗi chiều (%)', 0.01)}${f('tax', 'Thuế bán (%)', 0.01)}</div>
          </div>`)}
          ${U.card('Kết quả', '<div id="rOut"></div>')}
        </div>
        <div class="mt">${U.note('Công thức: giá trị mua = giá × KL; lỗ giả định = (giá mua − giá dừng lỗ) × KL; tỷ lệ rủi ro = lỗ giả định / vốn. Bản "gồm phí, thuế" cộng phí hai chiều và thuế bán. Không đảm bảo bán được tại giá dừng lỗ (trượt giá, giảm sàn liên tiếp). Gợi ý dừng lỗ theo 2×ATR chỉ mang tính minh họa.')}</div>`;
      const calc = () => {
        U.$$('[data-k]', main).forEach(i => v[i.dataset.k] = +i.value); v.sym = $('#rSym').value.trim().toUpperCase(); LS.set('risk', v);
        const fe = v.fee / 100, tx = v.tax / 100, val = v.buy * v.qty, per = v.buy - v.stop;
        const loss = per * v.qty, gain = (v.target - v.buy) * v.qty;
        const lossF = loss + val * fe + v.stop * v.qty * (fe + tx), gainF = gain - val * fe - v.target * v.qty * (fe + tx);
        const perF = lossF / v.qty, maxQty = perF > 0 ? Math.floor(v.cap * v.maxRisk / 100 / perF / 100) * 100 : 0;
        const capQty = v.buy > 0 ? Math.floor(v.cap / (v.buy * (1 + fe)) / 100) * 100 : 0;
        const riskPct = lossF / v.cap * 100, ok = riskPct <= v.maxRisk + 1e-9, rr = loss > 0 ? gain / loss : null, rrF = lossF > 0 ? gainF / lossF : null;
        const be = v.buy * (1 + fe) / (1 - fe - tx), winNeed = rrF > 0 ? 100 / (1 + rrF) : null;
        const errs = []; if (v.stop >= v.buy) errs.push('Giá dừng lỗ phải thấp hơn giá mua.'); if (val * (1 + fe) > v.cap) errs.push('Giá trị mua vượt vốn.'); if (v.qty % 100) errs.push('Khối lượng nên là bội số của 100 (lô chẵn).');
        $('#rOut').innerHTML = `
          <div class="kpis" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:14px">
            <div class="kpi"><div class="l">Rủi ro trên vốn</div><div class="v ${ok ? 'up' : 'down'}">${F.n(loss / v.cap * 100, 2)}%</div><div class="s mute2">gồm phí, thuế ${F.n(riskPct, 2)}% · giới hạn ${F.n(v.maxRisk, 1)}%</div></div>
            <div class="kpi"><div class="l">Risk : Reward</div><div class="v">1 : ${F.n(rr)}</div><div class="s mute2">gồm phí, thuế 1 : ${F.n(rrF)}</div></div>
            <div class="kpi"><div class="l">KL tối đa theo rủi ro</div><div class="v">${F.v(Math.min(maxQty, capQty))}</div><div class="s mute2">theo vốn: ${F.v(capQty)}</div></div>
          </div>
          <div class="kv">
            <span>Giá trị mua</span><span>${F.vnd(val)} <span class="mute2">(${F.n(val / v.cap * 100, 1)}% vốn)</span></span>
            <span>Lỗ giả định / lãi giả định</span><span><span class="down">${F.vnd(loss)}</span> / <span class="up">${F.vnd(gain)}</span></span>
            <span>Gồm phí, thuế</span><span><span class="down">${F.vnd(lossF)}</span> / <span class="up">${F.vnd(gainF)}</span></span>
            <span class="tip" title="Giá bán tối thiểu để không lỗ sau phí mua, phí bán và thuế">Giá hòa vốn</span><span>${F.vnd(be)}</span>
            <span class="tip" title="Với R:R này, tỷ lệ thắng tối thiểu để kỳ vọng không âm = 1 / (1 + R:R)">Tỷ lệ thắng tối thiểu cần</span><span>${winNeed != null ? F.n(winNeed, 1) + '%' : '—'}</span>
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
          calc(); U.toast(`${s}: giá ${F.vnd(px)}, ATR14 ≈ ${F.vnd(atr)} → dừng lỗ 2×ATR, mục tiêu 4×ATR (minh họa)`, 'ok');
        } catch { U.toast('Không tải được dữ liệu mã ' + s, 'err'); }
      };
      calc();
      return {};
    }
  };

  // ================= SAO LƯU =================
  LP.pages.backup = {
    title: 'Sao lưu',
    render(main) {
      const S = LP.store;
      const draw = () => {
        const p = LS.get('paper', { accounts: [] }), wl = LP.wl.all(), last = LS.get('lastBackup', null), st = D.status();
        const n = S.pending(), mk = S.health && S.health.market;
        const where = S.mode === 'server'
          ? `<div class="row" style="margin-bottom:12px"><span class="badge ok">PostgreSQL · Docker</span>${n ? `<span class="badge warn">chờ đồng bộ ${n}</span>` : '<span class="badge info">đã đồng bộ</span>'}</div>
             <div class="kv"><span>Số mục dữ liệu</span><span>${S.userKeys().length}</span><span>Đồng bộ gần nhất</span><span>${F.time(S.lastSync)}</span>${S.error ? `<span>Lỗi gần nhất</span><span class="down">${esc(S.error)}</span>` : ''}</div>
             <div class="mt">${U.note('Database tự sao lưu ra thư mục <b>backups</b> mỗi lần khởi động và mỗi 24 giờ, giữ 30 ngày. Mỗi lần sửa, bản cũ được giữ lại trong lịch sử của database (50 bản gần nhất).', 'info')}</div>
             <button class="btn block mt" id="bkSync">${U.icon('refresh')} Đồng bộ ngay</button>`
          : `<div class="row" style="margin-bottom:12px"><span class="badge warn">${S.mode === 'degraded' ? 'Database chưa sẵn sàng' : 'Chỉ trong trình duyệt'}</span></div>
             ${U.note(S.mode === 'degraded' ? 'Server đang chạy nhưng database chưa sẵn sàng. Dữ liệu tạm giữ trong trình duyệt và sẽ tự đẩy lên khi database chạy.'
    : location.protocol === 'file:' ? 'Bạn đang mở trực tiếp file index.html nên dữ liệu chỉ nằm trong trình duyệt này. Mở Life Planner bằng <b>BAT_DAU.cmd</b> (Docker) để lưu vào database.'
    : 'Web đang chạy tạm vì Docker chưa chạy được. Dữ liệu giữ trong trình duyệt và <b>tự đẩy lên database</b> ở lần đầu chạy được Docker (cùng địa chỉ web). Nên tải file sao lưu .json trong lúc chờ.')}`;
        main.innerHTML = `
          ${U.pageHead('Sao lưu / khôi phục', 'Dữ liệu cá nhân: watchlist, bộ lọc, tài khoản ảo, nhật ký lệnh. Số liệu thị trường luôn tải lại từ nguồn nên không cần sao lưu.')}
          <div class="grid g2">
            ${U.card('Nơi lưu dữ liệu', where)}
            ${U.card('Xuất file sao lưu', `<div class="kv"><span>Watchlist</span><span>${wl.length} danh sách</span><span>Tài khoản ảo</span><span>${p.accounts.length}</span><span>Lệnh giả lập</span><span>${LP.sum(p.accounts, a => a.orders.length)}</span><span>Lần xuất file gần nhất</span><span>${last ? F.dt(last / 1000) : '<span class="ref">chưa có</span>'}</span></div>
              <button class="btn pri block mt" id="bkExp">${U.icon('download')} Tải file sao lưu (.json)</button>
              <div class="small mute2 mt-s">Dùng để cất ra ngoài (Google Drive, USB) hoặc chuyển sang máy khác.</div>`)}
            ${U.card('Khôi phục từ file', `<label class="btn block" for="bkFile">${U.icon('plus')} Chọn file sao lưu (.json)…</label><input type="file" id="bkFile" accept=".json,application/json" hidden>
              <div class="mt-s">${U.note('Khôi phục sẽ <b>thay thế</b> toàn bộ dữ liệu cá nhân hiện tại' + (S.mode === 'server' ? ' trong database. Bản đang có được cất vào lịch sử của database.' : ' trong trình duyệt này.'))}</div>`)}
            ${U.card('Bộ nhớ đệm thị trường', `<div class="kv"><span>Lần cập nhật giá</span><span>${F.time(st.lastSync)}</span><span>Request / lỗi / thử lại</span><span>${st.net.req} / ${st.net.fail} / ${st.net.retry}</span><span>Mã lỗi tải</span><span>${st.errors.length}</span>${mk ? `<span>Cache server (trúng / tải mới)</span><span>${mk.hit} / ${mk.miss}</span>` : ''}</div>
              <button class="btn block mt" id="bkClear">Xóa bộ nhớ đệm & tải lại toàn bộ</button>`)}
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
            if (j.app !== 'life-planner-investment' || !j.data) throw new Error('File không phải bản sao lưu của web này.');
            if (!confirm(`Khôi phục bản sao lưu ngày ${String(j.exportedAt || '').slice(0, 10)}? Dữ liệu cá nhân hiện tại sẽ bị thay thế.`)) return;
            await S.replaceAll(j.data);
            U.toast('Đã khôi phục dữ liệu', 'ok'); draw();
          } catch (err) { U.toast('Lỗi: ' + err.message, 'err'); }
        };
        const sb = $('#bkSync');
        if (sb) sb.onclick = async () => {
          sb.disabled = true;
          try { await S.pull(); await S.push(); U.toast(S.error ? 'Đồng bộ lỗi: ' + S.error : 'Đã đồng bộ với database', S.error ? 'err' : 'ok'); }
          catch (err) { U.toast('Không kết nối được database: ' + err.message, 'err'); }
          draw();
        };
        $('#bkClear').onclick = async () => { if (!confirm('Xóa bộ nhớ đệm dữ liệu thị trường và tải lại toàn bộ? (Không ảnh hưởng dữ liệu cá nhân)')) return; await D.clearCache(); location.reload(); };
      };
      draw();
      const off = LP.bus.on('store', () => { if (!document.activeElement || document.activeElement.tagName !== 'INPUT') draw(); });
      return { destroy: off };
    }
  };
})();
