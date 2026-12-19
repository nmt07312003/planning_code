/* Cảnh báo: điều kiện lưu trong database và được server (Docker) kiểm tra định kỳ – vẫn chạy khi đóng web.
   Web chỉ tạo/sửa/xóa điều kiện, hiển thị thông báo, đánh dấu đã đọc. Cảnh báo KHÔNG BAO GIỜ tự đặt lệnh. */
(function () {
  const LP = window.LP, F = LP.F, U = LP.ui, M = LP.mkt, esc = LP.esc, cls = LP.cls, $ = U.$;
  const sectors = () => [...new Set(M.UNIVERSE.map(m => m.sector))];
  // Giao diện các loại điều kiện (phải khớp server/alerts.js)
  const N = (k, l, d, o = {}) => ({ k, l, d, ...o });
  const KINDS = {
    price_above: { g: 'Price', l: 'Price reaches or rises above', p: [N('value', 'Price (VND thousands)', null, { step: 0.05 })], d: p => `Price ≥ ${F.p(p.value)}` },
    price_below: { g: 'Price', l: 'Price reaches or falls below', p: [N('value', 'Price (VND thousands)', null, { step: 0.05 })], d: p => `Price ≤ ${F.p(p.value)}` },
    pct_up: { g: 'Price', l: 'Session gain of at least', p: [N('value', '% vs reference price', 3, { step: 0.1 })], d: p => `Gain ≥ ${F.n(p.value, 1)}% this session` },
    pct_down: { g: 'Price', l: 'Session loss of at least', p: [N('value', '% vs reference price', 3, { step: 0.1 })], d: p => `Loss ≥ ${F.n(p.value, 1)}% this session` },
    vol_spike: { g: 'Volume', l: 'Volume spike', p: [N('value', 'Multiple of 20D average', 2, { step: 0.1 })], d: p => `Volume ≥ ${F.n(p.value, 1)}× 20D average` },
    rsi_up: { g: 'Indicator', l: 'RSI(14) crosses above', p: [N('value', 'Level', 30)], d: p => `RSI crosses above ${p.value}` },
    rsi_down: { g: 'Indicator', l: 'RSI(14) crosses below', p: [N('value', 'Level', 70)], d: p => `RSI crosses below ${p.value}` },
    mfi_up: { g: 'Indicator', l: 'MFI(14) crosses above', p: [N('value', 'Level', 20)], d: p => `MFI crosses above ${p.value}` },
    mfi_down: { g: 'Indicator', l: 'MFI(14) crosses below', p: [N('value', 'Level', 80)], d: p => `MFI crosses below ${p.value}` },
    price_ma_up: { g: 'Indicator', l: 'Price crosses above MA', p: [N('ma', 'MA period', 20, { set: [10, 20, 50, 200] })], d: p => `Price crosses above MA${p.ma}` },
    price_ma_down: { g: 'Indicator', l: 'Price crosses below MA', p: [N('ma', 'MA period', 20, { set: [10, 20, 50, 200] })], d: p => `Price crosses below MA${p.ma}` },
    ma_cross_up: { g: 'Indicator', l: 'Fast MA crosses above slow MA', p: [N('fast', 'MA nhanh', 20, { set: [10, 20, 50] }), N('slow', 'Slow MA', 50, { set: [20, 50, 200] })], d: p => `MA${p.fast} crosses above MA${p.slow}` },
    ma_cross_down: { g: 'Indicator', l: 'Fast MA crosses below slow MA', p: [N('fast', 'MA nhanh', 20, { set: [10, 20, 50] }), N('slow', 'Slow MA', 50, { set: [20, 50, 200] })], d: p => `MA${p.fast} crosses below MA${p.slow}` },
    foreign_buy: { g: 'Investors', l: 'Consecutive net foreign buying', p: [N('days', 'Sessions', 3)], d: p => `Net foreign buying for ${p.days} consecutive sessions` },
    foreign_sell: { g: 'Investors', l: 'Consecutive net foreign selling', p: [N('days', 'Sessions', 3)], d: p => `Net foreign selling for ${p.days} consecutive sessions` },
    sector_up: { g: 'Sector', l: 'Average sector gain of at least', sector: true, p: [N('value', '% this session', 2, { step: 0.1 })], d: p => `Average sector gain ≥ ${F.n(p.value, 1)}%` },
    sector_down: { g: 'Sector', l: 'Average sector loss of at least', sector: true, p: [N('value', '% this session', 2, { step: 0.1 })], d: p => `Average sector loss ≥ ${F.n(p.value, 1)}%` },
    event: { g: 'Event', l: 'Upcoming corporate action (ex-date)', p: [N('days', 'Days ahead', 7)], d: p => `Corporate action in the next ${p.days} days` },
    report: { g: 'Event', l: 'New quarterly financial statements available', p: [], d: () => 'New quarterly statements' }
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
    const [l, e] = await Promise.all([api('GET', 'api/alerts'), api('GET', 'api/alerts/events?limit=200')]);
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
    if (fresh.length > 3) U.toast(`+${fresh.length - 3} more alerts · open Alerts`, 'info');
    if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
      fresh.slice(-3).forEach(e => { try { new Notification('Life Planner · Alerts', { body: e.message, tag: 'lp-alert-' + e.id }); } catch { } });
    }
  }
  function renderBell() {
    const b = document.getElementById('bell'); if (!b) return;
    b.hidden = !available();
    b.classList.toggle('hot', A.unread > 0);
    b.title = A.err ? 'Failed to load alerts: ' + A.err : A.unread ? `${A.unread} unread alerts` : 'Alerts';
    b.innerHTML = U.icon('bell') + (A.unread ? `<span class="cnt">${A.unread > 99 ? '99+' : A.unread}</span>` : '');
  }
  function forSym(sym) {
    const its = A.items.filter(a => a.sym === sym), evs = A.events.filter(e => e.sym === sym);
    if (!its.length && !evs.length) return null;
    return { active: its.filter(a => a.active).length, total: its.length, unread: evs.filter(e => !e.read_at).length, last: evs[0] ? evs[0].message : '' };
  }
  LP.alerts = { state: A, poll, refresh, forSym, KINDS, available };

  // ---------- Trang ----------
  const ago = t => { if (!t) return '—'; const s = (Date.now() - new Date(t).getTime()) / 1000; return s < 90 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' hr ago' : F.dt(new Date(t).getTime() / 1000); };
  const dtx = t => t ? F.dt(new Date(t).getTime() / 1000) : '—';
  function stateHtml(a) {
    const s = a.last_state; if (!s) return '<span class="mute2">not checked yet</span>';
    if (s.err) return `<span class="down" title="${esc(s.err)}">data error</span>`;
    const K = a.kind, v = s.v;
    let cur = '';
    if (/^price_(above|below)$/.test(K)) cur = `price ${F.p(v)}`;
    else if (/^pct_/.test(K)) cur = `${F.pct(v)}`;
    else if (K === 'vol_spike') cur = `${F.n(v, 2)}× 20D average`;
    else if (/^(rsi|mfi)_/.test(K)) cur = `${K.slice(0, 3).toUpperCase()} ${F.n(v, 1)}`;
    else if (/^price_ma_/.test(K)) cur = `MA ${F.p(v)} · price ${F.p(s.close)}`;
    else if (/^ma_cross_/.test(K)) cur = `difference ${F.pct(v)}`;
    else if (/^sector_/.test(K)) cur = v == null ? 'no daily bar yet' : `Avg. ${F.pct(v)} (${s.n}/${s.of} stocks)`;
    else if (/^foreign_/.test(K)) cur = v == null ? 'insufficient data' : `${a.params.days}P: ${F.sgn(v / 1e9, 1)} B`;
    else if (K === 'event') cur = s.next ? `${esc(s.next.desc)} · ${F.day(s.next.ex)}` : 'none';
    else if (K === 'report') cur = s.last ? `Latest statements Q${Math.ceil(+s.last.fd.slice(5, 7) / 3)}/${s.last.fd.slice(0, 4)}` : '—';
    const hit = s.hit ? `<span class="badge ${s.fresh === false ? 'warn' : 'ok'}" title="${s.fresh === false ? 'Condition met on stale data or outside trading hours. No notification sent.' : 'Condition met'}">${s.fresh === false ? 'met (stale data)' : 'met'}</span>` : '';
    return `<span>${cur}</span> ${hit}<div class="small mute2">checked ${ago(s.at)}${s.day ? ' · data ' + F.day(s.day) : ''}</div>`;
  }
  LP.pages.alerts = {
    title: 'Alerts',
    render(main, arg) {
      const pre = String(arg || '').toUpperCase().trim();
      let alive = true, filter = /^[A-Z0-9]{3,10}$/.test(pre) ? pre : '', evOnly = false;
      const form = Object.assign({ sym: filter || LP.LS.get('lastStock', 'FPT'), kind: 'price_above', freq: 'session', note: '' }, LP.LS.get('alertForm', {}), filter ? { sym: filter } : {});
      if (!KINDS[form.kind]) form.kind = 'price_above';
      if (!available()) {
        main.innerHTML = `${U.pageHead('Alerts', 'Track prices, volume, indicators, foreign trading, sectors and corporate actions.')}
          ${U.card(null, U.empty('The Docker server checks alerts even when your browser is closed and stores them in the database. Start Life Planner with <b>BAT_DAU.cmd</b> to use alerts.'))}`;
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
          <div class="field"><label>Condition</label><select data-a="kind">${groups.map(g => `<optgroup label="${g}">${Object.entries(KINDS).filter(([, k]) => k.g === g).map(([id, k]) => `<option value="${id}" ${id === form.kind ? 'selected' : ''}>${k.l}</option>`).join('')}</optgroup>`).join('')}</select></div>
          ${K.sector ? `<div class="field"><label>Sector</label><select data-a="sector">${sectors().map(x => `<option value="${esc(x)}" ${x === form.sector ? 'selected' : ''}>${esc(M.sectorLabel(x))}</option>`).join('')}</select></div>`
            : `<div class="field"><label>Ticker</label><input data-a="sym" value="${esc(form.sym)}" style="text-transform:uppercase" list="alSyms" autocomplete="off"><datalist id="alSyms">${M.UNIVERSE.map(m => `<option value="${m.sym}">${esc(m.name)}</option>`).join('')}</datalist>
              ${s ? `<div class="small mute2" style="margin-top:4px">Current price ${F.p(s.close)} · ${F.pct(s.pct)} · session ${F.day(s.day)}</div>` : ''}</div>`}
          ${K.p.length ? `<div class="grid g2">${K.p.map(p => `<div class="field"><label>${p.l}</label>${pv(p)}</div>`).join('')}</div>` : ''}
          <div class="field"><label>Frequency</label><select data-a="freq"><option value="session" ${form.freq !== 'once' ? 'selected' : ''}>Once per session or event</option><option value="once" ${form.freq === 'once' ? 'selected' : ''}>Once, then disable</option></select></div>
          <div class="field"><label>Notes</label><input data-a="note" value="${esc(form.note || '')}" placeholder="Why monitor this level…"></div>
          <button class="btn pri block" id="alAdd">${U.icon('plus')} Create alert</button>
          <div class="small mute2">Price, volume, indicator and sector alerts require current session data during trading hours (09:00–15:10). Foreign trading and corporate actions are checked outside trading hours too.</div>
        </div>`;
      }
      function listHtml() {
        const its = A.items.filter(a => !filter || a.sym === filter);
        if (!its.length) return U.empty(filter ? `No alerts for <b>${esc(filter)}</b>.` : 'Create your first alert using the form on the left.');
        return `<div class="tbl"><table><thead><tr><th>Ticker / sector</th><th>Condition</th><th>Current</th><th>Frequency</th><th class="num">Last triggered</th><th></th></tr></thead><tbody>
          ${its.map(a => { const K = KINDS[a.kind] || { d: () => a.kind, sector: false }; return `<tr class="${a.active ? '' : 'off'}">
            <td class="sym">${K.sector ? `<span class="badge">${esc(M.sectorLabel(a.sym))}</span>` : `<a href="#/stock/${a.sym}">${a.sym}</a>`}</td>
            <td><b>${K.d(a.params)}</b>${a.note ? `<div class="small mute2">${esc(a.note)}</div>` : ''}</td>
            <td class="small">${a.active ? stateHtml(a) : '<span class="mute2">disabled</span>'}</td>
            <td class="small">${a.freq === 'once' ? 'once' : 'per session'}</td>
            <td class="num small">${a.last_fired ? ago(a.last_fired) : '<span class="mute2">never</span>'}</td>
            <td class="num nowrap"><label class="switch" title="${a.active ? 'Disable' : 'Enable'} alert"><input type="checkbox" data-tog="${a.id}" ${a.active ? 'checked' : ''}><i></i></label><button class="btn sm ghost" data-del="${a.id}" title="Delete alert">${U.icon('x')}</button></td></tr>`; }).join('')}
          </tbody></table></div>`;
      }
      function eventsHtml() {
        const evs = A.events.filter(e => (!filter || e.sym === filter) && (!evOnly || !e.read_at));
        if (!evs.length) return U.empty(evOnly ? 'No unread notifications.' : 'No notifications yet.');
        return `<div class="evfeed">${evs.map(e => `<div class="ev ${e.read_at ? '' : 'unread'}" data-ev="${e.id}">
          <div class="row"><b>${esc(e.message)}</b><span class="spacer"></span>${e.read_at ? '' : `<button class="btn sm ghost" data-read="${e.id}" title="Mark as read">${U.icon('check')}</button>`}</div>
          <div class="small mute2">Triggered ${dtx(e.fired_at)} · data ${e.data_time && /^\d{4}-\d\d-\d\d$/.test(e.data_time) ? F.day(e.data_time) : esc(e.data_time || '—')} · source ${esc(e.source)}${e.read_at ? ' · read ' + ago(e.read_at) : ''}${e.alert_id == null ? ' · original alert deleted' : ''}</div></div>`).join('')}</div>`;
      }
      function draw() {
        main.innerHTML = `
          ${U.pageHead('Alerts', `Docker checks every minute during trading hours and every 10 minutes outside them, even when your browser is closed. ${A.lastRun ? 'Last checked ' + ago(A.lastRun) + '.' : ''} One notification per condition per session or event.`,
            `${filter ? `<a class="btn" href="#/alerts">View all</a>` : ''}<button class="btn" id="alCheck">${U.icon('refresh')} Check now</button>${'Notification' in window && Notification.permission === 'default' ? '<button class="btn" id="alNotif">Enable browser notifications</button>' : ''}`)}
          <div class="grid gside">
            ${U.card('Create alert', '<div id="alForm"></div>')}
            <div class="stack">
              ${U.card(`Alert conditions${filter ? ' · ' + esc(filter) : ''}`, '<div id="alList"></div>', { flush: true, actions: `<span class="small mute2">${A.items.filter(a => a.active).length} active / ${A.items.length}</span>` })}
              ${U.card('Notifications', '<div id="alEv"></div>', { flush: true, actions: U.seg('evf', [['all', 'All'], ['unread', `Unread (${A.unread})`]], evOnly ? 'unread' : 'all') + (A.unread ? '<button class="btn sm" id="alReadAll">Mark all as read</button>' : '') })}
            </div>
          </div>
          <div class="mt">${U.note('Alerts report market data and <b>never place orders</b>, even in paper trading. Public data may lag by a few minutes. Prices and indicators use adjusted daily bars.')}</div>`;
        $('#alForm').innerHTML = formHtml(); bindForm();
        $('#alList').innerHTML = listHtml(); $('#alEv').innerHTML = eventsHtml();
        $('#alCheck').onclick = async e => { e.target.disabled = true; try { const r = await api('POST', 'api/alerts/check', {}); await refresh(); U.toast(r.skipped ? 'Check in progress. Try again in a few seconds.' : `Checked ${r.checked} conditions, ${r.fired} new notifications`, 'ok'); } catch (err) { U.toast('Error: ' + err.message, 'err'); } if (alive) draw(); };
        const nb = $('#alNotif'); if (nb) nb.onclick = () => Notification.requestPermission().then(() => draw());
        U.onSeg(main, 'evf', v => { evOnly = v === 'unread'; $('#alEv').innerHTML = eventsHtml(); });
        const ra = $('#alReadAll'); if (ra) ra.onclick = async () => { try { await api('POST', 'api/alerts/events/read', { all: true }); await refresh(); } catch (err) { U.toast('Error: ' + err.message, 'err'); } };
        $('#alList').onclick = async e => {
          const d = e.target.closest('[data-del]'); if (!d) return;
          const a = A.items.find(x => x.id === +d.dataset.del); if (!a || !confirm(`Delete alert "${a.sym}: ${(KINDS[a.kind] || { d: () => a.kind }).d(a.params)}"? Existing notifications will be kept.`)) return;
          try { await api('DELETE', 'api/alerts/' + a.id); await refresh(); U.toast('Alert deleted', 'ok'); } catch (err) { U.toast('Error: ' + err.message, 'err'); }
        };
        $('#alList').onchange = async e => {
          const t = e.target.closest('[data-tog]'); if (!t) return;
          try { await api('PUT', 'api/alerts/' + t.dataset.tog, { active: t.checked }); await refresh(); } catch (err) { U.toast('Error: ' + err.message, 'err'); t.checked = !t.checked; }
        };
        $('#alEv').onclick = async e => {
          const r = e.target.closest('[data-read]'); if (!r) return;
          try { await api('POST', 'api/alerts/events/read', { ids: [+r.dataset.read] }); await refresh(); } catch (err) { U.toast('Error: ' + err.message, 'err'); }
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
          for (const p of K.p) { const el = box.querySelector(`[data-a="p_${p.k}"]`); params[p.k] = +el.value; if (!Number.isFinite(params[p.k]) || el.value === '') return U.toast(`Enter ${p.l.toLowerCase()}`, 'err'); }
          const sym = K.sector ? (box.querySelector('[data-a="sector"]') || {}).value : form.sym;
          if (!K.sector && !/^[A-Z0-9]{3,10}$/.test(sym || '')) return U.toast('Invalid ticker', 'err');
          const btn = $('#alAdd'); btn.disabled = true;
          try {
            const a = await api('POST', 'api/alerts', { sym, kind: form.kind, params, freq: form.freq, note: form.note || '' });
            if (!K.sector) LP.data.track(sym);
            await refresh(); form.note = '';
            U.toast(`Alert created ${a.sym}: ${K.d(a.params)}${a.last_state && a.last_state.hit ? ' – condition currently met' : ''}`, 'ok');
            if (filter && a.sym !== filter) { location.hash = K.sector ? '#/alerts' : '#/alerts/' + a.sym; return; } // đang lọc mã khác → chuyển để thấy cảnh báo vừa tạo
          } catch (err) { U.toast('Could not create alert: ' + err.message, 'err'); }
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
