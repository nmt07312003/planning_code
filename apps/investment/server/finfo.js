'use strict';
/* Dữ liệu cơ bản & nhóm nhà đầu tư từ VNDirect finfo (API công khai của trang dstock.vndirect.com.vn).
   API này không cho trình duyệt gọi thẳng (không có CORS) nên đi qua server.
   - Chuẩn hóa về khóa ngắn, cache trong bộ nhớ, gộp request trùng, tối đa 4 request song song.
   - Nguồn lỗi mà còn bản cũ trong cache → trả bản cũ kèm cờ stale (không tự bịa số). */
const BASE = process.env.FINFO_UPSTREAM || 'https://api-finfo.vndirect.com.vn/v4';
const httpErr = (status, msg) => Object.assign(new Error(msg), { status });
const DAY = 86400e3;

// ---------- Mạng ----------
let active = 0; const waiters = [];
const acquire = () => active < 4 ? (active++, Promise.resolve()) : new Promise(r => waiters.push(r));
const release = () => { const n = waiters.shift(); if (n) n(); else active--; };
const stats = { req: 0, err: 0, hit: 0, stale: 0 };

async function getJSON(pathq, timeout = 40000) {
  await acquire();
  try {
    stats.req++;
    const r = await fetch(BASE + pathq, { headers: { Accept: '*/*' }, signal: AbortSignal.timeout(timeout) });
    if (!r.ok) throw httpErr(r.status === 429 ? 429 : 502, 'finfo HTTP ' + r.status);
    return await r.json();
  } catch (e) { stats.err++; if (!e.status) e.status = e.name === 'TimeoutError' ? 504 : 502; throw e; }
  finally { release(); }
}
// Lấy hết các trang kết quả
async function getAll(pathq, size = 10000) {
  const out = [];
  for (let page = 1; page <= 20; page++) {
    const j = await getJSON(`${pathq}&size=${size}&page=${page}`);
    const d = Array.isArray(j.data) ? j.data : [];
    out.push(...d);
    if (d.length < size || (j.totalPages && page >= j.totalPages)) break;
  }
  return out;
}

// ---------- Cache ----------
const cache = new Map(), inflight = new Map();
function memo(key, ttl, fn) {
  const c = cache.get(key), now = Date.now();
  if (c && c.exp > now) { stats.hit++; return Promise.resolve(c.val); }
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    try {
      const val = await fn();
      cache.set(key, { val, exp: Date.now() + ttl, at: Date.now() });
      if (cache.size > 4000) { let n = 0; for (const k of cache.keys()) { cache.delete(k); if (++n >= 800) break; } }
      return val;
    } catch (e) {
      if (c) { stats.stale++; return { ...c.val, stale: true }; }
      throw e;
    }
  })();
  inflight.set(key, p);
  p.then(() => inflight.delete(key), () => inflight.delete(key));
  return p;
}

// ---------- Tham số ----------
const CODE_RE = /^[A-Z0-9]{1,10}$/, DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function parseCodes(s, max = 120) {
  const codes = [...new Set(String(s || '').toUpperCase().split(',').map(x => x.trim()).filter(Boolean))];
  if (!codes.length || codes.length > max || codes.some(c => !CODE_RE.test(c))) throw httpErr(400, 'bad codes');
  return codes.sort();
}
function parseDate(s, def) { if (s == null || s === '') return def; if (!DATE_RE.test(s)) throw httpErr(400, 'bad date'); return s; }
const vnToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const addDays = (k, n) => new Date(Date.parse(k + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const chunks = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
const num = x => (typeof x === 'number' && Number.isFinite(x) ? x : x == null ? null : Number.isFinite(+x) ? +x : null);

// Lấy theo từng mã có cache riêng; mã thiếu được lấy gộp theo nhóm
async function perCode(codes, prefix, ttl, groupSize, fetchGroup) {
  const out = {}, miss = [];
  const now = Date.now();
  for (const c of codes) { const h = cache.get(prefix + c); if (h && h.exp > now) { out[c] = h.val; stats.hit++; } else miss.push(c); }
  if (miss.length) {
    await Promise.all(chunks(miss, groupSize).map(async g => {
      const key = prefix + '#' + g.join(',');
      const res = await memo(key, 60e3, () => fetchGroup(g)).catch(e => {
        // nguồn lỗi: dùng bản cũ của từng mã nếu có
        let any = false; for (const c of g) { const h = cache.get(prefix + c); if (h) { out[c] = { ...h.val, stale: true }; any = true; } }
        if (!any) throw e; return null;
      });
      if (!res) return;
      for (const c of g) { const v = res[c] || { empty: true }; out[c] = v; cache.set(prefix + c, { val: v, exp: Date.now() + (v.empty ? ttl / 6 : ttl), at: Date.now() }); }
    }));
  }
  return out;
}

// ================= Chỉ số định giá & hiệu quả (mới nhất) =================
const RATIO = {
  MARKETCAP: 'mcap', PRICE_TO_EARNINGS: 'pe', PRICE_TO_BOOK: 'pb', PRICE_TO_SALES: 'ps', ROAE_TR_AVG5Q: 'roe', ROAA_TR_AVG5Q: 'roa',
  ROIC_TR_AVG5Q: 'roic', EPS_TR: 'eps', BVPS_CR: 'bvps', DIVIDEND_YIELD: 'dy', BETA: 'beta', GROSS_MARGIN_TR: 'gm',
  FOREIGN_OWNERSHIP: 'fown', FREEFLOAT: 'ff', OUTSTANDING_SHARES: 'shares', PRICE_HIGHEST_CR_52W: 'h52', PRICE_LOWEST_CR_52W: 'l52'
};
async function ratios(q) {
  const codes = parseCodes(q.get('codes'));
  const items = await perCode(codes, 'ratio|', 6 * 3600e3, 40, async g => {
    const rows = await getAll(`/ratios/latest?filter=ratioCode:${Object.keys(RATIO).join(',')}&where=code:${g.join(',')}&order=reportDate&fields=code,ratioCode,value,reportDate`, 5000);
    const m = {};
    for (const r of rows) {
      const k = RATIO[r.ratioCode], v = num(r.value); if (!k || v == null || !r.code) continue;
      const o = m[r.code] || (m[r.code] = { d: {} });
      if (o.d[k] && o.d[k] > r.reportDate) continue;
      o[k] = v; o.d[k] = r.reportDate;
    }
    return m;
  });
  return { items, source: 'VNDirect finfo · ratios/latest', at: Date.now() };
}

// ================= Báo cáo tài chính =================
// Mã khoản mục thống nhất giữa các mẫu BCTC của nguồn (doanh nghiệp thường, ngân hàng, chứng khoán, bảo hiểm)
const ITEM = {
  21001: 'rev', 421701: 'rev', 23100: 'gp', 23110: 'op', 23800: 'pbt', 23003: 'npat', 23000: 'np', 23001: 'eps',
  421900: 'nii', 422900: 'prov', 12700: 'assets', 13000: 'liab', 14000: 'equity', 11100: 'cash', 13110: 'stDebt', 13340: 'ltDebt',
  413300: 'deposits', 412000: 'loans', 32000: 'cfo', 33000: 'cfi', 34000: 'cff', 32100: 'capex', 22230: 'dep', 22510: 'intExp'
};
const CORE = [21001, 421701, 23100, 23000, 12700, 13000, 14000, 11100, 13110, 13340, 32000, 32100];
const MODELS = { 1: 'NON_FINANCE', 2: 'NON_FINANCE', 3: 'NON_FINANCE', 101: 'BANK', 102: 'BANK', 103: 'BANK', 89: 'SECURITIES', 90: 'SECURITIES', 91: 'SECURITIES', 411: 'INSURANCE', 412: 'INSURANCE', 413: 'INSURANCE' };
async function statements(q) {
  const codes = parseCodes(q.get('codes'));
  const type = q.get('type') === 'Y' ? 'ANNUAL' : 'QUARTER';
  const set = q.get('set') === 'core' ? 'core' : 'full';
  // Mốc bắt đầu làm tròn theo năm để các request dùng chung cache
  const years = Math.max(1, Math.min(12, Number(q.get('years')) || (type === 'ANNUAL' ? 8 : 5)));
  const from = `${new Date().getUTCFullYear() - years}-01-01`;
  const list = set === 'core' ? CORE : Object.keys(ITEM).map(Number);
  const items = await perCode(codes, `fs|${type}|${set}|${from}|`, 12 * 3600e3, set === 'core' ? 50 : 10, async g => {
    const rows = await getAll(`/financial_statements?q=code:${g.join(',')}~reportType:${type}~modelType:${Object.keys(MODELS).join(',')}~itemCode:${list.join(',')}~fiscalDate:gte:${from}&sort=fiscalDate&fields=code,itemCode,modelType,fiscalDate,numericValue,createdDate`);
    const m = {};
    for (const r of rows) {
      const k = ITEM[Math.round(r.itemCode)], v = num(r.numericValue); if (!k || v == null || !r.code || !r.fiscalDate) continue;
      const o = m[r.code] || (m[r.code] = { form: null, per: new Map() });
      o.form = o.form || MODELS[Math.round(r.modelType)] || null;
      const p = o.per.get(r.fiscalDate) || { fd: r.fiscalDate, pub: null, v: {} };
      p.v[k] = v; const pub = (r.createdDate || '').slice(0, 10); if (pub && (!p.pub || pub < p.pub)) p.pub = pub;
      o.per.set(r.fiscalDate, p);
    }
    const out = {};
    for (const [c, o] of Object.entries(m)) out[c] = { form: o.form, periods: [...o.per.values()].sort((a, b) => a.fd < b.fd ? -1 : 1) };
    return out;
  });
  return { type, items, source: 'VNDirect finfo · financial_statements', note: 'pub = first appearance in provider data (approximate publication date)', at: Date.now() };
}

// ================= Khối ngoại & tự doanh theo mã =================
async function investors(q) {
  const codes = parseCodes(q.get('codes'));
  const today = vnToday(), to = parseDate(q.get('to'), today), from = parseDate(q.get('from'), addDays(to, -100));
  if (from > to || Date.parse(to) - Date.parse(from) > 800 * DAY) throw httpErr(400, 'bad range');
  const ttl = to < addDays(today, -1) ? 12 * 3600e3 : 3 * 60e3;
  return memo(`inv|${codes.join(',')}|${from}|${to}`, ttl, async () => {
    const [f, p] = await Promise.all([
      getAll(`/foreigns?q=code:${codes.join(',')}~tradingDate:gte:${from}~tradingDate:lte:${to}&sort=tradingDate&fields=code,tradingDate,buyVal,sellVal,netVal,currentRoom,totalRoom`),
      getAll(`/proprietary_trading?q=code:${codes.join(',')}~date:gte:${from}~date:lte:${to}&sort=date&fields=code,date,buyingVal,sellingVal,netVal`)
    ]);
    const m = {};
    const at = (c, d) => { const x = m[c] || (m[c] = new Map()); if (!x.has(d)) x.set(d, { d, fb: null, fs: null, fn: null, room: null, troom: null, pb: null, ps: null, pn: null }); return x.get(d); };
    for (const r of f) { if (!r.code || !r.tradingDate) continue; const o = at(r.code, r.tradingDate); o.fb = num(r.buyVal); o.fs = num(r.sellVal); o.fn = num(r.netVal); o.room = num(r.currentRoom); o.troom = num(r.totalRoom); }
    for (const r of p) { if (!r.code || !r.date) continue; const o = at(r.code, r.date); o.pb = num(r.buyingVal); o.ps = num(r.sellingVal); o.pn = num(r.netVal); }
    const items = {};
    for (const [c, x] of Object.entries(m)) items[c] = [...x.values()].sort((a, b) => a.d < b.d ? -1 : 1);
    return { from, to, items, source: 'VNDirect finfo · foreigns, proprietary_trading', at: Date.now() };
  });
}

// ================= Tổng toàn thị trường theo ngày =================
async function marketDay(d, today) {
  const ttl = d < today ? 24 * 3600e3 : 3 * 60e3;
  return memo('mkt|' + d, ttl, async () => {
    const [f, p] = await Promise.all([
      getAll(`/foreigns?q=tradingDate:${d}~type:STOCK&fields=code,floor,buyVal,sellVal,netVal`, 5000),
      getAll(`/proprietary_trading?q=date:${d}~type:STOCK&fields=code,floor,buyingVal,sellingVal,netVal`, 5000)
    ]);
    const tot = () => ({ b: 0, s: 0, n: 0 });
    const agg = (rows, b, s) => {
      const o = { ALL: tot(), HOSE: tot(), HNX: tot(), UPCOM: tot() }, top = [];
      for (const r of rows) {
        const fl = r.floor === 'HOSE' || r.floor === 'HNX' || r.floor === 'UPCOM' ? r.floor : null;
        const vb = num(r[b]) || 0, vs = num(r[s]) || 0, vn = num(r.netVal) ?? vb - vs;
        for (const k of fl ? ['ALL', fl] : ['ALL']) { o[k].b += vb; o[k].s += vs; o[k].n += vn; }
        if (vn) top.push([r.code, vn]);
      }
      top.sort((x, y) => y[1] - x[1]);
      return { ...o, buy: top.slice(0, 10), sell: top.slice(-10).reverse().filter(x => x[1] < 0), n: rows.length };
    };
    return { d, f: agg(f, 'buyVal', 'sellVal'), p: agg(p, 'buyingVal', 'sellingVal') };
  });
}
async function market(q) {
  const dates = [...new Set(String(q.get('dates') || '').split(',').filter(Boolean))];
  if (!dates.length || dates.length > 30 || dates.some(d => !DATE_RE.test(d))) throw httpErr(400, 'bad dates');
  const today = vnToday();
  const days = await Promise.all(dates.map(d => marketDay(d, today).catch(() => ({ d, error: true }))));
  return { days: days.sort((a, b) => a.d < b.d ? -1 : 1), source: 'VNDirect finfo · foreigns, proprietary_trading (all listed stocks)', at: Date.now() };
}

// ================= Sự kiện quyền =================
const EVT = new Set(['DIVIDEND', 'STOCKDIV', 'KINDDIV', 'ISSUE', 'RIGHT', 'meetingRight', 'MEETING', 'POLL', 'BONUS', 'AGME', 'EGME']);
async function events(q) {
  const codes = parseCodes(q.get('codes'));
  const today = vnToday(), from = parseDate(q.get('from'), addDays(today, -30)), to = parseDate(q.get('to'), addDays(today, 60));
  if (from > to) throw httpErr(400, 'bad range');
  return memo(`evt|${codes.join(',')}|${from}|${to}`, 3 * 3600e3, async () => {
    const rows = await getAll(`/events?q=code:${codes.join(',')}~locale:VN~effectiveDate:gte:${from}~effectiveDate:lte:${to}&sort=effectiveDate`, 2000);
    const items = rows.filter(r => EVT.has(r.type)).map(r => ({
      id: r.id, code: r.code, type: r.type, desc: (r.typeDesc || '').trim(), note: (r.note || '').slice(0, 300),
      ex: r.effectiveDate || null, disc: r.disclosureDate || null, pay: r.actualDate || r.expiredDate || null,
      div: num(r.dividend), ratio: num(r.ratio), price: num(r.price)
    }));
    return { from, to, items, source: 'VNDirect finfo · events', at: Date.now() };
  });
}

// ================= News headlines =================
// The source tags articles with symbols (tagCodes). Content stays in its original language (mostly Vietnamese).
const NEWS_FIELDS = 'newsId,newsTitle,newsAbstract,newsDate,newsTime,newsSource,newsType,newsGroup,tagCodes,newsUrl';
async function news(q) {
  const limit = Math.max(1, Math.min(100, Number(q.get('limit')) || 40));
  const codes = q.get('codes') ? parseCodes(q.get('codes'), 60) : [];
  const filter = codes.length ? `tagCodes:${codes.join(',')}~locale:VN` : 'newsType:company_news~locale:VN';
  return memo(`news|${codes.join(',')}|${limit}`, 10 * 60e3, async () => {
    const j = await getJSON(`/news?q=${filter}&sort=newsDate:desc,newsTime:desc&size=${limit}&page=1&fields=${NEWS_FIELDS}`);
    const items = (Array.isArray(j.data) ? j.data : []).map(r => ({
      id: String(r.newsId || ''), title: String(r.newsTitle || '').trim().slice(0, 400), abstract: String(r.newsAbstract || '').trim().slice(0, 600),
      date: r.newsDate || null, time: r.newsTime || null, source: r.newsSource || '', type: r.newsType || r.newsGroup || '',
      tags: String(r.tagCodes || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 12),
      url: /^https?:\/\//.test(r.newsUrl || '') ? r.newsUrl : null
    })).filter(x => x.id && x.title);
    return { codes, items, source: 'VNDirect finfo · news', at: Date.now() };
  });
}

module.exports = { ratios, statements, investors, market, events, news, stats, vnToday, addDays, parseCodes };
