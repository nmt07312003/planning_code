/* Khung ứng dụng: điều hướng, tìm mã, thanh chỉ số, trạng thái dữ liệu, lịch đồng bộ theo phiên. */
(function () {
  const LP = window.LP, D = LP.data, M = LP.mkt, F = LP.F, U = LP.ui, esc = LP.esc, cls = LP.cls;
  const $ = U.$, main = $('#main');
  let cur = {}, booted = false;

  // ================= Điều hướng =================
  function parse() { const [, p = 'overview', arg = ''] = (location.hash || '#/overview').split('/'); return { p: LP.pages[p] ? p : 'overview', arg: decodeURIComponent(arg || '') }; }
  function route() {
    const { p, arg } = parse();
    try { cur && cur.destroy && cur.destroy(); } catch (e) { console.error(e); }
    U.disposeCharts(); U.resetTables();
    document.querySelectorAll('#nav a[data-p]').forEach(a => a.classList.toggle('on', a.dataset.p === p));
    document.title = `${LP.pages[p].title}${arg ? ' · ' + arg : ''} · Đầu tư · Life Planner`;
    main.scrollTop = 0;
    try { cur = LP.pages[p].render(main, arg) || {}; }
    catch (e) { console.error(e); cur = {}; main.innerHTML = U.empty(`Lỗi hiển thị trang: ${esc(e.message)}`); }
  }
  window.addEventListener('hashchange', () => booted && route());
  LP.app = { current: () => cur, route, sync };

  // ================= Thanh chỉ số & trạng thái =================
  function renderTicker() {
    $('#ticker').innerHTML = M.INDICES.map(ix => {
      const s = D.indexSnap(ix.sym); if (!s) return '';
      return `<a class="ti" href="#/overview"><span>${ix.name}</span><b class="${cls(s.chg)}">${F.n(s.close)}</b><span class="${cls(s.chg)}">${F.sgn(s.chg)} (${F.pct(s.pct)})</span></a>`;
    }).join('');
  }
  function renderStatus() {
    const st = D.status(), ss = st.session, tip = [];
    let dot = 'warn';
    if (st.syncing) tip.push('Đang đồng bộ…');
    if (st.fromCache) tip.push('Đang hiển thị dữ liệu lưu trong máy, chờ cập nhật.');
    if (st.stale) tip.push(`Nguồn chưa có phiên ${F.day(st.expected)} (có thể trễ hoặc ngày nghỉ).`);
    if (st.errors.length) tip.push(`${st.errors.length} mã tải lỗi: ${st.errors.slice(0, 8).join(', ')}${st.errors.length > 8 ? '…' : ''}`);
    if (!st.lastSync && st.net.fail) dot = 'err';
    else if (!st.stale && !st.fromCache && st.lastSync) dot = ss.live ? 'live' : '';
    tip.push(`Nguồn: ${D.SRC_NAME}${LP.store.mode !== 'local' ? ', qua server Docker (có cache)' : ''}. Trong phiên tự cập nhật ~40 giây/lần (dữ liệu có thể trễ vài phút). Request ${st.net.req}, lỗi ${st.net.fail}, thử lại ${st.net.retry}.`);
    $('#status').innerHTML = `${dbBadge()}<span class="pill" title="${esc(tip.join('\n'))}"><i class="dot ${dot}"></i>${ss.label}${st.stale ? ' · <span class="ref">chờ nguồn</span>' : ''}</span>
      <span class="mute2">${st.syncing ? 'Đang cập nhật…' : 'Cập nhật ' + F.time(st.lastSync)}</span>
      <button class="btn sm ghost icon" id="btnSync" title="Cập nhật ngay" ${st.syncing ? 'disabled' : ''}><span class="${st.syncing ? 'spin' : ''}" style="display:inline-flex">${U.icon('refresh')}</span></button>`;
    $('#btnSync').onclick = () => sync(true);
  }

  // Nơi lưu dữ liệu cá nhân
  function dbBadge() {
    const s = LP.store, n = s.pending();
    if (s.mode === 'server') {
      const bad = s.error && n;
      return `<a href="#/backup" class="badge ${bad ? 'bad' : n ? 'warn' : 'ok'}" title="${esc(bad ? `Chưa lưu được vào database (${s.error}). Dữ liệu vẫn giữ trong trình duyệt, sẽ tự thử lại.` : `Dữ liệu cá nhân lưu trong PostgreSQL (Docker).${s.lastSync ? ' Đồng bộ lúc ' + F.time(s.lastSync) + '.' : ''}`)}">${bad ? 'DB lỗi' : n ? `DB · chờ ${n}` : 'DB'}</a>`;
    }
    if (s.mode === 'degraded') return `<a href="#/backup" class="badge warn" title="Server đang chạy nhưng database chưa sẵn sàng. Dữ liệu tạm giữ trong trình duyệt.">DB chưa sẵn sàng</a>`;
    const why = location.protocol === 'file:' ? 'Đang mở trực tiếp file index.html' : 'Đang chạy tạm không database (Docker chưa chạy)';
    return `<a href="#/backup" class="badge warn" title="${why}: dữ liệu chỉ lưu trong trình duyệt này${location.protocol === 'file:' ? '' : ' và sẽ tự đẩy lên database khi chạy được Docker'}.">Chưa có DB</a>`;
  }
  LP.bus.on('store', () => renderStatus());

  // ================= Đồng bộ theo lịch phiên =================
  let lastAuto = 0;
  function needSync() {
    const st = D.status(); if (st.syncing) return false;
    if (!st.lastSync || st.fromCache) return true;
    const t = M.now(), last = st.lastSync / 1000, age = t - last, ss = st.session, k = M.dayKey(t);
    if (ss.live || ss.code === 'pt') return age >= 40;
    if (M.isTradingDay(k)) {
      if (t > M.vnSec(k, 15, 5) && last < M.vnSec(k, 15, 5)) return true;   // chốt phiên
      if (t > M.vnSec(k, 9, 0) && last < M.vnSec(k, 9, 0)) return true;     // vừa mở cửa
    }
    if (st.stale) return age >= 300;                                          // nguồn chưa có phiên hôm nay
    return age >= 6 * 3600;
  }
  async function sync(manual) {
    const p = D.syncAll(); renderStatus();
    try {
      await p;
      if (manual) { const e = D.status().errors; U.toast(e.length ? `Đã cập nhật, ${e.length} mã lỗi` : 'Đã cập nhật dữ liệu', e.length ? 'info' : 'ok'); }
    } catch (e) { console.error(e); if (manual) U.toast('Không cập nhật được: ' + e.message, 'err'); }
    renderStatus();
  }
  LP.bus.on('data', () => {
    renderTicker(); renderStatus();
    if (booted) { try { cur && cur.update && cur.update(); } catch (e) { console.error(e); } }
  });
  function tick() {
    renderStatus();
    if (document.hidden || !booted) return;
    if (needSync() && Date.now() - lastAuto > 20000) { lastAuto = Date.now(); sync(false); }
    if (LP.store.mode === 'degraded') LP.store.init();                 // database vừa khởi động xong
    else if (LP.store.mode === 'server' && LP.store.pending() && !LP.store.error) LP.store.push();
    LP.fund.load(); LP.alerts.poll();                                     // tự giới hạn tần suất bên trong
  }
  setInterval(tick, 15000);
  // Quay lại tab: lấy dữ liệu cá nhân mới nhất (có thể đã sửa ở trình duyệt khác)
  async function pullOnReturn() {
    const s = LP.store; if (s.mode !== 'server' || Date.now() - s.lastPull < 30000) return;
    try {
      const changed = await s.pull();
      const typing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      if (changed.length && booted && !typing) route();
      s.push();
    } catch (e) { s.error = e.message; renderStatus(); }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); pullOnReturn(); } });

  // ================= Tìm mã =================
  const q = $('#q'), dd = $('#qdd'); let hits = [], sel = 0;
  const norm = s => String(s).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/Đ/g, 'D');
  function search(v) {
    v = v.trim().toUpperCase(); if (!v) return [];
    const nv = norm(v);
    const list = M.UNIVERSE.map(m => ({ m, r: m.sym === v ? 0 : m.sym.startsWith(v) ? 1 : norm(m.name).includes(nv) ? 2 : norm(m.sector).includes(nv) ? 3 : 9 }))
      .filter(x => x.r < 9).sort((a, b) => a.r - b.r || a.m.sym.localeCompare(b.m.sym)).slice(0, 10).map(x => x.m);
    if (/^[A-Z0-9]{3,10}$/.test(v) && !list.some(m => m.sym === v)) list.push({ sym: v, name: 'Mở mã ngoài danh sách', sector: 'tải từ nguồn', custom: true });
    return list;
  }
  function drawDD() {
    if (!hits.length) { dd.hidden = true; return; }
    dd.innerHTML = hits.map((m, i) => { const s = !m.custom && D.snapOf(m.sym); return `<div class="it ${i === sel ? 'on' : ''}" data-i="${i}"><b>${m.sym}</b><span>${esc(m.name)} · ${esc(m.sector)}</span>${s ? `<i class="${s.noTrade ? 'mute2' : cls(s.pct)}">${F.p(s.close)} ${s.noTrade ? '' : F.pct(s.pct)}</i>` : '<i></i>'}</div>`; }).join('');
    dd.hidden = false;
  }
  const open = m => { q.value = ''; hits = []; dd.hidden = true; q.blur(); location.hash = '#/stock/' + m.sym; };
  q.oninput = () => { hits = search(q.value); sel = 0; drawDD(); };
  q.onkeydown = e => {
    if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, hits.length - 1); drawDD(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); drawDD(); e.preventDefault(); }
    else if (e.key === 'Enter' && hits[sel]) open(hits[sel]);
    else if (e.key === 'Escape') { q.value = ''; hits = []; dd.hidden = true; q.blur(); }
  };
  q.onblur = () => setTimeout(() => { dd.hidden = true; }, 150);
  q.onfocus = () => { if (hits.length) drawDD(); };
  dd.onmousedown = e => { const it = e.target.closest('[data-i]'); if (it) { e.preventDefault(); open(hits[+it.dataset.i]); } };
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); }
  });

  // ================= Khởi động =================
  async function boot() {
    // Chạy trong Life Planner (/investment/): bật liên kết sang trang chọn chức năng, Lịch và Thu chi
    if (/^\/investment(\/|$)/.test(location.pathname)) document.querySelectorAll('#nav a[data-lp]').forEach(a => { a.href = a.dataset.lp; a.classList.remove('off'); });
    renderStatus();
    try { await LP.store.init(); } catch (e) { console.warn('Không kết nối được database', e); }
    renderStatus();
    LP.fund.load(); LP.alerts.poll(true);                               // dữ liệu cơ bản, khối ngoại, sự kiện, cảnh báo (chạy nền)
    let n = 0;
    try { n = await D.loadCache(); } catch (e) { console.warn('Không đọc được bộ nhớ đệm', e); }
    if (n > 0) {
      booted = true; renderTicker(); route();
      lastAuto = Date.now(); sync(false);          // cập nhật nền; trang tự làm mới khi có dữ liệu
      return;
    }
    // Lần đầu: tải toàn bộ (giới hạn 6 request song song)
    main.innerHTML = `<div class="boot"><h2>Đang tải dữ liệu thị trường lần đầu</h2><div class="muted">Khoảng 2 năm giá ngày cho ${M.UNIVERSE.length} mã và ${M.INDICES.length} chỉ số từ ${esc(D.SRC_NAME)}. Lần sau mở web sẽ hiện ngay từ bộ nhớ máy và chỉ tải phần mới.</div>
      <div class="prog"><i id="bootBar"></i></div><div class="small mute2" id="bootTxt">Đang kết nối…</div></div>`;
    const p = D.syncAll({ onProgress: (d, t) => { const b = $('#bootBar'); if (b) b.style.width = (d / t * 100).toFixed(1) + '%'; const x = $('#bootTxt'); if (x) x.textContent = `${d}/${t} mã`; } });
    renderStatus();
    try { await p; } catch (e) { console.error(e); }
    if (!D.has('VNINDEX')) {
      main.innerHTML = `<div class="boot"><h2>Không tải được dữ liệu</h2><div class="muted">Kiểm tra kết nối Internet rồi thử lại. Nếu mở bằng file index.html bị chặn, hãy mở Life Planner bằng <b>BAT_DAU.cmd</b>.</div><button class="btn pri mt" onclick="location.reload()">Thử lại</button></div>`;
      renderStatus(); return;
    }
    booted = true; renderTicker(); route(); renderStatus(); lastAuto = Date.now();
  }
  boot();
})();
