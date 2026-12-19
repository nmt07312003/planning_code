/* Chỉ báo kỹ thuật. Mọi hàm trả về mảng cùng độ dài đầu vào, null khi chưa đủ dữ liệu. */
(function () {
  function sma(a, n) {
    const out = new Array(a.length).fill(null); let s = 0;
    for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) out[i] = s / n; }
    return out;
  }
  // EMA (khởi tạo bằng SMA n giá trị đầu, bỏ qua null ở đầu chuỗi)
  function emaSparse(a, n) {
    const out = new Array(a.length).fill(null); const k = 2 / (n + 1); let buf = [], prev = null;
    for (let i = 0; i < a.length; i++) {
      if (a[i] == null) continue;
      if (prev == null) { buf.push(a[i]); if (buf.length === n) { prev = buf.reduce((x, y) => x + y, 0) / n; out[i] = prev; } continue; }
      prev = a[i] * k + prev * (1 - k); out[i] = prev;
    }
    return out;
  }
  function rsi(c, n = 14) {
    const out = new Array(c.length).fill(null); let g = 0, l = 0;
    for (let i = 1; i < c.length; i++) {
      const d = c[i] - c[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
      if (i <= n) { g += up; l += dn; if (i === n) { g /= n; l /= n; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } }
      else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
    }
    return out;
  }
  function macd(c, f = 12, s = 26, sig = 9) {
    const ef = emaSparse(c, f), es = emaSparse(c, s);
    const m = c.map((_, i) => (ef[i] != null && es[i] != null) ? ef[i] - es[i] : null);
    const sg = emaSparse(m, sig);
    return { macd: m, signal: sg, hist: m.map((v, i) => (v != null && sg[i] != null) ? v - sg[i] : null) };
  }
  function bollinger(c, n = 20, k = 2) {
    const mid = sma(c, n), up = [], lo = [];
    for (let i = 0; i < c.length; i++) {
      if (mid[i] == null) { up.push(null); lo.push(null); continue; }
      let v = 0; for (let j = i - n + 1; j <= i; j++) v += (c[j] - mid[i]) ** 2;
      const sd = Math.sqrt(v / n); up.push(mid[i] + k * sd); lo.push(mid[i] - k * sd);
    }
    return { mid, up, lo };
  }
  function atr(bars, n = 14) {
    const tr = bars.map((b, i) => i === 0 ? b.high - b.low : Math.max(b.high - b.low, Math.abs(b.high - bars[i - 1].close), Math.abs(b.low - bars[i - 1].close)));
    const out = new Array(bars.length).fill(null); let p = null;
    for (let i = 0; i < tr.length; i++) {
      if (i === n - 1) { p = tr.slice(0, n).reduce((a, b) => a + b, 0) / n; out[i] = p; }
      else if (i >= n) { p = (p * (n - 1) + tr[i]) / n; out[i] = p; }
    }
    return out;
  }
  function obv(bars) {
    const out = []; let v = 0;
    bars.forEach((b, i) => { if (i > 0) { if (b.close > bars[i - 1].close) v += b.volume; else if (b.close < bars[i - 1].close) v -= b.volume; } out.push(v); });
    return out;
  }
  function mfi(bars, n = 14) {
    const tp = bars.map(b => (b.high + b.low + b.close) / 3);
    const out = new Array(bars.length).fill(null);
    for (let i = n; i < bars.length; i++) {
      let pos = 0, neg = 0;
      for (let j = i - n + 1; j <= i; j++) { const f = tp[j] * bars[j].volume; if (tp[j] > tp[j - 1]) pos += f; else if (tp[j] < tp[j - 1]) neg += f; }
      out[i] = neg === 0 ? 100 : 100 - 100 / (1 + pos / neg);
    }
    return out;
  }
  function cmf(bars, n = 20) {
    const mfv = bars.map(b => { const r = b.high - b.low; return r === 0 ? 0 : ((b.close - b.low) - (b.high - b.close)) / r * b.volume; });
    const out = new Array(bars.length).fill(null);
    for (let i = n - 1; i < bars.length; i++) {
      let a = 0, v = 0; for (let j = i - n + 1; j <= i; j++) { a += mfv[j]; v += bars[j].volume; }
      out[i] = v ? a / v : 0;
    }
    return out;
  }
  // Hỗ trợ/kháng cự đơn giản: đáy/đỉnh cục bộ gần nhất (cửa sổ k phiên mỗi bên)
  function pivots(bars, k = 5, lookback = 120) {
    const s = Math.max(k, bars.length - lookback), res = [], sup = [];
    for (let i = s; i < bars.length - k; i++) {
      let hi = true, lo = true;
      for (let j = i - k; j <= i + k; j++) { if (bars[j].high > bars[i].high) hi = false; if (bars[j].low < bars[i].low) lo = false; }
      if (hi) res.push(bars[i].high); if (lo) sup.push(bars[i].low);
    }
    const last = bars[bars.length - 1].close;
    return {
      support: sup.filter(x => x < last).sort((a, b) => b - a)[0] ?? null,
      resistance: res.filter(x => x > last).sort((a, b) => a - b)[0] ?? null
    };
  }
  // Gộp nến ngày thành tuần/tháng
  function aggregate(bars, mode) {
    const key = (t) => { const d = new Date(t * 1000); if (mode === 'M') return d.getUTCFullYear() * 12 + d.getUTCMonth();
      const day = (d.getUTCDay() + 6) % 7; return Math.floor((t - day * 86400) / 86400); };
    const out = [];
    for (const b of bars) {
      const k = key(b.time), last = out[out.length - 1];
      if (last && last._k === k) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; last.volume += b.volume; }
      else out.push({ _k: k, time: b.time, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume });
    }
    return out.map(({ _k, ...b }) => b);
  }
  // Độ biến động năm hóa (độ lệch chuẩn lợi suất log n phiên × √250), %
  function volatility(c, n = 20) {
    const k = c.length - 1; if (k < 2) return null;
    const r = []; for (let i = Math.max(1, k - n + 1); i <= k; i++) r.push(Math.log(c[i] / c[i - 1]));
    const m = r.reduce((a, x) => a + x, 0) / r.length;
    return Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, r.length - 1)) * Math.sqrt(250) * 100;
  }
  // Accumulation/Distribution (Chaikin): cộng dồn KL × vị trí giá đóng trong biên độ phiên
  function ad(bars) {
    const out = []; let s = 0;
    for (const b of bars) { const r = b.high - b.low; s += r === 0 ? 0 : ((b.close - b.low) - (b.high - b.close)) / r * b.volume; out.push(s); }
    return out;
  }
  // %B Bollinger: vị trí giá trong dải (0 = dải dưới, 1 = dải trên)
  function pctB(c, n = 20, k = 2) { const b = bollinger(c, n, k); return c.map((x, i) => b.up[i] != null && b.up[i] !== b.lo[i] ? (x - b.lo[i]) / (b.up[i] - b.lo[i]) : null); }
  // Mẫu hình nến cơ bản (chỉ minh họa hình dạng, không phải tín hiệu)
  function patterns(bars, from = 0) {
    const out = [];
    for (let i = Math.max(1, from); i < bars.length; i++) {
      const b = bars[i], p = bars[i - 1], r = b.high - b.low; if (r <= 0) continue;
      const body = Math.abs(b.close - b.open), up = b.high - Math.max(b.open, b.close), lo = Math.min(b.open, b.close) - b.low;
      const pBody = Math.abs(p.close - p.open), back = bars[Math.max(0, i - 5)].close;
      if (p.close < p.open && b.close > b.open && b.open <= p.close && b.close >= p.open && body > pBody) out.push({ i, type: 'bull_engulf', bull: true, label: 'Bullish engulfing' });
      else if (p.close > p.open && b.close < b.open && b.open >= p.close && b.close <= p.open && body > pBody) out.push({ i, type: 'bear_engulf', bull: false, label: 'Bearish engulfing' });
      else if (body <= r * 0.35 && lo >= 2 * body && up <= r * 0.2 && b.close < back) out.push({ i, type: 'hammer', bull: true, label: 'Hammer' });
      else if (body <= r * 0.35 && up >= 2 * body && lo <= r * 0.2 && b.close > back) out.push({ i, type: 'shooting', bull: false, label: 'Shooting star' });
      else if (body <= r * 0.08) out.push({ i, type: 'doji', bull: null, label: 'Doji' });
    }
    return out;
  }
  // Fibonacci thoái lui giữa đỉnh và đáy trong lookback phiên; chiều theo vị trí đỉnh/đáy
  function fibo(bars, lookback = 120) {
    const s = bars.slice(-lookback); if (s.length < 10) return null;
    let hi = 0, lo = 0; s.forEach((b, i) => { if (b.high > s[hi].high) hi = i; if (b.low < s[lo].low) lo = i; });
    const H = s[hi].high, L = s[lo].low, upMove = lo < hi; // đáy trước đỉnh → sóng tăng, mức thoái lui tính từ đỉnh xuống
    return { hi: H, lo: L, upMove, levels: [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1].map(r => ({ r, p: upMove ? H - (H - L) * r : L + (H - L) * r })) };
  }
  // Đường xu hướng tự động: nối 2 đáy cục bộ gần nhất đang nâng dần (hỗ trợ) / 2 đỉnh hạ dần (kháng cự)
  function trendlines(bars, k = 5, lookback = 160) {
    const s = Math.max(k, bars.length - lookback), hs = [], ls = [];
    for (let i = s; i < bars.length - k; i++) {
      let hi = true, lo = true;
      for (let j = i - k; j <= i + k; j++) { if (bars[j].high > bars[i].high) hi = false; if (bars[j].low < bars[i].low) lo = false; }
      if (hi) hs.push(i); if (lo) ls.push(i);
    }
    const line = (idx, key, ok) => {
      for (let a = idx.length - 1; a >= 1; a--) for (let b = a - 1; b >= 0 && b >= a - 3; b--) {
        const i1 = idx[b], i2 = idx[a], p1 = bars[i1][key], p2 = bars[i2][key];
        if (!ok(p1, p2)) continue;
        const slope = (p2 - p1) / (i2 - i1), n = bars.length - 1, pe = p2 + slope * (n - i2);
        if (pe <= 0) continue;
        return { i1, p1, i2, p2, n, pe, slope };
      }
      return null;
    };
    return { sup: line(ls, 'low', (a, b) => b > a), res: line(hs, 'high', (a, b) => b < a) };
  }
  window.IND = { sma, ema: emaSparse, rsi, macd, bollinger, atr, obv, mfi, cmf, ad, pctB, pivots, aggregate, volatility, patterns, fibo, trendlines };
  if (window.LP) window.LP.ind = window.IND;
})();
