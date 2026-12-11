// Máy chủ nhỏ cho app Thu Chi. Chỉ dùng thư viện có sẵn của Node.
//
// API (mỗi loại một file dữ liệu riêng trong ./data):
//   /api/thu           khoản thu trong tháng                 → data/thu.json
//   /api/chi           chi tiêu cá nhân theo ngày            → data/chi.json
//   /api/chi-gia-dinh  chi tiêu gia đình theo ngày           → data/chi-gia-dinh.json
//   /api/chi-lon       khoản chi lớn (spa, du lịch, học…)    → data/chi-lon.json
//   /api/hoat-dong     hoạt động để kéo thả (scope: ca-nhan | gia-dinh) → data/hoat-dong.json
//   /api/quy-tuan      quỹ tuần (scope: ca-nhan | gia-dinh)   → data/quy-tuan.json
//   /api/muc-tieu-thang mục tiêu tiết kiệm của từng tháng   → data/muc-tieu-thang.json
//   /api/muc-tieu      mục tiêu lớn (du lịch, mua xe…)       → data/muc-tieu.json
//   /api/gop-tiet-kiem các lần để dành tiền (gắn mục tiêu lớn hoặc tiết kiệm chung)
//                                                            → data/gop-tiet-kiem.json
//                      (xóa mục tiêu lớn chuyển các lần góp về tích lũy chung)
//   /api/ngan-sach-thang hạn mức chi theo tháng / loại khoản chi
//   /api/ngay-khong-chi ngày được người dùng xác nhận không chi
//
// Mỗi API:
//   GET    /api/<loai>        danh sách. Lọc: thu ?month=YYYY-MM · chi, chi-gia-dinh, chi-lon ?from=&to= (YYYY-MM-DD)
//                             · hoat-dong ?scope= · quy-tuan ?week=YYYY-MM-DD&scope= · gop-tiet-kiem ?goalId=&from=&to=
//                             · muc-tieu-thang ?month=YYYY-MM
//   GET    /api/<loai>/<id>   một khoản
//   POST   /api/<loai>        thêm  → trả về khoản vừa tạo (có id)
//   PUT    /api/<loai>/<id>   sửa (gửi các trường cần đổi) → trả về khoản sau khi sửa
//   DELETE /api/<loai>/<id>   xóa
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile, rename, mkdir, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT || 5050);
// Chỉ nghe trên máy này. Docker đặt HOST=0.0.0.0 (cổng vẫn chỉ mở ra 127.0.0.1, xem docker-compose.yml).
const HOST = process.env.HOST || '127.0.0.1';
// Đường dẫn thật của thư mục app (đúng cả khi thư mục có dấu cách / tiếng Việt)
const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PUBLIC_DIR = join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR || join(ROOT, 'data');
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const MAX_BODY_BYTES = 1024 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

// ---------------- Kiểm tra dữ liệu ----------------
const isText = (v, max) => typeof v === 'string' && v.length <= max;
const isName = v => isText(v, 80) && v.trim().length > 0;
const isMoney = v => Number.isSafeInteger(v) && v >= 0;
const isDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(new Date(`${v}T12:00:00Z`).getTime()) && new Date(`${v}T12:00:00Z`).toISOString().slice(0, 10) === v;
const isMonth = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const todayVietnam = () => {
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  return ['year', 'month', 'day'].map(type => parts.find(p => p.type === type).value).join('-');
};

const SCOPES = new Set(['ca-nhan', 'gia-dinh']);
const isScope = v => SCOPES.has(v);
const inRange = (x, q) => (!q.get('from') || x.date >= q.get('from')) && (!q.get('to') || x.date <= q.get('to'));
const seedOf = (scope, list) => list.map(([name, icon]) => ({ id: randomUUID(), name, icon, scope }));

// Khoản chi theo ngày (dùng cho cả cá nhân và gia đình). amount = 0 nghĩa là chưa điền số tiền.
const dailyExpense = file => ({
  file,
  fields: ['date', 'name', 'amount', 'icon', 'activityId'],
  validate: x =>
    isDate(x.date) && isName(x.name) && isMoney(x.amount) && isText(x.icon, 16) &&
    (x.activityId === null || isText(x.activityId, 64)),
  defaults: { amount: 0, icon: '🧾', activityId: null },
  filter: inRange,
});

const COLLECTIONS = {
  'ngan-sach-thang': {
    file: 'ngan-sach-thang.json',
    fields: ['month', 'categoryKey', 'name', 'amount'],
    validate: x => isMonth(x.month) && isText(x.categoryKey, 240) && /^(all|scope:(?:ca-nhan|gia-dinh)|(?:ca-nhan|gia-dinh|chi-lon):[tcn]:.+)$/.test(x.categoryKey) && isText(x.name, 160) && x.name.trim().length > 0 && isMoney(x.amount) && x.amount > 0,
    uniqueKey: x => `${x.month}|${x.categoryKey}`,
    filter: (x, q) => !q.get('month') || x.month === q.get('month'),
  },
  'ngay-khong-chi': {
    file: 'ngay-khong-chi.json',
    fields: ['date'],
    validate: x => isDate(x.date) && x.date <= todayVietnam() && !['chi', 'chi-gia-dinh', 'chi-lon'].some(key => store[key].some(e => e.date === x.date)),
    uniqueKey: x => x.date,
    filter: inRange,
  },
  // Khoản thu: không theo ngày/tuần, chỉ thuộc một tháng
  thu: {
    file: 'thu.json',
    fields: ['month', 'name', 'amount'],
    validate: x => isMonth(x.month) && isName(x.name) && isMoney(x.amount),
    filter: (x, q) => !q.get('month') || x.month === q.get('month'),
  },
  chi: dailyExpense('chi.json'),
  'chi-gia-dinh': dailyExpense('chi-gia-dinh.json'),
  // Khoản chi lớn: quỹ đá bóng, spa, du lịch, đưa mẹ tiền nhà, học, thuốc, skincare, quần áo…
  'chi-lon': {
    file: 'chi-lon.json',
    fields: ['date', 'category', 'name', 'amount'],
    validate: x => isDate(x.date) && isText(x.category, 40) && x.category.length > 0 && isName(x.name) && isMoney(x.amount),
    filter: inRange,
  },
  // Quỹ tuần: số tiền được tiêu trong một tuần. week = ngày Thứ 2; mỗi tuần một quỹ cho mỗi loại.
  'quy-tuan': {
    file: 'quy-tuan.json',
    fields: ['week', 'amount', 'scope'],
    validate: x => isDate(x.week) && new Date(`${x.week}T00:00:00Z`).getUTCDay() === 1 && isMoney(x.amount) && isScope(x.scope),
    defaults: { scope: 'ca-nhan' },
    uniqueKey: x => `${x.week}|${x.scope}`,
    filter: (x, q) => (!q.get('week') || x.week === q.get('week')) && (!q.get('scope') || x.scope === q.get('scope')),
  },
  // Mục tiêu tiết kiệm: { name, icon, target (số tiền cần), deadline (hạn, có thể để trống) }
  // Mục tiêu tiết kiệm theo tháng: { month: 'YYYY-MM', amount } — mỗi tháng một mục tiêu
  'muc-tieu-thang': {
    file: 'muc-tieu-thang.json',
    fields: ['month', 'amount'],
    validate: x => isMonth(x.month) && isMoney(x.amount) && x.amount > 0,
    uniqueKey: x => x.month,
    filter: (x, q) => !q.get('month') || x.month === q.get('month'),
  },
  // Mục tiêu lớn: { name, icon, target (số tiền cần), expectedMonth ('YYYY-MM' dự kiến, có thể để trống) }
  'muc-tieu': {
    file: 'muc-tieu.json',
    fields: ['name', 'icon', 'target', 'expectedMonth'],
    validate: x => isName(x.name) && isText(x.icon, 16) && isMoney(x.target) && x.target > 0 && (x.expectedMonth === null || isMonth(x.expectedMonth)),
    defaults: { icon: '🐷', expectedMonth: null },
    filter: () => true,
    cascade: { 'gop-tiet-kiem': 'goalId' }, // Removing a goal preserves its recorded savings.
  },
  // Một lần để dành tiền: { goalId (mục tiêu lớn, hoặc null = tiết kiệm chung), date, amount, note }
  'gop-tiet-kiem': {
    file: 'gop-tiet-kiem.json',
    fields: ['goalId', 'date', 'amount', 'note'],
    validate: x =>
      (x.goalId === null || (isText(x.goalId, 64) && store['muc-tieu'].some(g => g.id === x.goalId))) &&
      isDate(x.date) && isMoney(x.amount) && x.amount > 0 && isText(x.note, 80),
    defaults: { note: '', goalId: null },
    filter: (x, q) => (!q.get('goalId') || x.goalId === q.get('goalId')) && inRange(x, q),
  },
  // Hoạt động chi tiêu để kéo thả (không có số tiền), mỗi loại một danh sách riêng
  'hoat-dong': {
    file: 'hoat-dong.json',
    fields: ['name', 'icon', 'scope'],
    validate: x => isName(x.name) && isText(x.icon, 16) && isScope(x.scope),
    defaults: { icon: '🧾', scope: 'ca-nhan' },
    filter: (x, q) => !q.get('scope') || x.scope === q.get('scope'),
    // Tạo sẵn khi loại đó chưa có hoạt động nào
    seeds: {
      'ca-nhan': seedOf('ca-nhan', [
        ['Ăn sáng', '🍜'], ['Ăn trưa', '🍱'], ['Ăn tối', '🍲'], ['Cà phê', '☕'], ['Trà sữa', '🧋'],
        ['Xăng xe', '⛽'], ['Đi chợ', '🛒'], ['Gửi xe', '🛵'], ['Mua sắm', '👕'], ['Điện thoại', '📱'], ['nbtea', '🍵'],
      ]),
      'gia-dinh': seedOf('gia-dinh', [
        ['Đi chợ', '🛒'], ['Tiền điện', '💡'], ['Tiền nước', '💧'], ['Internet', '🌐'], ['Gas', '🔥'],
        ['Đồ dùng nhà', '🧻'], ['Sửa chữa', '🔧'], ['Hiếu hỉ', '🎁'], ['Ăn ngoài cả nhà', '🍲'],
      ]),
    },
  },
};

// ---------------- Lưu trữ ----------------
const store = {};     // tên loại → mảng các khoản (giữ trong bộ nhớ)
const writeQueue = {}; // tên loại → hàng đợi ghi file, để không ghi chồng nhau

function pathOf(name) { return join(DATA_DIR, COLLECTIONS[name].file); }

// Ghi ra file tạm rồi đổi tên, để file không bao giờ bị ghi dở.
// Bản trước đó được giữ ở <ten>.backup.json.
function persist(name) {
  const snapshot = JSON.stringify(store[name], null, 2);
  const file = pathOf(name);
  writeQueue[name] = (writeQueue[name] || Promise.resolve()).then(async () => {
    await mkdir(DATA_DIR, { recursive: true });
    if (existsSync(file)) await copyFile(file, file.replace(/\.json$/, '.backup.json'));
    await writeFile(`${file}.tmp`, snapshot, 'utf8');
    await rename(`${file}.tmp`, file);
  });
  return writeQueue[name];
}

async function initStore() {
  for (const [name, col] of Object.entries(COLLECTIONS)) {
    const existing = existsSync(pathOf(name)) ? JSON.parse(await readFile(pathOf(name), 'utf8')) : [];
    // Bổ sung trường mới cho dữ liệu cũ (vd: hoạt động / quỹ trước đây chưa có "scope" → cá nhân)
    let changed = !existsSync(pathOf(name));
    store[name] = existing.map(x => {
      const filled = { ...col.defaults, ...x };
      if (Object.keys(filled).length !== Object.keys(x).length) changed = true;
      return filled;
    });
    for (const [scope, seed] of Object.entries(col.seeds || {})) {
      if (!store[name].some(x => x.scope === scope)) { store[name].push(...seed); changed = true; }
    }
    if (name === 'hoat-dong') {
      const tea = store[name].find(x => x.scope === 'ca-nhan' && ['nbtea', 'nbteaa'].includes(x.name.toLowerCase().trim()));
      if (tea) {
        if (tea.name !== 'nbtea' || tea.icon !== '🍵') { tea.name = 'nbtea'; tea.icon = '🍵'; changed = true; }
      } else { store[name].push({ id: randomUUID(), name: 'nbtea', icon: '🍵', scope: 'ca-nhan' }); changed = true; }
    }
    if (changed) await persist(name);
  }
}

// Chỉ giữ các trường được phép, để không lưu rác do client gửi lên
function pick(col, body) {
  const out = {};
  for (const f of col.fields) if (body[f] !== undefined) out[f] = typeof body[f] === 'string' ? body[f].trim() : body[f];
  return out;
}

// ---------------- HTTP ----------------
// Chỉ nhận yêu cầu gửi tới localhost (chống DNS rebinding) và, với yêu cầu
// ghi, chỉ từ chính trang này (chống trang web lạ ghi/xóa dữ liệu).
function isAllowed(req, isWrite) {
  const host = (req.headers.host || '').toLowerCase().replace(/:\d+$/, '');
  if (!LOOPBACK_HOSTS.has(host)) return false;
  if (!isWrite) return true;
  const origin = req.headers.origin;
  if (origin && origin !== `http://${req.headers.host}`) return false;
  // DELETE không có thân; các yêu cầu ghi khác phải là JSON (buộc trình duyệt hỏi CORS trước)
  return req.method === 'DELETE' || (req.headers['content-type'] || '').startsWith('application/json');
}

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('too-large'), { status: 413 });
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch { /* rơi xuống lỗi bên dưới */ }
  throw Object.assign(new Error('invalid-json'), { status: 400 });
}

async function clearNoSpend(name, date) {
  if (!['chi', 'chi-gia-dinh', 'chi-lon'].includes(name)) return;
  const days = store['ngay-khong-chi'];
  if (!days.some(x => x.date === date)) return;
  store['ngay-khong-chi'] = days.filter(x => x.date !== date);
  await persist('ngay-khong-chi');
}

async function handleApi(req, res, url) {
  const [, , name, id, extra] = url.pathname.split('/'); // '', 'api', loai, id
  const col = COLLECTIONS[name];
  if (!col || extra !== undefined) return send(res, 404, { error: 'not-found' });

  const isWrite = req.method !== 'GET';
  if (!isAllowed(req, isWrite)) return send(res, 403, { error: 'forbidden' });

  const list = store[name];
  const index = id ? list.findIndex(x => x.id === id) : -1;

  if (req.method === 'GET') {
    if (!id) return send(res, 200, list.filter(x => col.filter(x, url.searchParams)));
    return index < 0 ? send(res, 404, { error: 'not-found' }) : send(res, 200, list[index]);
  }

  if (req.method === 'POST' && !id) {
    const item = { id: randomUUID(), ...col.defaults, ...pick(col, await readJson(req)) };
    if (!col.validate(item)) return send(res, 400, { error: 'invalid-data' });
    if (col.uniqueKey && list.some(x => col.uniqueKey(x) === col.uniqueKey(item))) return send(res, 409, { error: 'already-exists' });
    list.push(item);
    await persist(name);
    await clearNoSpend(name, item.date);
    return send(res, 201, item);
  }

  if (!id) return send(res, 405, { error: 'method-not-allowed' });
  if (index < 0) return send(res, 404, { error: 'not-found' });

  if (req.method === 'PUT') {
    const item = { ...list[index], ...pick(col, await readJson(req)), id };
    if (!col.validate(item)) return send(res, 400, { error: 'invalid-data' });
    if (col.uniqueKey && list.some(x => x.id !== id && col.uniqueKey(x) === col.uniqueKey(item))) return send(res, 409, { error: 'already-exists' });
    list[index] = item;
    await persist(name);
    await clearNoSpend(name, item.date);
    return send(res, 200, item);
  }

  if (req.method === 'DELETE') {
    const [removed] = list.splice(index, 1);
    await persist(name);
    for (const [child, key] of Object.entries(col.cascade || {})) {
      store[child] = store[child].map(x => x[key] === id ? { ...x, [key]: null } : x);
      await persist(child);
    }
    return send(res, 200, removed);
  }

  return send(res, 405, { error: 'method-not-allowed' });
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);

    if (req.method !== 'GET') return send(res, 405, { error: 'method-not-allowed' });
    if (!isAllowed(req, false)) return send(res, 403, 'Forbidden', 'text/plain');

    const path = url.pathname === '/' ? '/index.html' : url.pathname;
    const file = normalize(join(PUBLIC_DIR, decodeURIComponent(path)));
    if (!file.startsWith(PUBLIC_DIR + sep) || !existsSync(file)) return send(res, 404, 'Not found', 'text/plain');
    send(res, 200, await readFile(file), MIME[extname(file)] || 'application/octet-stream');
  } catch (err) {
    if (err.status) return send(res, err.status, { error: err.message });
    console.error(err);
    send(res, 500, { error: 'server-error' });
  }
});

await initStore();
server.on('error', err => {
  if (err.code === 'EADDRINUSE') console.error(`Cổng ${PORT} đang bị chương trình khác dùng. Tắt chương trình đó hoặc đặt PORT khác.`);
  else console.error(err);
  process.exit(1);
});
server.listen(PORT, HOST, () => {
  console.log(`Thu Chi đang chạy: http://localhost:${PORT}`);
});
