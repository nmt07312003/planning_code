/* Lõi: namespace LP, event bus, lưu trữ cục bộ, định dạng số/ngày. Không phụ thuộc DOM. */
(function () {
  const LP = (window.LP = window.LP || {});
  LP.pages = {};

  // ---------- Event bus ----------
  const handlers = {};
  LP.bus = {
    on(ev, fn) { (handlers[ev] = handlers[ev] || new Set()).add(fn); return () => handlers[ev].delete(fn); },
    emit(ev, data) { (handlers[ev] || []).forEach(fn => { try { fn(data); } catch (e) { console.error(e); } }); }
  };

  // ---------- Lưu trữ cục bộ (dữ liệu cá nhân) ----------
  LP.LS = {
    get(k, d) { try { const v = localStorage.getItem('lp_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) {
      try {
        const s = JSON.stringify(v);
        if (localStorage.getItem('lp_' + k) === s) return true; // không đổi → không cần đồng bộ
        localStorage.setItem('lp_' + k, s); LP.store.touch(k); return true;
      } catch (e) { console.warn('Could not save', k, e); return false; }
    }
  };

  // ---------- Đồng bộ dữ liệu cá nhân với database (khi chạy bằng Docker) ----------
  /* Bộ nhớ trình duyệt là bản làm việc: đọc/ghi tức thì, các tab dùng chung.
     Database (PostgreSQL) là bản gốc lâu dài. Mỗi khóa mang mốc thời gian sửa; bản mới hơn thắng.
     - Mở web: kéo dữ liệu từ database về (máy/trình duyệt mới tự có dữ liệu).
     - Sửa gì: đánh dấu "chờ đồng bộ", 0,8 giây sau đẩy lên. Lỗi mạng → giữ dấu, thử lại sau.
     - Đóng tab khi còn dữ liệu chờ: gửi nốt bằng sendBeacon.
     - Lần đầu dùng database: dữ liệu đang có trong trình duyệt được đẩy lên. */
  const META = 'lp__meta', DIRTY = 'lp__dirty';
  const rj = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const wj = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
  const userKeys = () => Object.keys(localStorage).filter(k => k.startsWith('lp_') && !k.startsWith('lp__'));
  async function api(method, url, body, timeout = 10000) {
    const ctrl = new AbortController(), tm = setTimeout(() => ctrl.abort(), timeout);
    try {
      const r = await fetch(url, { method, signal: ctrl.signal, cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
      if (!r.ok) throw new Error(`API ${r.status}`);
      return await r.json();
    } finally { clearTimeout(tm); }
  }
  let timer = null, pushing = false;
  const store = LP.store = {
    mode: 'local',            // local: chỉ trình duyệt · server: có database · degraded: server chạy nhưng database chưa sẵn sàng
    lastSync: null, lastPull: 0, error: null, health: null,
    pending: () => Object.keys(rj(DIRTY, {})).length,
    userKeys,
    touch(k) { const t = Date.now(), d = rj(DIRTY, {}), m = rj(META, {}); d[k] = t; m[k] = t; wj(DIRTY, d); wj(META, m); store.schedule(); },
    schedule(ms = 800) { if (store.mode !== 'server') return; clearTimeout(timer); timer = setTimeout(store.push, ms); },
    async init() {
      if (location.protocol === 'file:') { store.mode = 'local'; return store.mode; }
      try { store.health = await api('GET', 'api/health', null, 3000); store.mode = store.health.ok && store.health.db ? 'server' : 'degraded'; }
      catch { store.mode = 'local'; return store.mode; }
      if (store.mode === 'server') {
        try { await store.pull(); await store.push(); }
        catch (e) { store.error = e.message; store.mode = 'degraded'; }
      }
      LP.bus.emit('store');
      return store.mode;
    },
    // Kéo từ database về; trả về các khóa đã thay đổi trong trình duyệt
    async pull() {
      const { items } = await api('GET', 'api/kv');
      const meta = rj(META, {}), dirty = rj(DIRTY, {}), changed = [], onServer = new Set();
      for (const it of items) {
        onServer.add(it.key);
        const local = localStorage.getItem('lp_' + it.key), lts = dirty[it.key] || meta[it.key] || 0;
        if (local == null || it.updated_at > lts) {
          const s = JSON.stringify(it.value);
          if (local !== s) { localStorage.setItem('lp_' + it.key, s); changed.push(it.key); }
          meta[it.key] = it.updated_at; delete dirty[it.key];
        } else if (lts > it.updated_at && local !== JSON.stringify(it.value)) dirty[it.key] = lts; // trình duyệt mới hơn
      }
      for (const k of userKeys()) { const key = k.slice(3); if (!onServer.has(key) && !dirty[key]) dirty[key] = meta[key] || Date.now(); }
      wj(META, meta); wj(DIRTY, dirty);
      store.lastPull = Date.now(); store.lastSync = new Date(); store.error = null;
      return changed;
    },
    async push() {
      if (store.mode !== 'server') return;
      if (pushing) { store.schedule(500); return; }
      pushing = true;
      try {
        for (const [k, ts] of Object.entries(rj(DIRTY, {}))) {
          const raw = localStorage.getItem('lp_' + k);
          const r = raw == null
            ? await api('DELETE', `api/kv/${encodeURIComponent(k)}?ts=${ts}`)
            : await api('PUT', 'api/kv/' + encodeURIComponent(k), { value: JSON.parse(raw), updated_at: ts });
          const d = rj(DIRTY, {});
          if (d[k] === ts) { delete d[k]; wj(DIRTY, d); }
          if (r && r.skipped && d[k] == null) { // database có bản mới hơn (sửa từ trình duyệt khác) → lấy bản đó
            localStorage.setItem('lp_' + k, JSON.stringify(r.value)); const m = rj(META, {}); m[k] = r.updated_at; wj(META, m);
          }
        }
        store.lastSync = new Date(); store.error = null;
      } catch (e) { store.error = e.message; clearTimeout(timer); timer = setTimeout(store.push, 10000); }
      finally { pushing = false; LP.bus.emit('store'); }
    },
    // Khôi phục từ file sao lưu: thay toàn bộ dữ liệu cá nhân (data: { 'lp_xxx': chuỗi JSON })
    async replaceAll(data) {
      const now = Date.now(), items = {}, meta = {};
      for (const [k, v] of Object.entries(data)) if (k.startsWith('lp_') && !k.startsWith('lp__')) { items[k.slice(3)] = JSON.parse(v); meta[k.slice(3)] = now; }
      if (store.mode === 'server') await api('PUT', 'api/kv', { items, updated_at: now });
      Object.keys(localStorage).filter(k => k.startsWith('lp_')).forEach(k => localStorage.removeItem(k));
      for (const [k, v] of Object.entries(items)) localStorage.setItem('lp_' + k, JSON.stringify(v));
      wj(META, meta); wj(DIRTY, store.mode === 'server' ? {} : { ...meta });
      LP.bus.emit('store');
    },
    history: key => api('GET', `api/kv/${encodeURIComponent(key)}/history`)
  };
  window.addEventListener('pagehide', () => {
    if (store.mode !== 'server' || !navigator.sendBeacon) return;
    for (const [k, ts] of Object.entries(rj(DIRTY, {}))) {
      const raw = localStorage.getItem('lp_' + k); if (raw == null) continue;
      navigator.sendBeacon('api/kv/' + encodeURIComponent(k), new Blob([`{"value":${raw},"updated_at":${ts}}`], { type: 'text/plain;charset=UTF-8' }));
    }
  });

  // ---------- Định dạng ----------
  const nfCache = {};
  const nf = d => nfCache[d] || (nfCache[d] = new Intl.NumberFormat('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const ok = x => typeof x === 'number' && Number.isFinite(x);
  const TZ = 'Asia/Ho_Chi_Minh';
  LP.F = {
    ok,
    p: x => ok(x) ? nf(2).format(x) : '—',                         // giá (nghìn đồng)
    n: (x, d = 2) => ok(x) ? nf(d).format(x) : '—',
    v: x => ok(x) ? nf(0).format(Math.round(x)) : '—',              // khối lượng
    vk: x => !ok(x) ? '—' : Math.abs(x) >= 1e9 ? nf(2).format(x / 1e9) + ' B' : Math.abs(x) >= 1e6 ? nf(2).format(x / 1e6) + ' M' : Math.abs(x) >= 1e4 ? nf(1).format(x / 1e3) + 'K' : nf(0).format(x),
    pct: (x, d = 2) => { if (!ok(x)) return '—'; const r = +x.toFixed(d) || 0; return (r > 0 ? '+' : '') + nf(d).format(r) + '%'; },
    sgn: (x, d = 2) => { if (!ok(x)) return '—'; const r = +x.toFixed(d) || 0; return (r > 0 ? '+' : '') + nf(d).format(r); },
    ty: x => ok(x) ? nf(Math.abs(x) >= 1e11 ? 0 : 1).format(x / 1e9) : '—', // tỷ đồng
    vnd: x => ok(x) ? nf(0).format(Math.round(x)) + ' ₫' : '—',
    money: x => !ok(x) ? '—' : Math.abs(x) >= 1e9 ? nf(2).format(x / 1e9) + ' B' : Math.abs(x) >= 1e6 ? nf(1).format(x / 1e6) + ' M' : nf(0).format(Math.round(x)) + ' ₫',
    day: k => k ? k.split('-').reverse().join('/') : '—',
    dt: sec => ok(sec) ? new Date(sec * 1000).toLocaleString('en-GB', { timeZone: TZ, hour12: false }) : '—',
    hm: sec => ok(sec) ? new Date(sec * 1000).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }) : '—',
    time: d => d ? d.toLocaleTimeString('en-GB', { timeZone: TZ, hour12: false }) : '—'
  };
  LP.cls = x => !ok(x) ? '' : x > 1e-9 ? 'up' : x < -1e-9 ? 'down' : 'ref';
  LP.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  LP.sum = (a, f = x => x) => a.reduce((s, x) => s + (f(x) || 0), 0);
  LP.mean = a => a.length ? LP.sum(a) / a.length : null;
  LP.median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  LP.uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // ---------- Watchlist (dữ liệu cá nhân) ----------
  LP.wl = {
    all() { const l = LP.LS.get('watchlists', null); return Array.isArray(l) && l.length ? l : [{ id: 'w1', name: 'Research', items: ['FPT', 'HPG', 'VCB', 'MWG'], notes: {} }]; },
    save(l) { LP.LS.set('watchlists', l); },
    add(sym, id) { const l = this.all(); const w = l.find(x => x.id === id) || l[0]; if (!w.items.includes(sym)) w.items.push(sym); this.save(l); return w; }
  };
})();
