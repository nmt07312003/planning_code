'use strict';
/* Server cho Life Planner | Investment
   - Phục vụ web tĩnh (index.html, css, js) – luôn kiểm tra bản mới, không cần Ctrl+F5.
   - API lưu dữ liệu cá nhân vào PostgreSQL: bảng kv (khóa → JSON) + kv_history (các phiên bản cũ để cứu dữ liệu).
     Mỗi khóa mang mốc thời gian sửa; bản mới hơn thắng, bản cũ không ghi đè được bản mới.
   - Proxy dữ liệu thị trường (VNDirect) có cache, gộp request trùng và giới hạn số request song song.
   - Dữ liệu cơ bản, khối ngoại/tự doanh, sự kiện quyền (finfo.js) và cảnh báo chạy nền (alerts.js).
   - Chỉ nhận yêu cầu từ localhost (chặn trang web lạ gửi lệnh ghi vào dữ liệu của bạn). */
const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const vm = require('vm');
const { Pool, Client } = require('pg');
const finfo = require('./finfo');
const createAlerts = require('./alerts');

const PORT = Number(process.env.PORT) || 8080;
const WEB = path.resolve(process.env.WEB_DIR || '/srv/web');
const UPSTREAM = process.env.MARKET_UPSTREAM || 'https://dchart-api.vndirect.com.vn/dchart/history';
const MAX_BODY = 10 * 1024 * 1024;
const log = (...a) => console.log(new Date().toISOString(), ...a);
const httpErr = (status, msg) => Object.assign(new Error(msg), { status });

// ================= Database =================
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 30000 });
pool.on('error', e => log('pg pool error:', e.message));
let dbReady = false;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS kv (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  version    integer NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS kv_history (
  id          bigserial PRIMARY KEY,
  key         text NOT NULL,
  value       jsonb NOT NULL,
  updated_at  timestamptz NOT NULL,
  replaced_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS kv_history_key_idx ON kv_history (key, id DESC);`;

// Trong Life Planner, Đầu tư dùng chung PostgreSQL với Lịch nhưng có database riêng.
// Lần chạy đầu database chưa có: tạo nó qua database "postgres" mặc định (không động vào database khác).
async function ensureDatabase() {
  const url = new URL(process.env.DATABASE_URL);
  const name = decodeURIComponent(url.pathname.slice(1));
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(name)) throw new Error('invalid database name in DATABASE_URL');
  url.pathname = '/postgres';
  const c = new Client({ connectionString: url.toString() });
  await c.connect();
  try {
    const r = await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (!r.rowCount) { await c.query(`CREATE DATABASE "${name}"`); log('created database', name); }
  } catch (e) { if (e.code !== '42P04') throw e; } // 42P04: vừa được tạo cùng lúc
  finally { await c.end().catch(() => { }); }
}
async function initDb() {
  for (let i = 1; ; i++) {
    try { await pool.query(SCHEMA); await alerts.init(); dbReady = true; log('database ready'); await prune(); return; }
    catch (e) {
      log(`database not ready (${e.message}), retry #${i}`);
      if (e.code === '3D000') await ensureDatabase().catch(e2 => log('cannot create database:', e2.message)); // 3D000: database chưa tồn tại
      await new Promise(r => setTimeout(r, Math.min(10000, 1000 * i)));
    }
  }
}
// Giữ tối đa 50 phiên bản cũ mỗi khóa, không quá 90 ngày
async function prune() {
  const r = await pool.query(`DELETE FROM kv_history WHERE replaced_at < now() - interval '90 days'
    OR id IN (SELECT id FROM (SELECT id, row_number() OVER (PARTITION BY key ORDER BY id DESC) AS rn FROM kv_history) x WHERE rn > 50)`);
  if (r.rowCount) log('pruned history rows:', r.rowCount);
  const e = await alerts.prune(); if (e) log('pruned alert events:', e);
}
setInterval(() => { if (dbReady) prune().catch(e => log('prune error:', e.message)); }, 6 * 3600e3).unref();

const TS = 'round(extract(epoch from updated_at) * 1000)::bigint';
const KEY_RE = /^[A-Za-z0-9_.-]{1,100}$/;
const clampTs = ts => Number.isFinite(ts) && ts > 0 ? Math.min(ts, Date.now() + 60000) : Date.now();

async function tx(fn) {
  const c = await pool.connect();
  try { await c.query('BEGIN'); const r = await fn(c); await c.query('COMMIT'); return r; }
  catch (e) { await c.query('ROLLBACK').catch(() => { }); throw e; }
  finally { c.release(); }
}
async function kvList() {
  const r = await pool.query(`SELECT key, value, ${TS} AS ts FROM kv ORDER BY key`);
  return r.rows.map(x => ({ key: x.key, value: x.value, updated_at: Number(x.ts) }));
}
async function kvGet(key) {
  const r = await pool.query(`SELECT key, value, ${TS} AS ts FROM kv WHERE key = $1`, [key]);
  return r.rows[0] ? { key, value: r.rows[0].value, updated_at: Number(r.rows[0].ts) } : null;
}
function kvPut(key, value, ts) {
  ts = clampTs(ts);
  const json = JSON.stringify(value);
  return tx(async c => {
    const cur = (await c.query(`SELECT value, updated_at, ${TS} AS ts, value = $2::jsonb AS same FROM kv WHERE key = $1 FOR UPDATE`, [key, json])).rows[0];
    if (cur && Number(cur.ts) > ts) return { key, skipped: true, updated_at: Number(cur.ts), value: cur.value }; // database có bản mới hơn
    if (cur && cur.same) { // cùng nội dung: chỉ cập nhật mốc thời gian, không tạo phiên bản lịch sử
      if (ts > Number(cur.ts)) await c.query('UPDATE kv SET updated_at = to_timestamp($2 / 1000.0) WHERE key = $1', [key, ts]);
      return { key, unchanged: true, updated_at: Math.max(ts, Number(cur.ts)) };
    }
    if (cur) await c.query('INSERT INTO kv_history (key, value, updated_at) VALUES ($1, $2::jsonb, $3)', [key, JSON.stringify(cur.value), cur.updated_at]);
    await c.query(`INSERT INTO kv (key, value, updated_at) VALUES ($1, $2::jsonb, to_timestamp($3 / 1000.0))
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at, version = kv.version + 1`, [key, json, ts]);
    return { key, updated_at: ts };
  });
}
function kvDelete(key, ts) {
  ts = clampTs(ts);
  return tx(async c => {
    const cur = (await c.query(`SELECT value, updated_at, ${TS} AS ts FROM kv WHERE key = $1 FOR UPDATE`, [key])).rows[0];
    if (!cur) return { key, deleted: false };
    if (Number(cur.ts) > ts) return { key, skipped: true, updated_at: Number(cur.ts), value: cur.value };
    await c.query('INSERT INTO kv_history (key, value, updated_at) VALUES ($1, $2::jsonb, $3)', [key, JSON.stringify(cur.value), cur.updated_at]);
    await c.query('DELETE FROM kv WHERE key = $1', [key]);
    return { key, deleted: true };
  });
}
// Khôi phục từ file sao lưu: thay toàn bộ (bản hiện tại được cất vào lịch sử)
function kvReplaceAll(items, ts) {
  if (!items || typeof items !== 'object' || Array.isArray(items)) throw httpErr(400, 'items must be an object');
  const keys = Object.keys(items); if (keys.some(k => !KEY_RE.test(k))) throw httpErr(400, 'bad key');
  ts = clampTs(ts);
  return tx(async c => {
    await c.query('INSERT INTO kv_history (key, value, updated_at) SELECT key, value, updated_at FROM kv');
    await c.query('DELETE FROM kv');
    for (const k of keys) await c.query('INSERT INTO kv (key, value, updated_at) VALUES ($1, $2::jsonb, to_timestamp($3 / 1000.0))', [k, JSON.stringify(items[k]), ts]);
    return { replaced: keys.length, updated_at: ts };
  });
}
async function kvHistory(key) {
  const r = await pool.query(`SELECT id, value, ${TS} AS ts, round(extract(epoch from replaced_at) * 1000)::bigint AS replaced FROM kv_history WHERE key = $1 ORDER BY id DESC LIMIT 50`, [key]);
  return r.rows.map(x => ({ id: Number(x.id), value: x.value, updated_at: Number(x.ts), replaced_at: Number(x.replaced) }));
}

// ================= Proxy dữ liệu thị trường =================
const mcache = new Map(), minflight = new Map(), mstats = { hit: 0, miss: 0, err: 0 };
let upActive = 0; const upWait = [];
const upAcquire = () => upActive < 8 ? (upActive++, Promise.resolve()) : new Promise(r => upWait.push(r));
const upRelease = () => { const n = upWait.shift(); if (n) n(); else upActive--; };

function marketHistory(q) {
  const resolution = q.get('resolution') || '', symbol = (q.get('symbol') || '').toUpperCase();
  const from = Math.floor(Number(q.get('from'))), to = Math.ceil(Number(q.get('to')));
  if (!/^(1|5|15|30|60|D)$/.test(resolution) || !/^[A-Z0-9]{1,12}$/.test(symbol) || !Number.isFinite(from) || !Number.isFinite(to) || to < from) throw httpErr(400, 'bad params');
  const key = `${resolution}|${symbol}|${from}|${to}`, hit = mcache.get(key);
  if (hit && hit.exp > Date.now()) { mstats.hit++; return Promise.resolve({ body: hit.body, cache: 'HIT' }); }
  if (minflight.has(key)) return minflight.get(key);
  const p = (async () => {
    mstats.miss++;
    await upAcquire();
    try {
      const url = `${UPSTREAM}?resolution=${resolution}&symbol=${encodeURIComponent(symbol)}&from=${from}&to=${to}`;
      const r = await fetch(url, { signal: AbortSignal.timeout(12000), headers: { Accept: '*/*' } }); // nguồn trả text/plain: Accept: application/json bị 406
      if (!r.ok) throw httpErr(r.status === 429 ? 429 : 502, 'upstream HTTP ' + r.status);
      const body = await r.text(); let j;
      try { j = JSON.parse(body); } catch { throw httpErr(502, 'upstream returned invalid JSON'); }
      // Khoảng thời gian đã qua hẳn: giữ lâu; dữ liệu gần hiện tại: giữ ngắn để vẫn gần realtime
      const ttl = to < Date.now() / 1000 - 2 * 86400 ? 12 * 3600e3 : resolution === 'D' ? 30e3 : 15e3;
      if (j && (j.s === 'ok' || j.s === 'no_data')) {
        mcache.set(key, { body, exp: Date.now() + ttl });
        if (mcache.size > 3000) { let n = 0; for (const k of mcache.keys()) { mcache.delete(k); if (++n >= 500) break; } }
      }
      return { body, cache: 'MISS' };
    } catch (e) { mstats.err++; if (!e.status) e.status = e.name === 'TimeoutError' ? 504 : 502; throw e; }
    finally { upRelease(); }
  })();
  minflight.set(key, p);
  p.then(() => minflight.delete(key), () => minflight.delete(key));
  return p;
}

// Nến ngày cho cảnh báo (dùng chung cache proxy); mốc làm tròn theo ngày để trúng cache
function toBars(j) {
  if (!j || j.s !== 'ok' || !Array.isArray(j.t)) return [];
  const out = [];
  for (let i = 0; i < j.t.length; i++) {
    const b = { time: +j.t[i], open: +j.o[i], high: +j.h[i], low: +j.l[i], close: +j.c[i], volume: Math.max(0, +j.v[i] || 0) };
    if ([b.time, b.open, b.high, b.low, b.close].every(Number.isFinite) && b.close > 0) out.push(b);
  }
  return out.sort((a, b) => a.time - b.time);
}
async function dailyBars(sym) {
  const d0 = Math.floor(Date.now() / 86400e3) * 86400;
  const r = await marketHistory(new URLSearchParams({ resolution: 'D', symbol: sym, from: String(d0 - 420 * 86400), to: String(d0 + 2 * 86400) }));
  return toBars(JSON.parse(r.body));
}
// Chỉ báo dùng chung với web (js/indicators.js) để cảnh báo tính giống hệt trang phân tích
function loadWebJs(file, pick) {
  try {
    const sb = { window: { LP: {} }, console, Intl, Date, Math };
    vm.runInNewContext(fs.readFileSync(path.join(WEB, 'js', file), 'utf8'), sb, { filename: file, timeout: 2000 });
    return pick(sb.window);
  } catch (e) { log(`cannot load ${file}:`, e.message); return null; }
}
// Danh mục ngành dùng chung với web (js/market.js) cho cảnh báo theo ngành
const market = loadWebJs('market.js', w => w.LP.mkt);
function loadSectors() {
  const out = {};
  for (const x of (market && market.UNIVERSE) || []) (out[x.sector] = out[x.sector] || []).push(x.sym);
  return out;
}
const alerts = createAlerts({ pool, dailyBars, finfo, IND: loadWebJs('indicators.js', w => w.IND), SECTORS: loadSectors(), sectorLabel: market?.sectorLabel, log });

const FINFO = { '/api/fund/ratios': finfo.ratios, '/api/fund/statements': finfo.statements, '/api/flow/investors': finfo.investors, '/api/flow/market': finfo.market, '/api/events': finfo.events, '/api/news': finfo.news };

// ================= Web tĩnh =================
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const STATIC_RE = /^\/(?:index\.html|(?:css|js)\/[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:css|js))$/;
async function serveStatic(req, res, pathname) {
  if (pathname === '/') pathname = '/index.html';
  if (!STATIC_RE.test(pathname)) return sendJSON(res, 404, { error: 'not found' });
  const file = path.join(WEB, pathname);
  if (!file.startsWith(WEB + path.sep)) return sendJSON(res, 403, { error: 'forbidden' });
  let st; try { st = await fsp.stat(file); } catch { return sendJSON(res, 404, { error: 'not found' }); }
  const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  const headers = { 'Content-Type': MIME[path.extname(file)], 'Cache-Control': 'no-cache', ETag: etag, 'X-Content-Type-Options': 'nosniff' };
  const inm = req.headers['if-none-match'];
  if (inm && inm.split(',').some(t => t.trim().replace(/^W\//, '') === etag.slice(2))) { res.writeHead(304, headers); return res.end(); }
  res.writeHead(200, { ...headers, 'Content-Length': st.size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
}

// ================= HTTP =================
function sendJSON(res, status, obj) { sendRaw(res, status, JSON.stringify(obj), 'application/json; charset=utf-8', { 'Cache-Control': 'no-store' }); }
function sendRaw(res, status, body, type, extra = {}) {
  res.writeHead(status, { 'Content-Type': type, 'Content-Length': Buffer.byteLength(body), 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { reject(httpErr(413, 'body too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(httpErr(400, 'invalid JSON')); } });
    req.on('error', reject);
  });
}
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

async function handleApi(req, res, u) {
  const p = u.pathname, m = req.method;
  // Chỉ phục vụ localhost; với yêu cầu ghi, Origin (nếu có) phải trùng chính web này
  if (!LOCAL_HOST.test(req.headers.host || '')) return sendJSON(res, 403, { error: 'forbidden host' });
  if (m !== 'GET' && m !== 'HEAD' && req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) return sendJSON(res, 403, { error: 'forbidden origin' });

  if (p === '/api/health') return sendJSON(res, 200, { ok: true, db: dbReady, uptime: Math.round(process.uptime()), market: { ...mstats, cached: mcache.size, active: upActive }, finfo: finfo.stats, alerts: true });
  if (FINFO[p]) {
    if (m !== 'GET') return sendJSON(res, 405, { error: 'method not allowed' });
    return sendJSON(res, 200, await FINFO[p](u.searchParams));
  }
  if (await alerts.handle(req, res, u, { sendJSON, readBody })) return;
  if (p === '/api/market/history') {
    if (m !== 'GET') return sendJSON(res, 405, { error: 'method not allowed' });
    const r = await marketHistory(u.searchParams);
    return sendRaw(res, 200, r.body, 'application/json; charset=utf-8', { 'X-Cache': r.cache, 'Cache-Control': 'no-store' });
  }
  const km = p.match(/^\/api\/kv(?:\/([^/]+))?(\/history)?$/);
  if (!km) return sendJSON(res, 404, { error: 'not found' });
  if (!dbReady) return sendJSON(res, 503, { error: 'database not ready' });
  let key = null;
  if (km[1]) { try { key = decodeURIComponent(km[1]); } catch { key = ''; } if (!KEY_RE.test(key)) return sendJSON(res, 400, { error: 'bad key' }); }
  if (!key) {
    if (m === 'GET') return sendJSON(res, 200, { items: await kvList(), now: Date.now() });
    if (m === 'PUT') { const b = await readBody(req); return sendJSON(res, 200, await kvReplaceAll(b.items, Number(b.updated_at))); }
    return sendJSON(res, 405, { error: 'method not allowed' });
  }
  if (km[2]) return m === 'GET' ? sendJSON(res, 200, { items: await kvHistory(key) }) : sendJSON(res, 405, { error: 'method not allowed' });
  if (m === 'GET') { const r = await kvGet(key); return r ? sendJSON(res, 200, r) : sendJSON(res, 404, { error: 'not found' }); }
  if (m === 'PUT' || m === 'POST') { // POST: dùng cho navigator.sendBeacon khi đóng tab
    const b = await readBody(req);
    if (!b || typeof b !== 'object' || !('value' in b)) return sendJSON(res, 400, { error: 'missing value' });
    return sendJSON(res, 200, await kvPut(key, b.value, Number(b.updated_at)));
  }
  if (m === 'DELETE') return sendJSON(res, 200, await kvDelete(key, Number(u.searchParams.get('ts'))));
  return sendJSON(res, 405, { error: 'method not allowed' });
}

const server = http.createServer(async (req, res) => {
  let u;
  try { u = new URL(req.url, 'http://localhost'); } catch { return sendJSON(res, 400, { error: 'bad url' }); }
  try {
    if (u.pathname.startsWith('/api/')) return await handleApi(req, res, u);
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendJSON(res, 405, { error: 'method not allowed' });
    return await serveStatic(req, res, u.pathname);
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) log('ERROR', req.method, u.pathname, e.message);
    if (!res.headersSent) sendJSON(res, status, { error: e.message }); else res.destroy();
  }
});
server.keepAliveTimeout = 65000;
server.listen(PORT, '0.0.0.0', () => log(`listening on :${PORT}, web dir ${WEB}`));
initDb();

function shutdown(sig) {
  log(sig, 'shutting down');
  server.close(() => pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
