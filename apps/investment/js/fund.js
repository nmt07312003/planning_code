/* Dữ liệu cơ bản (BCTC, chỉ số), khối ngoại/tự doanh, sự kiện quyền.
   Nguồn VNDirect finfo không cho trình duyệt gọi thẳng → lấy qua server Docker (/api/fund, /api/flow, /api/events).
   Mọi phép tính tự làm (TTM, tăng trưởng, ROE…) nằm ở đây để đối chiếu được với số của nguồn. */
(function () {
  const LP = window.LP, M = LP.mkt;
  const mem = new Map();
  const available = () => LP.store.mode === 'server' || LP.store.mode === 'degraded';
  function get(url, ttl) {
    const c = mem.get(url), now = Date.now();
    if (c && c.exp > now) return c.p;
    const p = fetch(url, { cache: 'no-store' }).then(async r => {
      if (!r.ok) { let m = 'HTTP ' + r.status; try { m = (await r.json()).error || m; } catch { } throw new Error(m); }
      return r.json();
    });
    mem.set(url, { p, exp: now + ttl });
    p.catch(() => { if (mem.get(url) && mem.get(url).p === p) mem.delete(url); });
    return p;
  }
  const today = () => M.dayKey(M.now());
  const codesOf = list => [...new Set(list.map(s => String(s).toUpperCase()))].filter(s => /^[A-Z0-9]{1,10}$/.test(s)).sort();
  const universe = () => codesOf([...M.UNIVERSE.map(m => m.sym), ...LP.data.tracked()]);

  // ---------- Truy vấn ----------
  const ratios = (codes = universe()) => get(`api/fund/ratios?codes=${codesOf(codes).join(',')}`, 30 * 60e3).then(j => j.items);
  const statements = (code, type = 'Q') => get(`api/fund/statements?codes=${code}&type=${type}&years=${type === 'Y' ? 9 : 5}`, 60 * 60e3).then(j => j.items[code] || null);
  const coreAll = (codes = universe()) => get(`api/fund/statements?codes=${codesOf(codes).join(',')}&type=Q&set=core&years=3`, 60 * 60e3).then(j => j.items);
  function investors(codes, from, to) {
    const t = to || today(), live = t >= today();
    return get(`api/flow/investors?codes=${codesOf(codes).join(',')}&from=${from}&to=${t}`, live ? 2 * 60e3 : 6 * 3600e3).then(j => j.items);
  }
  const market = dates => get(`api/flow/market?dates=${dates.join(',')}`, dates[dates.length - 1] >= today() ? 2 * 60e3 : 6 * 3600e3).then(j => j.days);
  // Tối đa 30 ngày mỗi lần gọi → chia nhóm; tối đa 60 phiên để không dội nguồn
  async function marketRange(days) {
    const ds = days.slice(-60), out = [];
    for (let i = 0; i < ds.length; i += 30) out.push(market(ds.slice(i, i + 30)));
    return (await Promise.all(out)).flat();
  }
  // N phiên gần nhất theo nến VN-Index; thêm hôm nay nếu đang trong phiên mà nến ngày chưa có
  function tradingDays(n) {
    const ds = (LP.data.bars('VNINDEX') || []).map(b => M.dayKey(b.time)), t = today();
    if (ds.length && ds[ds.length - 1] < t && M.isTradingDay(t) && M.sessionStatus().live) ds.push(t);
    return ds.slice(-n);
  }
  const events = (codes, from, to) => get(`api/events?codes=${codesOf(codes).join(',')}&from=${from}&to=${to}`, 3 * 3600e3).then(j => j.items);

  // ---------- Bộ nhớ dùng chung cho các trang (tải nền, phát sự kiện 'fund' khi có) ----------
  const S = { ratios: {}, core: {}, inv: {}, invFrom: null, evts: [], at: {}, err: {}, loading: null, v: 0 };
  async function load(force) {
    if (!available()) return;
    if (S.loading) return S.loading;
    const t = Date.now(), live = M.sessionStatus().live, codes = universe();
    const due = (k, ms) => force || !S.at[k] || t - S.at[k] > ms;
    const jobs = [];
    const run = (k, fn) => jobs.push(fn().then(v => { S[k] = v; S.at[k] = Date.now(); delete S.err[k]; }).catch(e => { S.err[k] = e.message; }));
    if (due('ratios', 30 * 60e3)) run('ratios', () => ratios(codes));
    if (due('core', 60 * 60e3)) run('core', () => coreAll(codes));
    if (due('inv', live ? 3 * 60e3 : 20 * 60e3)) { S.invFrom = M.addDays(today(), -120); run('inv', () => investors(codes, S.invFrom)); }
    if (due('evts', 3 * 3600e3)) run('evts', () => events(codes, M.addDays(today(), -7), M.addDays(today(), 45)));
    if (!jobs.length) return;
    S.loading = Promise.all(jobs).then(() => { S.v++; LP.bus.emit('fund'); }).finally(() => { S.loading = null; });
    return S.loading;
  }

  // ---------- Tính toán ----------
  const ok = x => typeof x === 'number' && Number.isFinite(x);
  const monthsBetween = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); };
  // Tổng 4 quý liền nhau kết thúc ở vị trí end (bỏ qua nếu thiếu quý)
  function sum4(per, key, end) {
    if (end < 3) return null; let s = 0;
    for (let i = end - 3; i <= end; i++) { const v = per[i].v[key]; if (!ok(v)) return null; if (i > end - 3 && monthsBetween(per[i - 1].fd, per[i].fd) !== 3) return null; s += v; }
    return s;
  }
  const avgN = (per, key, end, n = 5) => { const a = []; for (let i = Math.max(0, end - n + 1); i <= end; i++) if (ok(per[i].v[key])) a.push(per[i].v[key]); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; };
  // Tăng trưởng so với kỳ gốc; gốc âm → dùng |gốc| để dấu phản ánh đúng chiều cải thiện
  const pct = (a, b) => ok(a) && ok(b) && b !== 0 ? (a - b) / Math.abs(b) * 100 : null;
  const div = (a, b) => ok(a) && ok(b) && b !== 0 ? a / b : null;
  const debt = v => ok(v.stDebt) || ok(v.ltDebt) ? (v.stDebt || 0) + (v.ltDebt || 0) : null;

  // Chỉ tiêu tổng hợp từ BCTC quý (TTM = 4 quý gần nhất)
  function metrics(st, r = {}, priceK = null) {
    if (!st || !st.periods || !st.periods.length) return null;
    const per = st.periods, n = per.length - 1, L = per[n].v, bank = st.form === 'BANK';
    const t = k => sum4(per, k, n), tp = k => sum4(per, k, n - 4);
    const revT = t('rev'), npT = t('np'), gpT = t('gp');
    const o = {
      form: st.form, fd: per[n].fd, pub: per[n].pub, n: per.length,
      revT, npT, gpT, revY: pct(revT, tp('rev')), npY: pct(npT, tp('np')),
      revQY: n >= 4 ? pct(L.rev, per[n - 4].v.rev) : null, npQY: n >= 4 ? pct(L.np, per[n - 4].v.np) : null,
      revQQ: n >= 1 ? pct(L.rev, per[n - 1].v.rev) : null, npQQ: n >= 1 ? pct(L.np, per[n - 1].v.np) : null,
      gm: bank ? null : div(gpT, revT), nm: div(npT, revT),
      roe: div(npT, avgN(per, 'equity', n)), roa: div(npT, avgN(per, 'assets', n)),
      equity: L.equity, assets: L.assets, debt: bank ? null : debt(L), cash: L.cash,
      de: bank ? null : div(debt(L), L.equity), le: div(L.liab, L.equity),
      cfoT: t('cfo'), capexT: t('capex'), fcfT: ok(t('cfo')) && ok(t('capex')) ? t('cfo') + t('capex') : null,
      ldr: bank ? div(L.loans, L.deposits) : null
    };
    if (!bank && ok(t('pbt'))) { const e = t('pbt') + (t('intExp') || 0) + (t('dep') || 0); o.ebitdaT = e; }
    if (ok(r.shares) && r.shares > 0 && ok(npT)) o.epsT = npT / r.shares;
    if (ok(priceK) && ok(o.epsT) && o.epsT > 0) o.peCalc = priceK * 1000 / o.epsT;
    if (ok(priceK) && ok(r.shares) && ok(L.equity) && L.equity > 0) o.pbCalc = priceK * 1000 * r.shares / L.equity;
    if (ok(o.ebitdaT) && o.ebitdaT > 0 && ok(r.mcap)) o.evEbitda = (r.mcap + (o.debt || 0) - (o.cash || 0)) / o.ebitdaT;
    return o;
  }
  // Tổng mua/bán/ròng trong N phiên gần nhất (hoặc khoảng ngày)
  function flowSum(rows, { n, from, to } = {}) {
    if (!rows || !rows.length) return null;
    let r = rows; if (from || to) r = r.filter(x => (!from || x.d >= from) && (!to || x.d <= to)); else if (n) r = r.slice(-n);
    const s = { fb: 0, fs: 0, fn: 0, pb: 0, ps: 0, pn: 0, days: r.length, fDays: 0, pDays: 0 };
    for (const x of r) {
      if (ok(x.fn)) { s.fb += x.fb || 0; s.fs += x.fs || 0; s.fn += x.fn; s.fDays++; }
      if (ok(x.pn)) { s.pb += x.pb || 0; s.ps += x.ps || 0; s.pn += x.pn; s.pDays++; }
    }
    return s;
  }
  // Số phiên mua/bán ròng liên tiếp gần nhất (dương: mua, âm: bán)
  function streak(rows, key = 'fn') {
    if (!rows) return 0; let k = 0, sg = 0;
    for (let i = rows.length - 1; i >= 0; i--) { const v = rows[i][key]; if (!ok(v) || v === 0) break; const s = Math.sign(v); if (!sg) sg = s; if (s !== sg) break; k++; }
    return k * sg;
  }
  const EVT_LABEL = { DIVIDEND: 'Cash dividend', STOCKDIV: 'Stock dividend', KINDDIV: 'Dividend in kind', ISSUE: 'Additional share issue', RIGHT: 'Rights offering', meetingRight: 'Shareholder meeting record date', MEETING: 'Shareholder meeting', POLL: 'Shareholder vote', BONUS: 'Bonus shares' };
  const nextEvent = sym => S.evts.filter(e => e.code === sym && e.ex && e.ex >= today()).sort((a, b) => a.ex < b.ex ? -1 : 1)[0] || null;

  // News headlines (VNDirect finfo feed); no codes = latest market-wide company news
  const news = (codes, limit = 50) => get(`api/news?limit=${limit}${codes && codes.length ? '&codes=' + codesOf(codes).join(',') : ''}`, 10 * 60e3).then(j => j.items);

  LP.fund = {
    available, load, ratios, statements, coreAll, investors, market, marketRange, tradingDays, events, news,
    metrics, flowSum, streak, sum4, nextEvent, EVT_LABEL,
    state: S, ratio: sym => S.ratios[sym] || null, core: sym => S.core[sym] || null, inv: sym => S.inv[sym] || null,
    version: () => S.v
  };
})();
