/* Lớp dữ liệu thị trường.
   - Mạng: giới hạn số request đồng thời toàn cục, gộp request trùng URL, timeout, thử lại có backoff.
   - Bộ nhớ đệm IndexedDB: mở web là có dữ liệu ngay, sau đó chỉ tải phần mới (incremental).
   - Phát hiện giá điều chỉnh (cổ tức, chia tách) → tự tải lại toàn bộ lịch sử của mã đó.
   - Chuẩn hóa & kiểm tra dữ liệu: bỏ nến lỗi, sắp xếp, khử trùng lặp. */
(function () {
  const LP = window.LP, M = LP.mkt, DAY = M.DAY;
  // Chạy bằng Docker: gọi qua server (có cache, gộp request, không phụ thuộc CORS); mở file trực tiếp: gọi thẳng nguồn
  const DIRECT = 'https://dchart-api.vndirect.com.vn/dchart/history';
  const src = () => LP.store && LP.store.mode !== 'local' ? '/api/market/history' : DIRECT;
  const SRC_NAME = 'VNDirect (API biểu đồ công khai)';
  const UNI = new Map(M.UNIVERSE.map(m => [m.sym, m]));
  const IDX = new Map(M.INDICES.map(m => [m.sym, m]));

  // ================= Mạng =================
  const net = { active: 0, max: 6, queue: [], inflight: new Map(), stats: { req: 0, fail: 0, retry: 0, lastError: null } };
  const acquire = () => net.active < net.max ? (net.active++, Promise.resolve()) : new Promise(r => net.queue.push(r));
  const release = () => { const next = net.queue.shift(); if (next) next(); else net.active--; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function getJSON(url, { timeout = 15000, retries = 2 } = {}) {
    if (net.inflight.has(url)) return net.inflight.get(url);
    const p = (async () => {
      await acquire();
      try {
        for (let i = 0; ; i++) {
          const ctrl = new AbortController(), tm = setTimeout(() => ctrl.abort(), timeout);
          try {
            net.stats.req++;
            const r = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
            if (!r.ok) { const e = new Error('HTTP ' + r.status); e.retry = r.status === 429 || r.status >= 500; throw e; }
            return await r.json();
          } catch (e) {
            const retriable = e.name === 'AbortError' || e.retry || e instanceof TypeError;
            if (i >= retries || !retriable) { net.stats.fail++; net.stats.lastError = e.message; throw e; }
            net.stats.retry++; await sleep(500 * 2 ** i + Math.random() * 250);
          } finally { clearTimeout(tm); }
        }
      } finally { release(); }
    })();
    net.inflight.set(url, p);
    p.then(() => net.inflight.delete(url), () => net.inflight.delete(url));
    return p;
  }

  function toBars(j) {
    if (!j || j.s !== 'ok' || !Array.isArray(j.t)) return [];
    const out = [];
    for (let i = 0; i < j.t.length; i++) {
      const b = { time: +j.t[i], open: +j.o[i], high: +j.h[i], low: +j.l[i], close: +j.c[i], volume: Math.max(0, +j.v[i] || 0) };
      if (![b.time, b.open, b.high, b.low, b.close].every(Number.isFinite) || b.close <= 0 || b.open <= 0) continue;
      b.high = Math.max(b.high, b.open, b.close); b.low = Math.min(b.low, b.open, b.close);
      out.push(b);
    }
    out.sort((a, b) => a.time - b.time);
    return out.filter((b, i) => i === out.length - 1 || b.time !== out[i + 1].time);
  }
  async function fetchBars(sym, res, from, to) {
    // làm tròn theo phút để các request giống nhau trùng URL → dùng chung cache
    const q = `?resolution=${res}&symbol=${encodeURIComponent(sym)}&from=${Math.floor(from / 60) * 60}&to=${Math.ceil(to / 60) * 60}`;
    const s = src();
    if (s === DIRECT) return toBars(await getJSON(DIRECT + q));
    try { return toBars(await getJSON(s + q)); }
    catch (e) {
      // proxy trong Docker lỗi → lấy thẳng từ nguồn (trừ khi tham số sai hoặc nguồn đang giới hạn tốc độ)
      if (/HTTP (400|429)/.test(e.message)) throw e;
      net.stats.proxyFallback = (net.stats.proxyFallback || 0) + 1;
      return toBars(await getJSON(DIRECT + q, { retries: 1 }));
    }
  }
  function merge(old, fresh) {
    if (!old || !old.length) return fresh.slice();
    if (!fresh || !fresh.length) return old;
    const t0 = fresh[0].time; let i = old.length;
    while (i > 0 && old[i - 1].time >= t0) i--;
    return old.slice(0, i).concat(fresh);
  }
  // Nến cũ trong vùng chồng lấn bị đổi giá → nguồn đã điều chỉnh lịch sử (cổ tức/chia tách)
  function adjustedSince(old, fresh) {
    const m = new Map(); for (let i = 0; i < old.length - 1; i++) m.set(old[i].time, old[i].close);
    return fresh.some(b => m.has(b.time) && Math.abs(m.get(b.time) / b.close - 1) > 0.002);
  }

  // ================= IndexedDB =================
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(res => {
      try {
        const r = indexedDB.open('lp-market', 1);
        r.onupgradeneeded = () => { r.result.createObjectStore('daily', { keyPath: 'sym' }); r.result.createObjectStore('kv', { keyPath: 'k' }); };
        r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
      } catch { res(null); }
    });
    return dbp;
  }
  async function idbAll(store) {
    const d = await db(); if (!d) return [];
    return new Promise(res => { try { const q = d.transaction(store).objectStore(store).getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]); } catch { res([]); } });
  }
  async function idbPut(store, recs) {
    const d = await db(); if (!d || !recs.length) return false;
    return new Promise(res => { try { const tx = d.transaction(store, 'readwrite'), os = tx.objectStore(store); recs.forEach(r => os.put(r)); tx.oncomplete = () => res(true); tx.onerror = () => res(false); } catch { res(false); } });
  }
  async function idbClear() {
    const d = await db(); if (!d) return;
    await new Promise(res => { try { const tx = d.transaction(['daily', 'kv'], 'readwrite'); tx.objectStore('daily').clear(); tx.objectStore('kv').clear(); tx.oncomplete = res; tx.onerror = res; } catch { res(); } });
  }

  // ================= Kho dữ liệu =================
  const S = { daily: new Map(), long: new Map(), intra: new Map(), upRef: new Map(), dirty: new Set(), upDirty: false, errors: new Set(),
    lastSync: null, fromCache: false, syncing: null, version: 0, snapMemo: { v: -1, map: new Map() } };

  const extra = () => LP.LS.get('tracked', []);
  function track(sym) {
    sym = String(sym).toUpperCase();
    if (UNI.has(sym) || IDX.has(sym)) return;
    const e = extra(); if (!e.includes(sym)) { e.push(sym); LP.LS.set('tracked', e); }
  }
  const trackedSyms = () => [...M.UNIVERSE.map(m => m.sym), ...extra().filter(s => !UNI.has(s))];
  function metaOf(sym) {
    if (UNI.has(sym)) return UNI.get(sym);
    if (IDX.has(sym)) return { ...IDX.get(sym), ex: 'INDEX', sector: 'Chỉ số' };
    const ov = LP.LS.get('exOverride', {});
    return { sym, ex: ov[sym] || 'HOSE', sector: 'Khác', name: sym, custom: true, exGuess: !ov[sym] };
  }
  function setExchange(sym, ex) { const ov = LP.LS.get('exOverride', {}); ov[sym] = ex; LP.LS.set('exOverride', ov); S.version++; }

  const KEEP = 520; // ~2 năm phiên: đủ cho MA200, 52 tuần
  async function syncDaily(sym, full = false) {
    const t = M.now(), rec = S.daily.get(sym);
    let bars;
    if (full || !rec || !rec.bars.length) bars = await fetchBars(sym, 'D', t - DAY * 760, t + DAY);
    else {
      const fresh = await fetchBars(sym, 'D', rec.bars[rec.bars.length - 1].time - DAY * 6, t + DAY);
      if (adjustedSince(rec.bars, fresh)) { S.long.delete(sym); return syncDaily(sym, true); }
      bars = merge(rec.bars, fresh);
    }
    if (!bars.length) throw new Error('Không có dữ liệu ' + sym);
    S.daily.set(sym, { sym, bars: bars.slice(-KEEP), syncedAt: t });
    S.dirty.add(sym); S.errors.delete(sym);
    return bars;
  }

  // Phiên thị trường đang hiển thị: theo VN-Index (nếu nguồn chưa có phiên hôm nay → phiên gần nhất có dữ liệu)
  function marketDay() {
    const v = S.daily.get('VNINDEX'), sd = M.sessionDay();
    if (!v || !v.bars.length) return sd;
    const ld = M.dayKey(v.bars[v.bars.length - 1].time);
    return ld < sd ? ld : sd;
  }
  function refDayOf(bars, sd) {
    const n = bars.length; if (!n) return null;
    const ld = M.dayKey(bars[n - 1].time);
    return ld >= sd ? (n > 1 ? M.dayKey(bars[n - 2].time) : null) : ld;
  }

  // ---- Nến phút theo ngày (ngày đã xong thì cache vĩnh viễn trong phiên làm việc) ----
  async function intradayDay(sym, res, day) {
    const k = `${sym}|${res}|${day}`, c = S.intra.get(k), t = M.now();
    const complete = t > M.vnSec(day, 15, 10);
    if (c && ((complete && c.complete) || t - c.at < 25)) return c.bars;
    const bars = await fetchBars(sym, res, M.vnSec(day, 8, 30), M.vnSec(day, 15, 30));
    S.intra.set(k, { bars, at: t, complete });
    return bars;
  }
  async function intraday(sym, res, days) {
    const k = `${sym}|${res}|r${days}`, c = S.intra.get(k), t = M.now();
    if (c && t - c.at < 25) return c.bars;
    const bars = await fetchBars(sym, res, t - DAY * days, t + 60);
    S.intra.set(k, { bars, at: t });
    return bars;
  }

  // ---- Tham chiếu UPCoM = bình quân gia quyền giá khớp lệnh liên tục của phiên trước ----
  async function loadUpRef(sym, day) {
    if (!day) return null;
    const k = sym + '|' + day; if (S.upRef.has(k)) return S.upRef.get(k);
    const bars = await intradayDay(sym, '1', day);
    let pv = 0, v = 0; for (const b of bars) { pv += b.close * b.volume; v += b.volume; }
    const r = v > 0 ? M.roundTick(pv / v, 'UPCOM') : null;
    if (r && M.now() > M.vnSec(day, 15, 10)) { S.upRef.set(k, r); S.upDirty = true; }
    return r;
  }
  const upRef = (sym, day) => S.upRef.get(sym + '|' + day) || null;
  async function ensureUpRef(sym, bars) {
    if (metaOf(sym).ex !== 'UPCOM' || !bars || !bars.length) return null;
    return loadUpRef(sym, refDayOf(bars, marketDay()));
  }

  // ---- Lịch sử dài cho biểu đồ (6 năm), ghép phần mới nhất từ kho ngày ----
  async function history(sym) {
    const t = M.now(); let c = S.long.get(sym);
    if (!c || t - c.at > 1800) { c = { bars: await fetchBars(sym, 'D', t - DAY * 365 * 6, t + DAY), at: t }; S.long.set(sym, c); }
    const d = S.daily.get(sym);
    return d && d.syncedAt > c.at ? merge(c.bars, d.bars.slice(-10)) : c.bars;
  }
  // Làm mới vài phiên gần nhất cho một mã (dùng khi xem mã ngoài danh sách theo dõi)
  async function recent(sym) { const t = M.now(); return fetchBars(sym, 'D', t - DAY * 8, t + DAY); }

  // ---- Ảnh chụp giá ----
  function snapOf(sym, bars) {
    const meta = metaOf(sym), own = !bars;
    bars = bars || S.daily.get(sym)?.bars;
    if (!bars || !bars.length) return null;
    if (own && S.snapMemo.v === S.version && S.snapMemo.map.has(sym)) return S.snapMemo.map.get(sym);
    const sd = marketDay(), o = { sessionDay: sd };
    if (meta.ex === 'UPCOM') { const r = upRef(sym, refDayOf(bars, sd)); if (r) o.refOverride = r; }
    const s = M.snapshot(meta, bars, o);
    if (own) { if (S.snapMemo.v !== S.version) S.snapMemo = { v: S.version, map: new Map() }; S.snapMemo.map.set(sym, s); }
    return s;
  }
  const snaps = () => M.UNIVERSE.map(m => snapOf(m.sym)).filter(Boolean);
  const indexSnap = sym => snapOf(sym);

  // ---- Đồng bộ ----
  async function persist() {
    const recs = [...S.dirty].map(s => S.daily.get(s)).filter(Boolean); S.dirty.clear();
    await idbPut('daily', recs);
    if (S.upDirty) { S.upDirty = false; await idbPut('kv', [{ k: 'upRef', v: [...S.upRef.entries()].slice(-500) }]); }
  }
  function syncAll({ full = false, onProgress } = {}) {
    if (S.syncing) return S.syncing;
    const syms = [...M.INDICES.map(i => i.sym), ...trackedSyms()];
    let done = 0;
    S.syncing = (async () => {
      await Promise.all(syms.map(s => syncDaily(s, full).catch(() => { S.errors.add(s); }).finally(() => onProgress && onProgress(++done, syms.length))));
      const v = S.daily.get('VNINDEX'); if (v) M.setCalendar(v.bars, v.syncedAt);
      const sd = marketDay();
      await Promise.all(trackedSyms().filter(s => metaOf(s).ex === 'UPCOM').map(s => {
        const b = S.daily.get(s)?.bars; return b ? loadUpRef(s, refDayOf(b, sd)).catch(() => null) : null;
      }));
      S.lastSync = new Date(); S.fromCache = false; S.version++;
      await persist();
      LP.bus.emit('data');
    })().finally(() => { S.syncing = null; });
    return S.syncing;
  }
  // Đảm bảo có dữ liệu ngày cho một mã bất kỳ (mã ngoài danh sách: tải và theo dõi)
  async function ensure(sym, { trackIt = true } = {}) {
    sym = String(sym).toUpperCase();
    if (!S.daily.has(sym)) {
      await syncDaily(sym);
      if (trackIt) track(sym);
      S.version++; persist();
    }
    const bars = S.daily.get(sym).bars;
    await ensureUpRef(sym, bars).catch(() => null);
    return bars;
  }
  async function loadCache() {
    const recs = await idbAll('daily');
    recs.forEach(r => { if (r && r.sym && Array.isArray(r.bars) && r.bars.length) S.daily.set(r.sym, r); });
    const kv = await idbAll('kv'); const u = kv.find(x => x.k === 'upRef'); if (u && Array.isArray(u.v)) u.v.forEach(([k, v]) => S.upRef.set(k, v));
    const v = S.daily.get('VNINDEX'); if (v) M.setCalendar(v.bars, v.syncedAt);
    S.fromCache = S.daily.size > 0;
    if (S.fromCache) { S.lastSync = new Date(Math.max(...[...S.daily.values()].map(r => r.syncedAt)) * 1000); S.version++; }
    return S.daily.size;
  }
  async function clearCache() { await idbClear(); S.daily.clear(); S.long.clear(); S.intra.clear(); S.upRef.clear(); S.version++; }

  function status() {
    const v = S.daily.get('VNINDEX'), lastDay = v && v.bars.length ? M.dayKey(v.bars[v.bars.length - 1].time) : null;
    const expected = M.sessionDay(), t = M.now();
    return {
      lastSync: S.lastSync, syncing: !!S.syncing, fromCache: S.fromCache, errors: [...S.errors],
      stale: !!lastDay && lastDay < expected && t > M.vnSec(expected, 9, 20), lastDay, expected,
      session: M.sessionStatus(t), net: { ...net.stats, active: net.active, queued: net.queue.length }
    };
  }

  LP.data = {
    SRC_NAME, fetchBars, merge, loadCache, clearCache, syncAll, ensure, track, tracked: trackedSyms, metaOf, setExchange,
    bars: sym => S.daily.get(sym)?.bars || null, has: sym => S.daily.has(sym),
    snapOf, snaps, indexSnap, history, recent, intraday, intradayDay, loadUpRef, ensureUpRef, upRef, refDayOf,
    marketDay, status, version: () => S.version
  };
})();
