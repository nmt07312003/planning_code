/* Cảnh báo: điều kiện lưu trong database và được server (Docker) kiểm tra định kỳ – vẫn chạy khi đóng web.
   Web chỉ tạo/sửa/xóa điều kiện, hiển thị thông báo, đánh dấu đã đọc. Cảnh báo KHÔNG BAO GIỜ tự đặt lệnh. */
(function () {
  const LP = window.LP, F = LP.F, U = LP.ui, M = LP.mkt, esc = LP.esc, cls = LP.cls, $ = U.$;
  const sectors = () => [...new Set(M.UNIVERSE.map(m => m.sector))];
  // Giao diện các loại điều kiện (phải khớp server/alerts.js)
  const N = (k, l, d, o = {}) => ({ k, l, d, ...o });
  const KINDS = {
    price_above: { g: 'Giá', l: 'Giá chạm/vượt lên', p: [N('value', 'Giá (nghìn đ)', null, { step: 0.05 })], d: p => `Giá ≥ ${F.p(p.value)}` },
    price_below: { g: 'Giá', l: 'Giá chạm/giảm xuống', p: [N('value', 'Giá (nghìn đ)', null, { step: 0.05 })], d: p => `Giá ≤ ${F.p(p.value)}` },
    pct_up: { g: 'Giá', l: 'Tăng trong phiên từ', p: [N('value', '% so tham chiếu', 3, { step: 0.1 })], d: p => `Tăng ≥ ${F.n(p.value, 1)}% trong phiên` },
    pct_down: { g: 'Giá', l: 'Giảm trong phiên từ', p: [N('value', '% so tham chiếu', 3, { step: 0.1 })], d: p => `Giảm ≥ ${F.n(p.value, 1)}% trong phiên` },
    vol_spike: { g: 'Khối lượng', l: 'Khối lượng đột biến', p: [N('value', 'Số lần TB20', 2, { step: 0.1 })], d: p => `KL ≥ ${F.n(p.value, 1)}× TB20` },
    rsi_up: { g: 'Chỉ báo', l: 'RSI(14) cắt lên', p: [N('value', 'Mức', 30)], d: p => `RSI cắt lên ${p.value}` },
    rsi_down: { g: 'Chỉ báo', l: 'RSI(14) cắt xuống', p: [N('value', 'Mức', 70)], d: p => `RSI cắt xuống ${p.value}` },
    mfi_up: { g: 'Chỉ báo', l: 'MFI(14) cắt lên', p: [N('value', 'Mức', 20)], d: p => `MFI cắt lên ${p.value}` },
    mfi_down: { g: 'Chỉ báo', l: 'MFI(14) cắt xuống', p: [N('value', 'Mức', 80)], d: p => `MFI cắt xuống ${p.value}` },
    price_ma_up: { g: 'Chỉ báo', l: 'Giá cắt lên MA', p: [N('ma', 'Đường MA', 20, { set: [10, 20, 50, 200] })], d: p => `Giá cắt lên MA${p.ma}` },
    price_ma_down: { g: 'Chỉ báo', l: 'Giá cắt xuống MA', p: [N('ma', 'Đường MA', 20, { set: [10, 20, 50, 200] })], d: p => `Giá cắt xuống MA${p.ma}` },
    ma_cross_up: { g: 'Chỉ báo', l: 'MA nhanh cắt lên MA chậm', p: [N('fast', 'MA nhanh', 20, { set: [10, 20, 50] }), N('slow', 'MA chậm', 50, { set: [20, 50, 200] })], d: p => `MA${p.fast} cắt lên MA${p.slow}` },
    ma_cross_down: { g: 'Chỉ báo', l: 'MA nhanh cắt xuống MA chậm', p: [N('fast', 'MA nhanh', 20, { set: [10, 20, 50] }), N('slow', 'MA chậm', 50, { set: [20, 50, 200] })], d: p => `MA${p.fast} cắt xuống MA${p.slow}` },
    foreign_buy: { g: 'Nhà đầu tư', l: 'Khối ngoại mua ròng liên tiếp', p: [N('days', 'Số phiên', 3)], d: p => `NN mua ròng ${p.days} phiên liên tiếp` },
    foreign_sell: { g: 'Nhà đầu tư', l: 'Khối ngoại bán ròng liên tiếp', p: [N('days', 'Số phiên', 3)], d: p => `NN bán ròng ${p.days} phiên liên tiếp` },
    sector_up: { g: 'Ngành', l: 'Ngành tăng trung bình từ', sector: true, p: [N('value', '% trong phiên', 2, { step: 0.1 })], d: p => `Ngành tăng TB ≥ ${F.n(p.value, 1)}%` },
    sector_down: { g: 'Ngành', l: 'Ngành giảm trung bình từ', sector: true, p: [N('value', '% trong phiên', 2, { step: 0.1 })], d: p => `Ngành giảm TB ≥ ${F.n(p.value, 1)}%` },
    event: { g: 'Sự kiện', l: 'Sự kiện quyền sắp tới (GDKHQ)', p: [N('days', 'Trong số ngày tới', 7)], d: p => `Sự kiện quyền trong ${p.days} ngày tới` },
    report: { g: 'Sự kiện', l: 'Có BCTC quý mới', p: [], d: () => 'BCTC quý mới' }
  };
  const SEEN_KEY = 'lpx_alertSeen'; // chỉ trong trình duyệt này: id thông báo lớn nhất đã hiện toast
  const A = { items: [], events: [], unread: 0, live: false, lastRun: null, at: 0, err: null, polling: false, ready: false };
  const api = async (method, path, body) => {
    const r = await fetch(path, { method, cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    return j;
  };
  const available = () => LP.store.mode === 'server';

  // ---------- Đồng bộ với server ----------
  async function refresh() {
    const [l, e] = await Promise.all([api('GET', '/api/alerts'), api('GET', '/api/alerts/events?limit=200')]);
    Object.assign(A, { items: l.items, live: l.live, lastRun: l.last_run, events: e.items, unread: e.unread, at: Date.now(), err: null, ready: true });
    notifyNew();
    renderBell(); LP.bus.emit('alerts');
  }
  async function poll(force) {
    if (!available() || A.polling) { renderBell(); return; }
    if (!force && Date.now() - A.at < (M.sessionStatus().live ? 30e3 : 120e3)) return;
    A.polling = true;
    try { await refresh(); } catch (e) { A.err = e.message; renderBell(); }
    finally { A.polling = false; }
  }
  function notifyNew() {
    const maxId = A.events.reduce((m, e) => Math.max(m, e.id), 0);
    const seen = +localStorage.getItem(SEEN_KEY) || 0;
    if (!localStorage.getItem(SEEN_KEY)) { localStorage.setItem(SEEN_KEY, String(maxId)); return; } // lần đầu: không dội thông báo cũ
    const fresh = A.events.filter(e => e.id > seen && !e.read_at).sort((a, b) => a.id - b.id);
    if (!fresh.length) { if (maxId > seen) localStorage.setItem(SEEN_KEY, String(maxId)); return; }
    localStorage.setItem(SEEN_KEY, String(maxId));
    fresh.slice(-3).forEach(e => U.toast('🔔 ' + e.message, 'info'));
    if (fresh.length > 3) U.toast(`+${fresh.length - 3} cảnh báo khác – xem trang Cảnh báo`, 'info');
    if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
      fresh.slice(-3).forEach(e => { try { new Notification('Life Planner · Cảnh báo', { body: e.message, tag: 'lp-alert-' + e.id }); } catch { } });
    }
  }
  function renderBell() {
    const b = document.getElementById('bell'); if (!b) return;
    b.hidden = !available();
    b.classList.toggle('hot', A.unread > 0);
    b.title = A.err ? 'Không đọc được cảnh báo: ' + A.err : A.unread ? `${A.unread} cảnh báo chưa đọc` : 'Cảnh báo';
    b.innerHTML = U.icon('bell') + (A.unread ? `<span class="cnt">${A.unread > 99 ? '99+' : A.unread}</span>` : '');
  }
  function forSym(sym) {
    const its = A.items.filter(a => a.sym === sym), evs = A.events.filter(e => e.sym === sym);
    if (!its.length && !evs.length) return null;
    return { active: its.filter(a => a.active).length, total: its.length, unread: evs.filter(e => !e.read_at).length, last: evs[0] ? evs[0].message : '' };
  }
  LP.alerts = { state: A, poll, refresh, forSym, KINDS, available };

  // ---------- Trang ----------
  const ago = t => { if (!t) return '—'; const s = (Date.now() - new Date(t).getTime()) / 1000; return s < 90 ? 'vừa xong' : s < 3600 ? Math.round(s / 60) + ' phút trước' : s < 86400 ? Math.round(s / 3600) + ' giờ trước' : F.dt(new Date(t).getTime() / 1000); };
  const dtx = t => t ? F.dt(new Date(t).getTime() / 1000) : '—';
  function stateHtml(a) {
    const s = a.last_state; if (!s) return '<span class="mute2">chưa kiểm tra</span>';
    if (s.err) return `<span class="down" title="${esc(s.err)}">lỗi dữ liệu</span>`;
    const K = a.kind, v = s.v;
    let cur = '';
    if (/^price_(above|below)$/.test(K)) cur = `giá ${F.p(v)}`;
    else if (/^pct_/.test(K)) cur = `${F.pct(v)}`;
    else if (K === 'vol_spike') cur = `${F.n(v, 2)}× TB20`;
    else if (/^(rsi|mfi)_/.test(K)) cur = `${K.slice(0, 3).toUpperCase()} ${F.n(v, 1)}`;
    else if (/^price_ma_/.test(K)) cur = `MA ${F.p(v)} · giá ${F.p(s.close)}`;
    else if (/^ma_cross_/.test(K)) cur = `chênh ${F.pct(v)}`;
    else if (/^sector_/.test(K)) cur = v == null ? 'chưa có nến hôm nay' : `TB ${F.pct(v)} (${s.n}/${s.of} mã)`;
    else if (/^foreign_/.test(K)) cur = v == null ? 'chưa đủ dữ liệu' : `${a.params.days}P: ${F.sgn(v / 1e9, 1)} tỷ`;
    else if (K === 'event') cur = s.next ? `${esc(s.next.desc)} · ${F.day(s.next.ex)}` : 'không có';
    else if (K === 'report') cur = s.last ? `BCTC gần nhất Q${Math.ceil(+s.last.fd.slice(5, 7) / 3)}/${s.last.fd.slice(0, 4)}` : '—';
    const hit = s.hit ? `<span class="badge ${s.fresh === false ? 'warn' : 'ok'}" title="${s.fresh === false ? 'Điều kiện đúng trên dữ liệu phiên cũ hoặc ngoài giờ – không gửi thông báo' : 'Điều kiện đang thỏa'}">${s.fresh === false ? 'thỏa (dữ liệu cũ)' : 'đang thỏa'}</span>` : '';
    return `<span>${cur}</span> ${hit}<div class="small mute2">kiểm tra ${ago(s.at)}${s.day ? ' · dữ liệu ' + F.day(s.day) : ''}</div>`;
  }
  LP.pages.alerts = {
    title: 'Cảnh báo',
    render(main, arg) {
      const pre = String(arg || '').toUpperCase().trim();
      let alive = true, filter = /^[A-Z0-9]{3,10}$/.test(pre) ? pre : '', evOnly = false;
      const form = Object.assign({ sym: filter || LP.LS.get('lastStock', 'FPT'), kind: 'price_above', freq: 'session', note: '' }, LP.LS.get('alertForm', {}), filter ? { sym: filter } : {});
      if (!KINDS[form.kind]) form.kind = 'price_above';
      if (!available()) {
        main.innerHTML = `${U.pageHead('Cảnh báo', 'Theo dõi điều kiện giá, khối lượng, chỉ báo, khối ngoại, ngành và sự kiện quyền.')}
          ${U.card(null, U.empty('Cảnh báo chạy ở server Docker (kiểm tra cả khi đóng web) và lưu trong database. Hãy mở web bằng <b>Chay-web.bat</b> để dùng tính năng này.'))}`;
        return {};
      }
      const groups = [...new Set(Object.values(KINDS).map(k => k.g))];
      function formHtml() {
        const K = KINDS[form.kind], s = LP.data.snapOf(form.sym);
        const pv = (p) => {
          const v = form['p_' + p.k] != null && form['p_' + p.k] !== '' ? form['p_' + p.k] : p.d != null ? p.d : (p.k === 'value' && s && /^price_/.test(form.kind) ? s.close : '');
          return p.set ? `<select data-a="p_${p.k}">${p.set.map(x => `<option ${+v === x ? 'selected' : ''}>${x}</option>`).join('')}</select>` : `<input data-a="p_${p.k}" type="number" step="${p.step || 1}" value="${v}">`;
        };
        return `<div class="stack" style="gap:12px">
          <div class="field"><label>Điều kiện</label><select data-a="kind">${groups.map(g => `<optgroup label="${g}">${Object.entries(KINDS).filter(([, k]) => k.g === g).map(([id, k]) => `<option value="${id}" ${id === form.kind ? 'selected' : ''}>${k.l}</option>`).join('')}</optgroup>`).join('')}</select></div>
          ${K.sector ? `<div class="field"><label>Ngành</label><select data-a="sector">${sectors().map(x => `<option ${x === form.sector ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>`
            : `<div class="field"><label>Mã cổ phiếu</label><input data-a="sym" value="${esc(form.sym)}" style="text-transform:uppercase" list="alSyms" autocomplete="off"><datalist id="alSyms">${M.UNIVERSE.map(m => `<option value="${m.sym}">${esc(m.name)}</option>`).join('')}</datalist>
              ${s ? `<div class="small mute2" style="margin-top:4px">Giá hiện tại ${F.p(s.close)} · ${F.pct(s.pct)} · phiên ${F.day(s.day)}</div>` : ''}</div>`}
          ${K.p.length ? `<div class="grid g2">${K.p.map(p => `<div class="field"><label>${p.l}</label>${pv(p)}</div>`).join('')}</div>` : ''}
          <div class="field"><label>Tần suất</label><select data-a="freq"><option value="session" ${form.freq !== 'once' ? 'selected' : ''}>Mỗi phiên tối đa 1 lần (mỗi sự kiện 1 lần)</option><option value="once" ${form.freq === 'once' ? 'selected' : ''}>Chỉ 1 lần rồi tự tắt</option></select></div>
          <div class="field"><label>Ghi chú</label><input data-a="note" value="${esc(form.note || '')}" placeholder="Vì sao theo dõi mức này…"></div>
          <button class="btn pri block" id="alAdd">${U.icon('plus')} Tạo cảnh báo</button>
          <div class="small mute2">Cảnh báo giá/khối lượng/chỉ báo/ngành chỉ gửi trong giờ giao dịch (9:00–15:10) khi đã có dữ liệu phiên hôm nay; khối ngoại và sự kiện được kiểm tra cả ngoài giờ.</div>
        </div>`;
      }
      function listHtml() {
        const its = A.items.filter(a => !filter || a.sym === filter);
        if (!its.length) return U.empty(filter ? `Chưa có cảnh báo cho <b>${esc(filter)}</b>.` : 'Chưa có cảnh báo nào – tạo ở khung bên trái.');
        return `<div class="tbl"><table><thead><tr><th>Mã / ngành</th><th>Điều kiện</th><th>Hiện tại</th><th>Tần suất</th><th class="num">Kích hoạt gần nhất</th><th></th></tr></thead><tbody>
          ${its.map(a => { const K = KINDS[a.kind] || { d: () => a.kind, sector: false }; return `<tr class="${a.active ? '' : 'off'}">
            <td class="sym">${K.sector ? `<span class="badge">${esc(a.sym)}</span>` : `<a href="#/stock/${a.sym}">${a.sym}</a>`}</td>
            <td><b>${K.d(a.params)}</b>${a.note ? `<div class="small mute2">${esc(a.note)}</div>` : ''}</td>
            <td class="small">${a.active ? stateHtml(a) : '<span class="mute2">đã tắt</span>'}</td>
            <td class="small">${a.freq === 'once' ? '1 lần' : 'mỗi phiên'}</td>
            <td class="num small">${a.last_fired ? ago(a.last_fired) : '<span class="mute2">chưa</span>'}</td>
            <td class="num nowrap"><label class="switch" title="${a.active ? 'Tắt' : 'Bật'} cảnh báo"><input type="checkbox" data-tog="${a.id}" ${a.active ? 'checked' : ''}><i></i></label><button class="btn sm ghost" data-del="${a.id}" title="Xóa cảnh báo">${U.icon('x')}</button></td></tr>`; }).join('')}
          </tbody></table></div>`;
      }
      function eventsHtml() {
        const evs = A.events.filter(e => (!filter || e.sym === filter) && (!evOnly || !e.read_at));
        if (!evs.length) return U.empty(evOnly ? 'Không có thông báo chưa đọc.' : 'Chưa có thông báo nào.');
        return `<div class="evfeed">${evs.map(e => `<div class="ev ${e.read_at ? '' : 'unread'}" data-ev="${e.id}">
          <div class="row"><b>${esc(e.message)}</b><span class="spacer"></span>${e.read_at ? '' : `<button class="btn sm ghost" data-read="${e.id}" title="Đánh dấu đã đọc">${U.icon('check')}</button>`}</div>
          <div class="small mute2">Kích hoạt ${dtx(e.fired_at)} · dữ liệu ${e.data_time && /^\d{4}-\d\d-\d\d$/.test(e.data_time) ? F.day(e.data_time) : esc(e.data_time || '—')} · nguồn ${esc(e.source)}${e.read_at ? ' · đã đọc ' + ago(e.read_at) : ''}${e.alert_id == null ? ' · cảnh báo gốc đã xóa' : ''}</div></div>`).join('')}</div>`;
      }
      function draw() {
        main.innerHTML = `
          ${U.pageHead('Cảnh báo', `Server Docker kiểm tra mỗi phút trong giờ giao dịch, 10 phút ngoài giờ – vẫn chạy khi bạn đóng web. ${A.lastRun ? 'Lần kiểm tra gần nhất ' + ago(A.lastRun) + '.' : ''} Mỗi điều kiện chỉ gửi một lần cho mỗi phiên/sự kiện.`,
            `${filter ? `<a class="btn" href="#/alerts">Xem tất cả</a>` : ''}<button class="btn" id="alCheck">${U.icon('refresh')} Kiểm tra ngay</button>${'Notification' in window && Notification.permission === 'default' ? '<button class="btn" id="alNotif">Bật thông báo trình duyệt</button>' : ''}`)}
          <div class="grid gside">
            ${U.card('Tạo cảnh báo', '<div id="alForm"></div>')}
            <div class="stack">
              ${U.card(`Điều kiện đang theo dõi${filter ? ' · ' + esc(filter) : ''}`, '<div id="alList"></div>', { flush: true, actions: `<span class="small mute2">${A.items.filter(a => a.active).length} đang bật / ${A.items.length}</span>` })}
              ${U.card('Thông báo', '<div id="alEv"></div>', { flush: true, actions: U.seg('evf', [['all', 'Tất cả'], ['unread', `Chưa đọc (${A.unread})`]], evOnly ? 'unread' : 'all') + (A.unread ? '<button class="btn sm" id="alReadAll">Đánh dấu đã đọc hết</button>' : '') })}
            </div>
          </div>
          <div class="mt">${U.note('Cảnh báo chỉ thông báo dữ kiện, <b>không bao giờ tự đặt lệnh</b> mua/bán – kể cả lệnh giả lập. Dữ liệu từ nguồn công khai có thể trễ vài phút; giá/chỉ báo tính trên nến ngày đã điều chỉnh.')}</div>`;
        $('#alForm').innerHTML = formHtml(); bindForm();
        $('#alList').innerHTML = listHtml(); $('#alEv').innerHTML = eventsHtml();
        $('#alCheck').onclick = async e => { e.target.disabled = true; try { const r = await api('POST', '/api/alerts/check', {}); await refresh(); U.toast(r.skipped ? 'Server đang kiểm tra, thử lại sau ít giây' : `Đã kiểm tra ${r.checked} điều kiện, ${r.fired} thông báo mới`, 'ok'); } catch (err) { U.toast('Lỗi: ' + err.message, 'err'); } if (alive) draw(); };
        const nb = $('#alNotif'); if (nb) nb.onclick = () => Notification.requestPermission().then(() => draw());
        U.onSeg(main, 'evf', v => { evOnly = v === 'unread'; $('#alEv').innerHTML = eventsHtml(); });
        const ra = $('#alReadAll'); if (ra) ra.onclick = async () => { try { await api('POST', '/api/alerts/events/read', { all: true }); await refresh(); } catch (err) { U.toast('Lỗi: ' + err.message, 'err'); } };
        $('#alList').onclick = async e => {
          const d = e.target.closest('[data-del]'); if (!d) return;
          const a = A.items.find(x => x.id === +d.dataset.del); if (!a || !confirm(`Xóa cảnh báo "${a.sym}: ${(KINDS[a.kind] || { d: () => a.kind }).d(a.params)}"? Các thông báo đã có vẫn được giữ.`)) return;
          try { await api('DELETE', '/api/alerts/' + a.id); await refresh(); U.toast('Đã xóa cảnh báo', 'ok'); } catch (err) { U.toast('Lỗi: ' + err.message, 'err'); }
        };
        $('#alList').onchange = async e => {
          const t = e.target.closest('[data-tog]'); if (!t) return;
          try { await api('PUT', '/api/alerts/' + t.dataset.tog, { active: t.checked }); await refresh(); } catch (err) { U.toast('Lỗi: ' + err.message, 'err'); t.checked = !t.checked; }
        };
        $('#alEv').onclick = async e => {
          const r = e.target.closest('[data-read]'); if (!r) return;
          try { await api('POST', '/api/alerts/events/read', { ids: [+r.dataset.read] }); await refresh(); } catch (err) { U.toast('Lỗi: ' + err.message, 'err'); }
        };
      }
      function bindForm() {
        const box = $('#alForm');
        box.oninput = box.onchange = e => {
          const el = e.target.closest('[data-a]'); if (!el) return;
          const k = el.dataset.a; form[k] = k === 'sym' ? el.value.toUpperCase().trim() : el.value;
          if (k === 'kind') { Object.keys(form).filter(x => x.startsWith('p_')).forEach(x => delete form[x]); if (KINDS[form.kind].sector && !form.sector) form.sector = (LP.data.metaOf(form.sym) || {}).sector || sectors()[0]; }
          LP.LS.set('alertForm', { kind: form.kind, freq: form.freq });
          if (k === 'kind' || (k === 'sym' && e.type === 'change')) { $('#alForm').innerHTML = formHtml(); }
        };
        box.onclick = async e => {
          if (!e.target.closest('#alAdd')) return;
          const K = KINDS[form.kind], params = {};
          for (const p of K.p) { const el = box.querySelector(`[data-a="p_${p.k}"]`); params[p.k] = +el.value; if (!Number.isFinite(params[p.k]) || el.value === '') return U.toast(`Nhập ${p.l.toLowerCase()}`, 'err'); }
          const sym = K.sector ? (box.querySelector('[data-a="sector"]') || {}).value : form.sym;
          if (!K.sector && !/^[A-Z0-9]{3,10}$/.test(sym || '')) return U.toast('Mã không hợp lệ', 'err');
          const btn = $('#alAdd'); btn.disabled = true;
          try {
            const a = await api('POST', '/api/alerts', { sym, kind: form.kind, params, freq: form.freq, note: form.note || '' });
            if (!K.sector) LP.data.track(sym);
            await refresh(); form.note = '';
            U.toast(`Đã tạo cảnh báo ${a.sym}: ${K.d(a.params)}${a.last_state && a.last_state.hit ? ' – điều kiện đang thỏa' : ''}`, 'ok');
            if (filter && a.sym !== filter) { location.hash = K.sector ? '#/alerts' : '#/alerts/' + a.sym; return; } // đang lọc mã khác → chuyển để thấy cảnh báo vừa tạo
          } catch (err) { U.toast('Không tạo được: ' + err.message, 'err'); }
          if (alive) draw();
        };
      }
      draw();
      poll(true);
      const off = LP.bus.on('alerts', () => { if (!alive) return; const a = document.activeElement; if (a && a.closest('#alForm')) { $('#alList').innerHTML = listHtml(); $('#alEv').innerHTML = eventsHtml(); return; } draw(); });
      return { update: () => poll(), destroy() { alive = false; off(); } };
    }
  };
})();
