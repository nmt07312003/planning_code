/* Quy tắc thị trường chứng khoán Việt Nam: danh mục mã, bước giá, biên độ, lịch phiên, ảnh chụp giá.
   Toàn bộ là hàm thuần, không gọi mạng – dễ kiểm thử. Giá tính theo NGHÌN ĐỒNG. */
(function () {
  const LP = window.LP;
  const VN = 25200, DAY = 86400; // UTC+7

  // [mã, sàn, ngành, tên]. Sàn có thể lệch nếu doanh nghiệp chuyển sàn.
  const UNIVERSE = [
    ['VCB','HOSE','Ngân hàng','Vietcombank'],['BID','HOSE','Ngân hàng','BIDV'],['CTG','HOSE','Ngân hàng','VietinBank'],
    ['TCB','HOSE','Ngân hàng','Techcombank'],['MBB','HOSE','Ngân hàng','MB Bank'],['ACB','HOSE','Ngân hàng','ACB'],
    ['VPB','HOSE','Ngân hàng','VPBank'],['HDB','HOSE','Ngân hàng','HDBank'],['STB','HOSE','Ngân hàng','Sacombank'],
    ['SHB','HOSE','Ngân hàng','SHB'],['TPB','HOSE','Ngân hàng','TPBank'],['VIB','HOSE','Ngân hàng','VIB'],
    ['LPB','HOSE','Ngân hàng','LPBank'],['MSB','HOSE','Ngân hàng','MSB'],['OCB','HOSE','Ngân hàng','OCB'],
    ['EIB','HOSE','Ngân hàng','Eximbank'],['SSB','HOSE','Ngân hàng','SeABank'],
    ['SSI','HOSE','Chứng khoán','SSI'],['VND','HOSE','Chứng khoán','VNDirect'],['HCM','HOSE','Chứng khoán','HSC'],
    ['VCI','HOSE','Chứng khoán','Vietcap'],['VIX','HOSE','Chứng khoán','VIX'],['FTS','HOSE','Chứng khoán','FPTS'],
    ['CTS','HOSE','Chứng khoán','VietinBank Sec'],['SHS','HNX','Chứng khoán','SHS'],['MBS','HNX','Chứng khoán','MBS'],
    ['VHM','HOSE','Bất động sản','Vinhomes'],['VIC','HOSE','Bất động sản','Vingroup'],['VRE','HOSE','Bất động sản','Vincom Retail'],
    ['NVL','HOSE','Bất động sản','Novaland'],['PDR','HOSE','Bất động sản','Phát Đạt'],['DXG','HOSE','Bất động sản','Đất Xanh'],
    ['KDH','HOSE','Bất động sản','Khang Điền'],['NLG','HOSE','Bất động sản','Nam Long'],['DIG','HOSE','Bất động sản','DIC Corp'],
    ['TCH','HOSE','Bất động sản','Tài chính Hoàng Huy'],['CEO','HNX','Bất động sản','CEO Group'],
    ['KBC','HOSE','Khu công nghiệp','Kinh Bắc'],['IDC','HNX','Khu công nghiệp','IDICO'],['SZC','HOSE','Khu công nghiệp','Sonadezi Châu Đức'],
    ['BCM','HOSE','Khu công nghiệp','Becamex'],['VGC','HOSE','Khu công nghiệp','Viglacera'],['GVR','HOSE','Khu công nghiệp','Cao su VN'],
    ['HPG','HOSE','Thép','Hòa Phát'],['HSG','HOSE','Thép','Hoa Sen'],['NKG','HOSE','Thép','Nam Kim'],
    ['FPT','HOSE','Công nghệ','FPT'],['CMG','HOSE','Công nghệ','CMC'],['ELC','HOSE','Công nghệ','Elcom'],
    ['VGI','UPCOM','Công nghệ','Viettel Global'],['CTR','UPCOM','Công nghệ','Viettel Construction'],
    ['MWG','HOSE','Bán lẻ','Thế Giới Di Động'],['PNJ','HOSE','Bán lẻ','PNJ'],['FRT','HOSE','Bán lẻ','FPT Retail'],['DGW','HOSE','Bán lẻ','Digiworld'],
    ['MSN','HOSE','Tiêu dùng','Masan'],['VNM','HOSE','Tiêu dùng','Vinamilk'],['SAB','HOSE','Tiêu dùng','Sabeco'],
    ['KDC','HOSE','Tiêu dùng','KIDO'],['QNS','UPCOM','Tiêu dùng','Đường Quảng Ngãi'],
    ['GAS','HOSE','Dầu khí','PV Gas'],['PLX','HOSE','Dầu khí','Petrolimex'],['PVD','HOSE','Dầu khí','PV Drilling'],
    ['PVS','HNX','Dầu khí','PTSC'],['PVT','HOSE','Dầu khí','PV Trans'],['BSR','HOSE','Dầu khí','Lọc hóa dầu Bình Sơn'],['OIL','UPCOM','Dầu khí','PV Oil'],
    ['POW','HOSE','Điện & năng lượng','PV Power'],['REE','HOSE','Điện & năng lượng','REE'],['GEX','HOSE','Điện & năng lượng','Gelex'],
    ['PC1','HOSE','Điện & năng lượng','PC1'],['NT2','HOSE','Điện & năng lượng','Nhơn Trạch 2'],
    ['DGC','HOSE','Hóa chất & phân bón','Đức Giang'],['DPM','HOSE','Hóa chất & phân bón','Đạm Phú Mỹ'],
    ['DCM','HOSE','Hóa chất & phân bón','Đạm Cà Mau'],['CSV','HOSE','Hóa chất & phân bón','Hóa chất Cơ bản MN'],
    ['VJC','HOSE','Vận tải & logistics','Vietjet'],['HVN','HOSE','Vận tải & logistics','Vietnam Airlines'],
    ['GMD','HOSE','Vận tải & logistics','Gemadept'],['VSC','HOSE','Vận tải & logistics','Viconship'],
    ['HAH','HOSE','Vận tải & logistics','Hải An'],['ACV','UPCOM','Vận tải & logistics','ACV'],
    ['CTD','HOSE','Xây dựng','Coteccons'],['HHV','HOSE','Xây dựng','Đèo Cả'],['VCG','HOSE','Xây dựng','Vinaconex'],['CII','HOSE','Xây dựng','CII'],
    ['VHC','HOSE','Thủy sản','Vĩnh Hoàn'],['ANV','HOSE','Thủy sản','Nam Việt'],['FMC','HOSE','Thủy sản','Sao Ta'],
    ['BVH','HOSE','Bảo hiểm','Bảo Việt'],['MSH','HOSE','Dệt may','May Sông Hồng'],['TNG','HNX','Dệt may','TNG'],['TCM','HOSE','Dệt may','Thành Công']
  ].map(([sym, ex, sector, name]) => ({ sym, ex, sector, name }));

  const INDICES = [
    { sym: 'VNINDEX', name: 'VN-Index' }, { sym: 'VN30', name: 'VN30' },
    { sym: 'HNX', name: 'HNX-Index' }, { sym: 'UPCOM', name: 'UPCoM-Index' }
  ];

  // ---------- Bước giá & biên độ ----------
  const BAND = { HOSE: 0.07, HNX: 0.10, UPCOM: 0.15 };
  const BAND_FIRST = { HOSE: 0.20, HNX: 0.30, UPCOM: 0.40 }; // ngày giao dịch đầu tiên / trở lại sau tạm ngừng 25 phiên
  const MAX_QTY = { HOSE: 500000, HNX: 1000000, UPCOM: 1000000 };
  const r3 = x => Math.round(x * 1000) / 1000;
  // HOSE: <10.000đ bước 10đ; 10.000–49.950đ bước 50đ; ≥50.000đ bước 100đ. HNX/UPCoM: 100đ.
  function tickSize(p, ex) { if (ex !== 'HOSE') return 0.1; return p < 10 ? 0.01 : p < 50 ? 0.05 : 0.1; }
  const floorTick = (x, ex) => { const t = tickSize(x, ex); return r3(Math.floor(x / t + 1e-7) * t); };
  const ceilTick = (x, ex) => { const t = tickSize(x, ex); return r3(Math.ceil(x / t - 1e-7) * t); };
  const roundTick = (x, ex) => { const t = tickSize(x, ex); return r3(Math.round(x / t) * t); };
  const onTick = (p, ex) => Math.abs(roundTick(p, ex) - p) < 1e-6;
  // Trần làm tròn xuống, sàn làm tròn lên theo bước giá; nếu trần/sàn trùng tham chiếu thì cộng/trừ 1 bước giá.
  function priceLimits(ref, ex, first = false) {
    if (!(ref > 0) || !BAND[ex]) return { ceil: null, floor: null };
    const b = (first ? BAND_FIRST : BAND)[ex], t = tickSize(ref, ex);
    let ceil = floorTick(ref * (1 + b), ex), floor = ceilTick(ref * (1 - b), ex);
    if (ceil <= ref) ceil = r3(ref + t);
    if (floor >= ref) floor = r3(Math.max(ref - t, t));
    return { ceil, floor };
  }

  // ---------- Lịch phiên (giờ Việt Nam) ----------
  const now = () => Date.now() / 1000;
  const dayKey = s => new Date((s + VN) * 1000).toISOString().slice(0, 10);
  const vnSec = (k, h = 0, m = 0) => { const [y, mo, d] = k.split('-').map(Number); return Date.UTC(y, mo - 1, d, h, m) / 1000 - VN; };
  const addDays = (k, n) => new Date(Date.parse(k + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const isWeekday = k => { const w = new Date(k + 'T00:00:00Z').getUTCDay(); return w > 0 && w < 6; };

  // Ngày đã có dữ liệu: lấy đúng theo các phiên VN-Index thật (tự loại ngày lễ, Tết).
  // Ngày chưa có dữ liệu: giả định T2–T6; nếu đã qua 15h mà nguồn vẫn không có phiên → coi là ngày nghỉ.
  const cal = { days: [], set: new Set(), first: null, last: null, at: 0 };
  function setCalendar(bars, at = now()) {
    cal.days = bars.map(b => dayKey(b.time)); cal.set = new Set(cal.days);
    cal.first = cal.days[0] || null; cal.last = cal.days[cal.days.length - 1] || null; cal.at = at;
  }
  function isTradingDay(k) {
    if (!isWeekday(k)) return false;
    if (cal.first && k >= cal.first && k <= cal.last) return cal.set.has(k);
    if (cal.last && k > cal.last && cal.at > vnSec(k, 15, 0)) return false;
    return true;
  }
  const stepTD = (k, dir) => { let d = addDays(k, dir); for (let i = 0; i < 40 && !isTradingDay(d); i++) d = addDays(d, dir); return d; };
  const nextTD = k => stepTD(k, 1), prevTD = k => stepTD(k, -1);
  const addTD = (k, n) => { let d = k; for (let i = 0; i < n; i++) d = nextTD(d); return d; };
  // Phiên mà bảng giá nên hiển thị: hôm nay nếu đã mở cửa, ngược lại là phiên gần nhất trước đó
  function sessionDay(t = now()) { const k = dayKey(t); return isTradingDay(k) && t >= vnSec(k, 9, 0) ? k : prevTD(k); }
  // Phiên hiệu lực của lệnh đặt lúc t: trước 14:45 của ngày giao dịch → phiên đó; còn lại → phiên kế tiếp
  function orderDay(t = now()) { const k = dayKey(t); return isTradingDay(k) && t < vnSec(k, 14, 45) ? k : nextTD(k); }
  // Thanh toán T+2: cổ phiếu và tiền bán về khoảng 13:00 ngày T+2 (giao dịch được trong phiên chiều)
  const settleTime = day => vnSec(addTD(day, 2), 13, 0);
  function sessionStatus(t = now()) {
    const k = dayKey(t);
    if (!isTradingDay(k)) return { code: 'closed', label: isWeekday(k) ? 'Market holiday' : 'Closed for the weekend', live: false };
    const m = Math.floor((t - vnSec(k)) / 60);
    if (m < 540) return { code: 'pre', label: 'Pre-open', live: false };
    if (m < 555) return { code: 'ato', label: 'Opening auction (ATO)', live: true };
    if (m < 690) return { code: 'open', label: 'Continuous trading · AM', live: true };
    if (m < 780) return { code: 'break', label: 'Lunch break', live: false };
    if (m < 870) return { code: 'open', label: 'Continuous trading · PM', live: true };
    if (m < 885) return { code: 'atc', label: 'Closing auction (ATC)', live: true };
    if (m < 900) return { code: 'pt', label: 'Negotiated trades', live: false };
    return { code: 'closed', label: 'Market closed', live: false };
  }

  // ---------- Ảnh chụp giá một mã ----------
  const typical = b => (b.high + b.low + b.close) / 3;
  /* o.sessionDay: phiên đang hiển thị. Nếu nến cuối của mã cũ hơn phiên này → mã KHÔNG có giao dịch
     (tạm ngừng, thiếu thanh khoản): hiển thị đứng giá, KL 0 – không lấy % của phiên trước.
     o.refOverride: tham chiếu UPCoM = bình quân gia quyền giá khớp liên tục phiên trước. */
  function snapshot(meta, bars, o = {}) {
    if (!bars || !bars.length) return null;
    const n = bars.length, last = bars[n - 1], lastDay = dayKey(last.time);
    const sd = o.sessionDay || lastDay, traded = lastDay >= sd, isIdx = meta.ex === 'INDEX';
    const prev = traded ? bars[n - 2] : last;
    let ref = prev ? prev.close : null, refApprox = false;
    const first = traded && !prev;
    if (first) { ref = last.open; refApprox = true; }
    else if (meta.ex === 'UPCOM') { if (o.refOverride > 0) ref = o.refOverride; else refApprox = true; }
    const lim = isIdx ? { ceil: null, floor: null } : priceLimits(ref, meta.ex, first);
    const histEnd = traded ? n - 1 : n, hist = bars.slice(Math.max(0, histEnd - 20), histEnd);
    const avg20 = hist.length ? hist.reduce((a, b) => a + b.volume, 0) / hist.length : null;
    const avgVal20 = hist.length ? hist.reduce((a, b) => a + typical(b) * b.volume * 1000, 0) / hist.length : null;
    const base = { ...meta, ref, refApprox, ...lim, avg20, avgVal20, time: last.time, day: lastDay, sessionDay: sd };
    if (!traded) return { ...base, noTrade: true, open: null, high: null, low: null, close: ref, chg: 0, pct: 0, volume: 0, value: 0, rvol: 0 };
    const close = last.close, chg = ref ? close - ref : null;
    return {
      ...base, noTrade: false, open: last.open, high: last.high, low: last.low, close, chg, pct: ref ? chg / ref * 100 : null,
      volume: last.volume, value: isIdx ? null : typical(last) * last.volume * 1000, rvol: avg20 ? last.volume / avg20 : null
    };
  }
  function priceClass(p, s) {
    if (p == null || !s || s.ref == null) return '';
    const e = 1e-6;
    if (s.ceil != null && Math.abs(p - s.ceil) < e) return 'ceil';
    if (s.floor != null && Math.abs(p - s.floor) < e) return 'floor';
    if (Math.abs(p - s.ref) < e) return 'ref';
    return p > s.ref ? 'up' : 'down';
  }

  // Keep stored sector IDs stable for existing filters and server-side alerts.
  const sectorNames = new Map([
    ['Ngân hàng', 'Banking'],
    ['Chứng khoán', 'Securities'],
    ['Bất động sản', 'Real estate'],
    ['Khu công nghiệp', 'Industrial parks'],
    ['Thép', 'Steel'],
    ['Công nghệ', 'Technology'],
    ['Bán lẻ', 'Retail'],
    ['Tiêu dùng', 'Consumer goods'],
    ['Dầu khí', 'Oil & gas'],
    ['Điện & năng lượng', 'Power & energy'],
    ['Hóa chất & phân bón', 'Chemicals & fertilizers'],
    ['Vận tải & logistics', 'Transport & logistics'],
    ['Xây dựng', 'Construction'],
    ['Thủy sản', 'Seafood'],
    ['Bảo hiểm', 'Insurance'],
    ['Dệt may', 'Textiles']
  ]);
  const sectorLabel = key => sectorNames.get(key) || key;

  LP.mkt = {
    sectorLabel,
    VN, DAY, UNIVERSE, INDICES, BAND, MAX_QTY, tickSize, floorTick, ceilTick, roundTick, onTick, priceLimits,
    now, dayKey, vnSec, addDays, isWeekday, cal, setCalendar, isTradingDay, nextTD, prevTD, addTD,
    sessionDay, orderDay, settleTime, sessionStatus, snapshot, priceClass, typical
  };
})();
