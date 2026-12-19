/* Thành phần giao diện dùng chung: bảng (sắp xếp, nhấp mở mã, nhấp nháy khi đổi giá), biểu đồ, sparkline, segmented, card, toast. */
(function () {
  const LP = window.LP, esc = LP.esc;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  const ICONS = {
    refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/>',
    compare: '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>'
  };
  const icon = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

  function toast(msg, type = 'info') {
    let box = $('#toasts'); if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
    const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg; box.appendChild(t);
    setTimeout(() => t.classList.add('out'), 3400); setTimeout(() => t.remove(), 3800);
  }

  // ================= Bảng =================
  // cols: {k, t, n(số), f(r)→html, sv(r)→giá trị sắp xếp, cls(r), tip, nosort, flash}
  // opt: {id(ổn định để giữ sắp xếp & nhấp nháy), sort, dir, groups, empty, maxH, href(r), nav:false}
  const reg = new Map(), sortMem = new Map(), prevVals = new Map();
  function renderTable(id) {
    const { cols, rows, opt } = reg.get(id);
    const st = sortMem.get(id) || { k: opt.sort, dir: opt.dir || -1 };
    let rs = rows.slice();
    if (st.k) {
      const c = cols.find(c => c.k === st.k);
      if (c) { const f = c.sv || (r => r[c.k]); rs.sort((a, b) => { const x = f(a), y = f(b); if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return (x > y ? 1 : x < y ? -1 : 0) * st.dir; }); }
    }
    const pv = prevVals.get(id) || new Map(); prevVals.set(id, pv);
    const head = (opt.groups ? `<tr class="grp">${opt.groups.map(g => `<th colspan="${g.span}">${g.t}</th>`).join('')}</tr>` : '') +
      `<tr>${cols.map(c => `<th class="${c.n ? 'num' : ''}${c.k === st.k ? ' sorted' : ''}" ${c.nosort ? '' : `data-sort="${c.k}"`} ${c.tip ? `title="${esc(c.tip)}"` : ''}>${c.t}${c.k === st.k ? `<i class="arr">${st.dir > 0 ? '▲' : '▼'}</i>` : ''}</th>`).join('')}</tr>`;
    const body = rs.map(r => {
      const href = opt.href ? opt.href(r) : (opt.nav !== false && r.sym ? '#/stock/' + r.sym : null);
      return `<tr${href ? ` data-href="${href}"` : ''}>${cols.map(c => {
        const raw = c.sv ? c.sv(r) : r[c.k]; let fl = '';
        if (c.flash && r.sym) { const k = r.sym + '|' + c.k, old = pv.get(k); if (old != null && raw != null && old !== raw) fl = raw > old ? ' fl-up' : ' fl-dn'; pv.set(k, raw); }
        return `<td class="${c.n ? 'num' : ''}${c.cls ? ' ' + (c.cls(r) || '') : ''}${fl}">${c.f ? c.f(r) : esc(raw ?? '')}</td>`;
      }).join('')}</tr>`;
    }).join('');
    return `<table class="${opt.groups ? 'has-grp' : ''}"><thead>${head}</thead><tbody>${body || `<tr><td colspan="${cols.length}" class="empty-row">${opt.empty || 'No data'}</td></tr>`}</tbody></table>`;
  }
  function table(cols, rows, opt = {}) {
    const id = opt.id || ('t' + Math.random().toString(36).slice(2, 9));
    reg.set(id, { cols, rows, opt, tmp: !opt.id });
    return `<div class="tbl" data-tbl="${id}"${opt.maxH ? ` style="max-height:${opt.maxH}"` : ''}>${renderTable(id)}</div>`;
  }
  function refreshTable(id, rows) {
    const r = reg.get(id), el = document.querySelector(`[data-tbl="${id}"]`);
    if (!r || !el) return false;
    r.rows = rows; el.innerHTML = renderTable(id); return true;
  }
  function resetTables() { for (const [id, r] of reg) if (r.tmp) reg.delete(id); }
  document.addEventListener('click', e => {
    const th = e.target.closest('[data-tbl] th[data-sort]');
    if (th) {
      const box = th.closest('[data-tbl]'), id = box.dataset.tbl, r = reg.get(id); if (!r) return;
      const st = sortMem.get(id) || { k: r.opt.sort, dir: r.opt.dir || -1 };
      sortMem.set(id, st.k === th.dataset.sort ? { k: st.k, dir: -st.dir } : { k: th.dataset.sort, dir: -1 });
      box.innerHTML = renderTable(id); return;
    }
    const tr = e.target.closest('[data-tbl] tr[data-href]');
    if (tr && !e.target.closest('button,input,select,a,textarea,label')) location.hash = tr.dataset.href;
  });

  // ================= Biểu đồ (TradingView Lightweight Charts) =================
  const charts = new Set();
  const isObj = o => o && typeof o === 'object' && !Array.isArray(o) && typeof o !== 'function';
  const deep = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isObj(a[k]) && isObj(b[k]) ? deep(a[k], b[k]) : b[k]; return o; };
  // Trục thời gian theo kiểu Việt Nam. Nến ngày ở 00:00 UTC; nến phút đã cộng +7h nên đọc theo UTC là giờ VN.
  const p2 = n => String(n).padStart(2, '0'), MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const toDate = t => typeof t === 'object' ? new Date(Date.UTC(t.year, t.month - 1, t.day)) : typeof t === 'string' ? new Date(t + 'T00:00:00Z') : new Date(t * 1000);
  const tick = (t, type) => {
    const d = toDate(t);
    if (type === 0) return String(d.getUTCFullYear());
    if (type === 1) return `${MON[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`;
    if (type === 2) return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}`;
    return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
  };
  const crossTime = t => {
    const d = toDate(t), day = `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
    return d.getUTCHours() || d.getUTCMinutes() ? `${day} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}` : day;
  };
  const priceFmt = v => Math.abs(v) >= 1e5 ? LP.F.n(v, 0) : LP.F.n(v, 2);
  const BASE = {
    autoSize: true,
    layout: { background: { type: 'solid', color: 'transparent' }, textColor: '#9BAEC1', fontFamily: 'Inter, "Segoe UI", system-ui, sans-serif', fontSize: 11, attributionLogo: false },
    grid: { vertLines: { color: 'rgba(41,54,70,.35)' }, horzLines: { color: 'rgba(41,54,70,.35)' } },
    rightPriceScale: { borderColor: '#293646', minimumWidth: 64 },
    timeScale: { borderColor: '#293646', rightOffset: 3, tickMarkFormatter: tick },
    crosshair: { mode: 0, vertLine: { color: '#55667A', labelBackgroundColor: '#1F2B38' }, horzLine: { color: '#55667A', labelBackgroundColor: '#1F2B38' } },
    localization: { locale: 'en-GB', timeFormatter: crossTime, priceFormatter: priceFmt }
  };
  function chart(el, opt = {}) {
    if (!el) return null;
    el.innerHTML = '';
    if (!window.LightweightCharts) { el.innerHTML = empty('Chart library unavailable. Check your internet connection.'); return null; }
    const c = LightweightCharts.createChart(el, deep(BASE, opt)); charts.add(c); return c;
  }
  function disposeCharts() { charts.forEach(c => { try { c.remove(); } catch { } }); charts.clear(); }
  function disposeChart(c) { if (!c) return; try { c.remove(); } catch { } charts.delete(c); }

  function spark(vals, { w = 84, h = 24, color, fill = false } = {}) {
    const v = (vals || []).filter(Number.isFinite); if (v.length < 2) return '';
    const mn = Math.min(...v), mx = Math.max(...v), r = mx - mn || 1;
    const pts = v.map((x, i) => [(i / (v.length - 1) * (w - 2) + 1).toFixed(1), (h - 2 - (x - mn) / r * (h - 4)).toFixed(1)]);
    const c = color || (v[v.length - 1] >= v[0] ? 'var(--up)' : 'var(--down)');
    const line = pts.map(p => p.join(',')).join(' ');
    return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${fill ? `<polygon points="1,${h} ${line} ${w - 1},${h}" fill="${c}" opacity=".12"/>` : ''}<polyline points="${line}" fill="none" stroke="${c}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  }

  // ================= Khối dựng =================
  const seg = (name, items, active, cls = '') => `<div class="seg ${cls}" data-seg="${name}">${items.map(([v, l]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${String(v) === String(active)}" class="${String(v) === String(active) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  function onSeg(root, name, fn) {
    $$(`[data-seg="${name}"]`, root).forEach(el => {
      el.onclick = e => { const b = e.target.closest('button[data-v]'); if (!b) return; $$('button', el).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); fn(b.dataset.v); };
    });
  }
  const card = (title, body, o = {}) => `<section class="card ${o.cls || ''}"${o.id ? ` id="${o.id}"` : ''}>${title != null ? `<header class="card-h"><h3>${title}</h3>${o.actions ? `<div class="card-a">${o.actions}</div>` : ''}</header>` : ''}<div class="card-b${o.flush ? ' flush' : ''}">${body}</div></section>`;
  const pageHead = (title, sub, actions = '') => `<div class="page-h"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${actions ? `<div class="row">${actions}</div>` : ''}</div>`;
  const empty = (msg) => `<div class="empty">${icon('info')}<div>${msg}</div></div>`;
  const note = (html, type = '') => `<div class="note ${type}">${icon('info')}<div>${html}</div></div>`;
  const skel = (n = 3) => `<div class="stack">${Array.from({ length: n }, (_, i) => `<div class="skel" style="height:${i ? 140 : 70}px"></div>`).join('')}</div>`;

  LP.ui = { $, $$, icon, toast, table, refreshTable, resetTables, chart, disposeCharts, disposeChart, spark, seg, onSeg, card, pageHead, empty, note, skel };
})();
