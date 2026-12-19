'use strict';
/* Cảnh báo chạy trong server (Docker): vẫn kiểm tra khi đã đóng web, lưu vào PostgreSQL.
   - Mỗi cảnh báo lưu: mã, điều kiện, tham số, tần suất, ghi chú, trạng thái gần nhất.
   - Mỗi lần kích hoạt lưu: thời điểm, dữ liệu lúc kích hoạt, nguồn, thời điểm dữ liệu, trạng thái đã đọc.
   - Chống gửi trùng: UNIQUE(alert_id, period) – period là phiên (giá/chỉ báo), ngày dữ liệu (khối ngoại),
     mã sự kiện (sự kiện quyền) hoặc kỳ báo cáo (BCTC).
   - Cảnh báo giá/chỉ báo chỉ kích hoạt trong giờ giao dịch và khi nến hôm nay đã có – không bắn lại dữ liệu phiên cũ.
   - Không bao giờ tự đặt lệnh: cảnh báo chỉ là thông báo dữ kiện. */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS alerts (
  id           bigserial PRIMARY KEY,
  sym          text NOT NULL,
  kind         text NOT NULL,
  params       jsonb NOT NULL DEFAULT '{}',
  freq         text NOT NULL DEFAULT 'session',
  note         text NOT NULL DEFAULT '',
  active       boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  last_checked timestamptz,
  last_state   jsonb,
  last_fired   timestamptz
);
CREATE TABLE IF NOT EXISTS alert_events (
  id         bigserial PRIMARY KEY,
  alert_id   bigint REFERENCES alerts(id) ON DELETE SET NULL,
  sym        text NOT NULL,
  kind       text NOT NULL,
  period     text NOT NULL,
  message    text NOT NULL,
  data       jsonb NOT NULL DEFAULT '{}',
  source     text NOT NULL,
  data_time  text,
  fired_at   timestamptz NOT NULL DEFAULT now(),
  read_at    timestamptz,
  UNIQUE (alert_id, period)
);
CREATE INDEX IF NOT EXISTS alert_events_id_idx ON alert_events (id DESC);`;

const httpErr = (status, msg) => Object.assign(new Error(msg), { status });
const VN = 7 * 3600e3;
const vnNow = () => new Date(Date.now() + VN);
const vnToday = () => vnNow().toISOString().slice(0, 10);
const dayKey = sec => new Date(sec * 1000 + VN).toISOString().slice(0, 10);
const dmy = k => k ? k.split('-').reverse().join('/') : '—';
const fx = (x, d = 2) => x == null || !Number.isFinite(x) ? '—' : x.toFixed(d);
const ty = x => fx(x / 1e9, 1) + ' B';
// Giờ được phép kích hoạt cảnh báo giá: T2–T6, 09:00–15:10 (gồm ATC); ngày lễ không có nến mới nên không kích hoạt
function liveWindow() { const d = vnNow(), w = d.getUTCDay(), m = d.getUTCHours() * 60 + d.getUTCMinutes(); return w > 0 && w < 6 && m >= 540 && m <= 910; }

// ---------- Định nghĩa điều kiện ----------
const SRC_PRICE = 'VNDirect dchart (daily bars)', SRC_FLOW = 'VNDirect finfo (foreign trading)', SRC_EVT = 'VNDirect finfo (corporate actions)', SRC_FS = 'VNDirect finfo (financial statements)';
const P = {
  value: (min, max) => ({ value: { min, max } }), ma: { ma: { set: [10, 20, 50, 200] } }, pair: { fast: { set: [10, 20, 50] }, slow: { set: [20, 50, 200] } },
  days: (min, max) => ({ days: { min, max } })
};
const cross = (a, b, i, up) => a[i - 1] != null && b[i - 1] != null && a[i] != null && b[i] != null && (up ? a[i - 1] < b[i - 1] && a[i] >= b[i] : a[i - 1] > b[i - 1] && a[i] <= b[i]);
const lvl = (a, v, i, up) => a[i - 1] != null && a[i] != null && (up ? a[i - 1] < v && a[i] >= v : a[i - 1] > v && a[i] <= v);
const KINDS = {
  price_above: { need: 'bars', params: P.value(0.001, 1e6), eval: (x, p) => ({ v: x.close, hit: x.close >= p.value, msg: `price ${fx(x.close)} ≥ ${fx(p.value)}` }) },
  price_below: { need: 'bars', params: P.value(0.001, 1e6), eval: (x, p) => ({ v: x.close, hit: x.close <= p.value, msg: `price ${fx(x.close)} ≤ ${fx(p.value)}` }) },
  pct_up: { need: 'bars', params: P.value(0.1, 50), eval: (x, p) => ({ v: x.pct, hit: x.pct != null && x.pct >= p.value, msg: `up ${fx(x.pct)}% vs previous close (threshold +${fx(p.value, 1)}%)` }) },
  pct_down: { need: 'bars', params: P.value(0.1, 50), eval: (x, p) => ({ v: x.pct, hit: x.pct != null && x.pct <= -p.value, msg: `down ${fx(x.pct)}% vs previous close (threshold −${fx(p.value, 1)}%)` }) },
  vol_spike: { need: 'bars', params: P.value(1, 50), eval: (x, p) => ({ v: x.rvol, hit: x.rvol != null && x.rvol >= p.value, msg: `volume ${fx(x.rvol)}× 20-day average (threshold ${fx(p.value, 1)}×)` }) },
  rsi_up: { need: 'bars', params: P.value(1, 99), eval: (x, p) => { const a = x.rsi(); return { v: a[x.n], hit: lvl(a, p.value, x.n, true), msg: `RSI(14) crosses above ${fx(p.value, 0)}: ${fx(a[x.n - 1], 1)} → ${fx(a[x.n], 1)}` }; } },
  rsi_down: { need: 'bars', params: P.value(1, 99), eval: (x, p) => { const a = x.rsi(); return { v: a[x.n], hit: lvl(a, p.value, x.n, false), msg: `RSI(14) crosses below ${fx(p.value, 0)}: ${fx(a[x.n - 1], 1)} → ${fx(a[x.n], 1)}` }; } },
  mfi_up: { need: 'bars', params: P.value(1, 99), eval: (x, p) => { const a = x.mfi(); return { v: a[x.n], hit: lvl(a, p.value, x.n, true), msg: `MFI(14) crosses above ${fx(p.value, 0)}: ${fx(a[x.n - 1], 1)} → ${fx(a[x.n], 1)}` }; } },
  mfi_down: { need: 'bars', params: P.value(1, 99), eval: (x, p) => { const a = x.mfi(); return { v: a[x.n], hit: lvl(a, p.value, x.n, false), msg: `MFI(14) crosses below ${fx(p.value, 0)}: ${fx(a[x.n - 1], 1)} → ${fx(a[x.n], 1)}` }; } },
  price_ma_up: { need: 'bars', params: P.ma, eval: (x, p) => { const m = x.sma(p.ma); return { v: m[x.n], hit: cross(x.c, m, x.n, true), msg: `price crossed above MA${p.ma}: ${fx(x.close)} ≥ ${fx(m[x.n])}` }; } },
  price_ma_down: { need: 'bars', params: P.ma, eval: (x, p) => { const m = x.sma(p.ma); return { v: m[x.n], hit: cross(x.c, m, x.n, false), msg: `price crossed below MA${p.ma}: ${fx(x.close)} ≤ ${fx(m[x.n])}` }; } },
  ma_cross_up: { need: 'bars', params: P.pair, eval: (x, p) => { const a = x.sma(p.fast), b = x.sma(p.slow); return { v: a[x.n] != null && b[x.n] ? (a[x.n] / b[x.n] - 1) * 100 : null, hit: cross(a, b, x.n, true), msg: `MA${p.fast} crosses above MA${p.slow}: ${fx(a[x.n])} ≥ ${fx(b[x.n])}` }; } },
  ma_cross_down: { need: 'bars', params: P.pair, eval: (x, p) => { const a = x.sma(p.fast), b = x.sma(p.slow); return { v: a[x.n] != null && b[x.n] ? (a[x.n] / b[x.n] - 1) * 100 : null, hit: cross(a, b, x.n, false), msg: `MA${p.fast} crosses below MA${p.slow}: ${fx(a[x.n])} ≤ ${fx(b[x.n])}` }; } },
  sector_up: { need: 'sector', params: P.value(0.1, 20) },
  sector_down: { need: 'sector', params: P.value(0.1, 20) },
  foreign_buy: { need: 'flow', params: P.days(1, 20), eval: (x, p) => streak(x, p, 1) },
  foreign_sell: { need: 'flow', params: P.days(1, 20), eval: (x, p) => streak(x, p, -1) },
  event: { need: 'event', params: P.days(1, 30) },
  report: { need: 'report', params: {} }
};
function streak(x, p, sign) {
  const rows = (x.flow || []).filter(r => r.fn != null), last = rows.slice(-p.days);
  if (last.length < p.days) return { v: null, hit: false, msg: 'insufficient foreign trading data', day: null };
  const sum = last.reduce((a, r) => a + r.fn, 0), ok = last.every(r => Math.sign(r.fn) === sign);
  let k = 0; for (let i = rows.length - 1; i >= 0 && Math.sign(rows[i].fn) === sign; i--) k++;
  return { v: sum, hit: ok, day: last[last.length - 1].d, msg: `net foreign ${sign > 0 ? 'buying' : 'selling'} for ${k} consecutive sessions (threshold ${p.days}), ${p.days} most recent sessions ${sign > 0 ? '+' : ''}${ty(sum)}` };
}
const EVT_TYPES = new Set(['DIVIDEND', 'STOCKDIV', 'KINDDIV', 'ISSUE', 'RIGHT', 'meetingRight', 'BONUS']);

function cleanParams(kind, params) {
  const spec = KINDS[kind].params, out = {};
  for (const [k, s] of Object.entries(spec)) {
    const v = Number(params && params[k]);
    if (!Number.isFinite(v)) throw httpErr(400, `missing parameter ${k}`);
    if (s.set && !s.set.includes(v)) throw httpErr(400, `parameter ${k} is invalid`);
    if (s.min != null && (v < s.min || v > s.max)) throw httpErr(400, `parameter ${k} must be between ${s.min} to ${s.max}`);
    out[k] = v;
  }
  if (kind.startsWith('ma_cross') && out.fast >= out.slow) throw httpErr(400, 'Fast MA must be shorter than slow MA');
  return out;
}

module.exports = function createAlerts({ pool, dailyBars, finfo, IND, SECTORS = {}, sectorLabel = key => key, log }) {
  let running = null, lastRun = 0, lastFull = 0, ready = false;

  // ---------- Dữ liệu theo mã (lười, dùng chung trong một lượt) ----------
  function barCtx(bars) {
    const n = bars.length - 1; if (n < 1) return null;
    const c = bars.map(b => b.close), last = bars[n], prev = bars[n - 1];
    const hist = bars.slice(Math.max(0, n - 20), n), avg20 = hist.length ? hist.reduce((a, b) => a + b.volume, 0) / hist.length : null;
    const memo = {};
    return {
      bars, n, c, close: last.close, day: dayKey(last.time), pct: prev.close ? (last.close / prev.close - 1) * 100 : null,
      volume: last.volume, rvol: avg20 ? last.volume / avg20 : null,
      rsi: () => memo.rsi || (memo.rsi = IND.rsi(c)), mfi: () => memo.mfi || (memo.mfi = IND.mfi(bars)),
      sma: k => memo['s' + k] || (memo['s' + k] = IND.sma(c, k))
    };
  }

  async function evaluate(list) {
    const today = vnToday(), live = liveWindow();
    const syms = k => [...new Set(list.filter(a => KINDS[a.kind].need === k).map(a => a.sym))];
    const ctx = new Map(), errs = {};
    const barSyms = new Set(syms('bars')); for (const sec of syms('sector')) (SECTORS[sec] || []).forEach(s => barSyms.add(s));
    await Promise.all([...barSyms].map(async s => { try { const b = await dailyBars(s); const x = barCtx(b); if (x) ctx.set(s, x); else errs[s] = 'no data'; } catch (e) { errs[s] = e.message; } }));
    let flows = {}, evts = [], fs = {};
    const fl = syms('flow'), ev = syms('event'), rp = syms('report');
    if (fl.length) try { flows = (await finfo.investors(new URLSearchParams({ codes: fl.join(','), from: finfo.addDays(today, -45), to: today }))).items; } catch (e) { fl.forEach(s => { errs[s] = e.message; }); }
    if (ev.length) try { evts = (await finfo.events(new URLSearchParams({ codes: ev.join(','), from: today, to: finfo.addDays(today, 30) }))).items; } catch (e) { ev.forEach(s => { errs[s] = e.message; }); }
    if (rp.length) try { fs = (await finfo.statements(new URLSearchParams({ codes: rp.join(','), type: 'Q', set: 'core', years: '2' }))).items; } catch (e) { rp.forEach(s => { errs[s] = e.message; }); }

    let fired = 0;
    for (const a of list) {
      const K = KINDS[a.kind]; let st = { at: Date.now() }, fire = null;
      try {
        if (errs[a.sym]) st.err = errs[a.sym];
        else if (K.need === 'bars') {
          const x = ctx.get(a.sym); if (!x) throw new Error('no data');
          const r = K.eval(x, a.params), fresh = live && x.day === today;
          st = { ...st, v: r.v, hit: !!r.hit, day: x.day, fresh, close: x.close, pct: x.pct };
          if (r.hit && fresh) fire = { period: x.day, msg: r.msg, data: { close: x.close, pct: x.pct, rvol: x.rvol, v: r.v }, source: SRC_PRICE, dataTime: x.day };
        } else if (K.need === 'sector') {
          // % trung bình cộng các mã của ngành có nến hôm nay (so với giá đóng cửa phiên trước)
          const mem = SECTORS[a.sym] || [], xs = mem.map(s => ctx.get(s)).filter(x => x && x.day === today && x.pct != null);
          const avg = xs.length ? xs.reduce((s, x) => s + x.pct, 0) / xs.length : null, up = a.kind === 'sector_up';
          const enough = xs.length >= Math.max(2, Math.ceil(mem.length / 2)), hit = avg != null && (up ? avg >= a.params.value : avg <= -a.params.value);
          st = { ...st, v: avg, hit, day: xs.length ? today : null, fresh: live && enough, n: xs.length, of: mem.length };
          if (hit && live && enough) fire = { period: today, msg: `average ${xs.length}/${mem.length} tickers ${up ? 'up' : 'down'} ${fx(avg)}% this session (threshold ${up ? '+' : '−'}${fx(a.params.value, 1)}%)`, data: { avg, n: xs.length }, source: SRC_PRICE, dataTime: today };
        } else if (K.need === 'flow') {
          const r = K.eval({ flow: flows[a.sym] }, a.params);
          const recent = r.day && r.day >= finfo.addDays(today, -6);
          st = { ...st, v: r.v, hit: !!r.hit, day: r.day, fresh: !!recent };
          if (r.hit && recent) fire = { period: r.day, msg: r.msg, data: { sum: r.v }, source: SRC_FLOW, dataTime: r.day };
        } else if (K.need === 'event') {
          const lim = finfo.addDays(today, a.params.days);
          const up = evts.filter(e => e.code === a.sym && EVT_TYPES.has(e.type) && e.ex && e.ex >= today && e.ex <= lim);
          st = { ...st, v: up.length, hit: up.length > 0, day: today, fresh: true, next: up[0] ? { desc: up[0].desc, ex: up[0].ex } : null };
          for (const e of up) {
            const ok = await fireOne(a, { period: 'evt:' + e.id, msg: `${e.desc} – ex-date ${dmy(e.ex)}${e.note ? ': ' + e.note : ''}`, data: e, source: SRC_EVT, dataTime: e.disc });
            if (ok) { fired++; if (a.freq === 'once') break; }
          }
        } else if (K.need === 'report') {
          const per = (fs[a.sym] && fs[a.sym].periods) || [], last = per[per.length - 1];
          const created = new Date(a.created_at).toISOString().slice(0, 10);
          st = { ...st, v: null, hit: false, day: last ? last.fd : null, fresh: true, last: last ? { fd: last.fd, pub: last.pub } : null };
          if (last && last.pub && last.pub >= created) { const [y, m] = last.fd.split('-'); fire = { period: 'fs:' + last.fd, msg: `reported results for quarter ${Math.ceil(+m / 3)}/${y} (recorded on ${dmy(last.pub)})`, data: last, source: SRC_FS, dataTime: last.pub }; st.hit = true; }
        }
      } catch (e) { st.err = e.message; }
      if (fire && await fireOne(a, fire)) fired++;
      await pool.query('UPDATE alerts SET last_checked = now(), last_state = $2 WHERE id = $1', [a.id, JSON.stringify(st)]);
    }
    return fired;
  }
  async function fireOne(a, f) {
    const r = await pool.query(`INSERT INTO alert_events (alert_id, sym, kind, period, message, data, source, data_time) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      ON CONFLICT (alert_id, period) DO NOTHING RETURNING id`, [a.id, a.sym, a.kind, f.period, `${sectorLabel(a.sym)}: ${f.msg}`, JSON.stringify(f.data || {}), f.source, f.dataTime || null]);
    if (!r.rowCount) return false;
    await pool.query(`UPDATE alerts SET last_fired = now(), active = CASE WHEN freq = 'once' THEN false ELSE active END WHERE id = $1`, [a.id]);
    log(`alert #${a.id} fired: ${a.sym} ${a.kind} (${f.period})`);
    return true;
  }

  async function run(onlyId) {
    if (!ready) return { skipped: 'db' };
    if (running) { await running.catch(() => { }); if (!onlyId) return { skipped: 'busy' }; }
    running = (async () => {
      const r = await pool.query(`SELECT * FROM alerts WHERE active ${onlyId ? 'AND id = $1' : ''} ORDER BY id`, onlyId ? [onlyId] : []);
      const fired = r.rows.length ? await evaluate(r.rows) : 0;
      lastRun = Date.now(); if (!onlyId) lastFull = lastRun;
      return { checked: r.rows.length, fired };
    })();
    try { return await running; } finally { running = null; }
  }
  // Trong giờ giao dịch kiểm tra mỗi phút; ngoài giờ 10 phút một lần (khối ngoại, sự kiện, BCTC cập nhật cuối ngày)
  setInterval(() => {
    if (!ready || running) return;
    if (liveWindow() || Date.now() - lastFull >= 10 * 60e3) run().catch(e => log('alert run error:', e.message));
  }, 60e3).unref();

  // ---------- API ----------
  const ID_RE = /^\d{1,15}$/, SYM_RE = /^[A-Z0-9]{1,10}$/;
  const rowOut = a => ({ id: Number(a.id), sym: a.sym, kind: a.kind, params: a.params, freq: a.freq, note: a.note, active: a.active,
    created_at: a.created_at, updated_at: a.updated_at, last_checked: a.last_checked, last_state: a.last_state, last_fired: a.last_fired });
  const evOut = e => ({ id: Number(e.id), alert_id: e.alert_id == null ? null : Number(e.alert_id), sym: e.sym, kind: e.kind, period: e.period, message: e.message, data: e.data, source: e.source, data_time: e.data_time, fired_at: e.fired_at, read_at: e.read_at });
  async function unread() { return Number((await pool.query('SELECT count(*) AS n FROM alert_events WHERE read_at IS NULL')).rows[0].n); }

  async function handle(req, res, u, { sendJSON, readBody }) {
    const p = u.pathname, m = req.method;
    if (!p.startsWith('/api/alerts')) return false;
    if (!ready) { sendJSON(res, 503, { error: 'database not ready' }); return true; }
    if (p === '/api/alerts' && m === 'GET') {
      const r = await pool.query('SELECT * FROM alerts ORDER BY active DESC, id DESC');
      sendJSON(res, 200, { items: r.rows.map(rowOut), unread: await unread(), last_run: lastRun || null, live: liveWindow() }); return true;
    }
    if (p === '/api/alerts' && m === 'POST') {
      const b = await readBody(req), kind = String(b.kind || '');
      if (!KINDS[kind]) throw httpErr(400, 'invalid condition');
      const sec = KINDS[kind].need === 'sector', sym = sec ? String(b.sym || '').trim() : String(b.sym || '').toUpperCase().trim();
      if (sec ? !SECTORS[sym] : !SYM_RE.test(sym)) throw httpErr(400, sec ? 'invalid sector' : 'invalid ticker');
      const params = cleanParams(kind, b.params), freq = b.freq === 'once' ? 'once' : 'session', note = String(b.note || '').slice(0, 300);
      const n = Number((await pool.query('SELECT count(*) AS n FROM alerts')).rows[0].n);
      if (n > 500) throw httpErr(400, 'too many alerts (maximum 500)');
      const r = await pool.query('INSERT INTO alerts (sym, kind, params, freq, note) VALUES ($1,$2,$3,$4,$5) RETURNING *', [sym, kind, JSON.stringify(params), freq, note]);
      await run(r.rows[0].id).catch(e => log('alert check error:', e.message));
      const x = await pool.query('SELECT * FROM alerts WHERE id = $1', [r.rows[0].id]);
      sendJSON(res, 200, rowOut(x.rows[0])); return true;
    }
    if (p === '/api/alerts/check' && m === 'POST') { sendJSON(res, 200, await run()); return true; }
    if (p === '/api/alerts/events' && m === 'GET') {
      const lim = Math.max(1, Math.min(500, Number(u.searchParams.get('limit')) || 100)), only = u.searchParams.get('unread') === '1';
      const since = Number(u.searchParams.get('since')) || 0;
      const r = await pool.query(`SELECT * FROM alert_events WHERE id > $1 ${only ? 'AND read_at IS NULL' : ''} ORDER BY id DESC LIMIT $2`, [since, lim]);
      sendJSON(res, 200, { items: r.rows.map(evOut), unread: await unread() }); return true;
    }
    if (p === '/api/alerts/events/read' && m === 'POST') {
      const b = await readBody(req);
      if (b.all) await pool.query('UPDATE alert_events SET read_at = now() WHERE read_at IS NULL');
      else { const ids = (Array.isArray(b.ids) ? b.ids : []).map(Number).filter(x => Number.isInteger(x) && x > 0).slice(0, 1000); if (ids.length) await pool.query('UPDATE alert_events SET read_at = now() WHERE id = ANY($1::bigint[]) AND read_at IS NULL', [ids]); }
      sendJSON(res, 200, { unread: await unread() }); return true;
    }
    const mm = p.match(/^\/api\/alerts\/(\d+)$/);
    if (mm && ID_RE.test(mm[1])) {
      const id = Number(mm[1]);
      const cur = (await pool.query('SELECT * FROM alerts WHERE id = $1', [id])).rows[0];
      if (!cur) throw httpErr(404, 'alert not found');
      if (m === 'DELETE') { await pool.query('DELETE FROM alerts WHERE id = $1', [id]); sendJSON(res, 200, { id, deleted: true }); return true; }
      if (m === 'PUT') {
        const b = await readBody(req);
        const params = b.params ? cleanParams(cur.kind, b.params) : cur.params;
        const freq = b.freq ? (b.freq === 'once' ? 'once' : 'session') : cur.freq;
        const note = b.note != null ? String(b.note).slice(0, 300) : cur.note;
        const act = typeof b.active === 'boolean' ? b.active : cur.active;
        await pool.query('UPDATE alerts SET params = $2, freq = $3, note = $4, active = $5, updated_at = now() WHERE id = $1', [id, JSON.stringify(params), freq, note, act]);
        if (act) await run(id).catch(e => log('alert check error:', e.message));
        sendJSON(res, 200, rowOut((await pool.query('SELECT * FROM alerts WHERE id = $1', [id])).rows[0])); return true;
      }
    }
    sendJSON(res, 404, { error: 'not found' }); return true;
  }

  return {
    SCHEMA,
    async init() { await pool.query(SCHEMA); ready = true; setTimeout(() => run().catch(e => log('alert run error:', e.message)), 5000); },
    async prune() { const r = await pool.query(`DELETE FROM alert_events WHERE fired_at < now() - interval '180 days'`); return r.rowCount; },
    handle, run, liveWindow
  };
};
