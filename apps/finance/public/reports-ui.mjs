import { addDays, budgetCatalog, budgetProgress, financialInsights, monthlyTrend, shiftMonth, spendingCalendar, weeklyReport } from './finance-analysis.mjs';

const currency = n => `${new Intl.NumberFormat('vi-VN').format(n)} ₫`;
const compact = n => `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(n / (Math.abs(n) >= 1e6 ? 1e6 : Math.abs(n) >= 1e3 ? 1e3 : 1))}${Math.abs(n) >= 1e6 ? 'tr' : Math.abs(n) >= 1e3 ? 'k' : ''}`;
const dateLabel = key => key.split('-').reverse().join('/');
const monthLabel = key => `${Number(key.slice(5))}/${key.slice(0, 4)}`;
const kinds = [['tat-ca', 'Tất cả chi tiêu'], ['ca-nhan', 'Cá nhân'], ['gia-dinh', 'Thiết yếu - gia đình'], ['chi-lon', 'Khoản chi lớn']];
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.className = value;
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children.flat()) if (child !== null && child !== undefined && child !== false) node.append(child);
  return node;
}
const button = (text, click, attrs = {}) => el('button', { type: 'button', class: 'btn ghost', onclick: click, ...attrs }, text);
function select(value, choices, change, label) {
  return el('select', { 'aria-label': label, onchange: event => change(event.target.value) }, ...choices.map(([key, text]) => el('option', { value: key, selected: value === key }, text)));
}
function table(headers, rows) {
  return el('details', { class: 'r-table' }, el('summary', {}, 'Xem số liệu dạng bảng'), el('div', { class: 'r-table-scroll' }, el('table', {},
    el('thead', {}, el('tr', {}, headers.map(h => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, rows.map(row => el('tr', {}, row.map((cell, i) => el(i ? 'td' : 'th', i ? {} : { scope: 'row' }, cell))))))));
}
function chart(labels, series, mode = 'bars', onSelect) {
  const width = Math.max(650, labels.length * 75 + 90), height = 270, left = 65, right = 20, top = 24, bottom = 42;
  const values = series.flatMap(s => s.values.filter(v => v !== null));
  if (!values.length) return el('p', { class: 'muted r-footnote' }, 'Chưa có dữ liệu để vẽ xu hướng trong khoảng này.');
  const max = Math.max(1, ...values), raw = max / 4, power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(x => x * power).find(x => x >= raw), axisMax = Math.ceil(max / step) * step;
  const group = (width - left - right) / labels.length, x = i => left + (i + .5) * group;
  const y = value => top + (1 - value / axisMax) * (height - top - bottom);
  const esc = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${mode === 'bars' ? 'Biểu đồ cột' : 'Biểu đồ đường'}: ${series.map(s => esc(s.name)).join(', ')}. Số liệu đầy đủ ở bảng bên dưới.">`;
  for (let tick = 0; tick <= axisMax + step / 10; tick += step) svg += `<line x1="${left}" y1="${y(tick)}" x2="${width - right}" y2="${y(tick)}" stroke="var(--line)" stroke-dasharray="3 5"/><text x="${left - 10}" y="${y(tick) + 4}" fill="var(--muted)" text-anchor="end" font-size="11">${compact(tick)}</text>`;
  labels.forEach((label, i) => { svg += `<text x="${x(i)}" y="${height - 12}" text-anchor="middle" fill="var(--muted)" font-size="11">${esc(label)}</text>`; });
  series.forEach((s, si) => {
    if (mode === 'line') {
      let segment = [];
      const flush = () => { if (segment.length > 1) svg += `<polyline points="${segment.join(' ')}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round"/>`; segment = []; };
      s.values.forEach((v, i) => { if (v === null) flush(); else segment.push(`${x(i)},${y(v)}`); }); flush();
    }
    s.values.forEach((v, i) => {
      if (v === null) return;
      const bw = Math.min(44, group / (series.length + 1)), center = x(i) + (mode === 'bars' ? (si - (series.length - 1) / 2) * (bw + 4) : 0);
      const title = `${esc(labels[i])} · ${esc(s.name)}: ${currency(v)}`;
      if (mode === 'bars') svg += `<rect data-r-bar="${i}" x="${center - bw / 2}" y="${v ? y(v) : y(0) - 1}" width="${bw}" height="${Math.max(1, y(0) - y(v))}" rx="5" fill="${s.color}"><title>${title}</title></rect>`;
      else {
        svg += `<circle cx="${center}" cy="${y(v)}" r="5" fill="${s.color}" stroke="var(--card)" stroke-width="2"><title>${title}</title></circle>`;
        if (s.values.filter(value => value !== null).length === 1) svg += `<text x="${center}" y="${y(v) - 11}" text-anchor="middle" fill="${s.color}" font-size="11">${compact(v)}</text>`;
      }
    });
  });
  svg += '</svg>';
  const inner = el('div', { class: 'r-chart-inner', style: `min-width:${width}px` }); inner.innerHTML = svg;
  if (onSelect) for (const bar of inner.querySelectorAll('[data-r-bar]')) {
    bar.setAttribute('tabindex', '0'); bar.setAttribute('role', 'button'); bar.setAttribute('aria-label', `Xem chi tiết ${labels[Number(bar.dataset.rBar)]}`);
    bar.addEventListener('click', () => onSelect(Number(bar.dataset.rBar)));
    bar.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(Number(bar.dataset.rBar)); } });
  }
  return el('div', { class: 'r-chart-scroll' }, inner);
}

export function createFinanceReports(options) {
  let calendarKind = 'tat-ca', reportKind = 'tat-ca', trendCount = 6, trendMode = 'line';
  const roots = { calendar: document.getElementById('finance-calendar'), reports: document.getElementById('finance-reports'), budgets: document.getElementById('finance-budgets') };
  const navigate = (view, date, kind) => options.navigate(view, date, kind);
  function readKind(view, fallback) {
    if (location.hash.slice(1).split('?')[0] !== view) return fallback;
    const kind = new URLSearchParams(location.hash.split('?')[1] || '').get('kind');
    return kinds.some(([key]) => key === kind) ? kind : fallback;
  }
  function saveKind(kind) {
    const [view, query] = location.hash.slice(1).split('?');
    const params = new URLSearchParams(query || '');
    params.set('kind', kind);
    history.replaceState(history.state, '', `${location.pathname}${location.search}#${view}?${params}`);
  }
  function heading(title, subtitle, ...actions) {
    return el('div', { class: 'r-heading' }, el('div', {}, el('h2', {}, title), subtitle ? el('p', { class: 'muted' }, subtitle) : null), el('div', { class: 'r-actions' }, actions));
  }
  function monthPicker(date, prefix) {
    return el('div', { class: 'r-actions' },
      button('‹', () => options.setDate(`${shiftMonth(date.slice(0, 7), -1)}-01`), { 'aria-label': `${prefix}: tháng trước` }),
      el('input', { type: 'month', value: date.slice(0, 7), 'aria-label': `${prefix}: tháng đang xem`, onchange: e => { if (/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)) options.setDate(`${e.target.value}-01`); } }),
      button('›', () => options.setDate(`${shiftMonth(date.slice(0, 7), 1)}-01`), { 'aria-label': `${prefix}: tháng sau` }));
  }
  function renderCalendar() {
    calendarKind = readKind('lich-chi', calendarKind);
    const data = options.data(), date = options.date(), today = options.today(), month = date.slice(0, 7);
    const calendar = spendingCalendar(data, month, today, calendarKind), selected = calendar.days.find(x => x.date === date) || calendar.days[0];
    const grid = el('div', { class: 'r-calendar-grid', role: 'group', 'aria-label': `Lịch chi tiêu tháng ${monthLabel(month)}` },
      ...['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(t => el('span', { class: 'r-weekday' }, t)),
      ...Array.from({ length: calendar.offset }, () => el('span', { 'aria-hidden': 'true' })));
    for (const day of calendar.days) {
      const text = day.pending && !day.amount ? 'Chưa điền' : day.amount ? compact(day.amount) : day.status === 'no-spend' ? '0 ₫ ✓' : '—';
      const status = day.status === 'unrecorded' ? 'chưa ghi chi' : day.status === 'no-spend' ? 'đã xác nhận không chi' : day.pending ? 'có khoản chưa điền số tiền' : currency(day.amount);
      grid.append(button('', () => options.setDate(day.date), {
        class: `r-day r-${day.status}${day.date === date ? ' selected' : ''}${day.date === today ? ' today' : ''}${day.future ? ' future' : ''}`,
        'data-day': day.date, tabindex: day.date === date ? '0' : '-1', 'aria-pressed': String(day.date === date),
        'aria-label': `${dateLabel(day.date)}: ${status}`, title: `${dateLabel(day.date)} · ${status}`,
        onkeydown: event => { const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key]; if (move) { event.preventDefault(); const next = addDays(day.date, move); options.setDate(next); document.querySelector(`[data-day="${next}"]`)?.focus(); } },
      }));
      const node = grid.lastChild; node.append(el('b', {}, String(Number(day.date.slice(8)))), el('span', {}, text));
      if (day.pending && day.amount) node.append(el('small', {}, `+${day.pending} chưa điền`));
    }
    const detail = el('section', { class: 'r-day-detail', 'aria-live': 'polite' },
      heading(`Chi tiêu ngày ${dateLabel(selected.date)}`, selected.pending ? `${selected.pending} khoản chưa điền số tiền` : '',
        button(calendarKind === 'tat-ca' ? 'Ghi khoản cá nhân' : 'Ghi khoản chi', () => options.addExpense(selected.date, calendarKind), { class: 'btn soft' })),
      el('strong', { class: 'r-detail-total num' }, currency(selected.amount)));
    if (!selected.entries.length) detail.append(el('p', { class: 'muted' }, selected.status === 'no-spend' ? 'Bạn đã xác nhận không có chi tiêu trong ngày này.' : selected.future ? 'Ngày chưa đến. Chưa có khoản chi được ghi.' : 'Chưa có khoản chi được ghi; chưa kết luận là ngày không chi.'));
    for (const entry of selected.entries) detail.append(button('', () => options.editExpense(entry), { class: 'r-entry', 'aria-label': `Sửa ${entry.name} ngày ${dateLabel(entry.date)}` }));
    for (let i = 0; i < selected.entries.length; i++) {
      const entry = selected.entries[i], node = detail.querySelectorAll('.r-entry')[i];
      node.append(el('span', {}, `${entry.icon || '🧾'} ${entry.name}`), el('b', { class: 'num' }, entry.pending ? 'Chưa điền' : currency(entry.amount)));
    }
    if (selected.canConfirm) detail.append(button(selected.status === 'no-spend' ? 'Bỏ xác nhận không chi' : 'Xác nhận ngày này không chi', async () => { await options.confirmNoSpend(selected.date); }, { class: 'btn ghost' }));
    roots.calendar.replaceChildren(
      heading('Lịch chi tiêu', 'Chọn một ngày để xem các khoản đã ghi. Màu chi ít/vừa/nhiều được chia theo các ngày có chi trong tháng.', monthPicker(date, 'Lịch chi tiêu'), select(calendarKind, kinds, value => { calendarKind = value; saveKind(value); renderCalendar(); }, 'Nhóm chi trên lịch')),
      el('section', { class: 'card' }, grid,
        el('div', { class: 'r-calendar-legend' }, ...[['unrecorded', 'Chưa ghi'], ['no-spend', 'Đã xác nhận không chi'], ['low', `Chi ít ≤ ${compact(calendar.low)}`], ['medium', `Chi vừa ≤ ${compact(calendar.medium)}`], ['high', 'Chi nhiều'], ['pending', 'Chưa điền tiền']].map(([key, label]) => el('span', {}, el('i', { class: `r-${key}` }), label))), detail),
      el('p', { class: 'muted r-footnote' }, 'Ô trống không được tự tính là ngày không chi. Xác nhận không chi áp dụng cho tất cả nhóm chi, không áp dụng cho ngày tương lai.'));
  }
  function renderBudgets() {
    const data = options.data(), date = options.date(), progress = budgetProgress(data, date.slice(0, 7), options.today(), options.bigCategories());
    const list = el('div', { class: 'r-budget-list' });
    if (!progress.length) list.append(el('p', { class: 'muted' }, 'Chưa đặt ngân sách tháng này. Bạn có thể đặt cho cả nhóm Cá nhân, Thiết yếu - gia đình, hoặc từng hoạt động riêng.'));
    for (const item of progress) list.append(el('article', { class: 'r-budget' },
      heading(item.name, item.pending ? `${item.pending} khoản chưa điền tiền` : '', button('Sửa', () => options.editBudget(item), { 'aria-label': `Sửa ngân sách ${item.name}` })),
      el('div', { class: 'r-budget-numbers' }, el('b', { class: 'num' }, `${currency(item.spent)} / ${currency(item.amount)}`), el('span', { class: item.remaining < 0 ? 'r-warn' : 'muted' }, item.remaining < 0 ? `Vượt ${currency(-item.remaining)}` : `Còn ${currency(item.remaining)}`)),
      el('div', { class: `r-progress${item.ratio > 1 ? ' over' : ''}`, role: 'progressbar', 'aria-label': item.name, 'aria-valuenow': String(Math.min(100, Math.round(item.ratio * 100))), 'aria-valuemin': '0', 'aria-valuemax': '100' }, el('i', { style: `width:${Math.min(100, item.ratio * 100)}%` }))));
    roots.budgets.replaceChildren(heading(`Ngân sách tháng ${monthLabel(date.slice(0, 7))}`, 'Đặt cho cả nhóm hoặc từng hoạt động. Ngân sách nhóm tính mọi khoản chi thuộc nhóm, kể cả hoạt động thêm mới; các hạn mức được theo dõi riêng.', monthPicker(date, 'Ngân sách'), button('+ Đặt ngân sách', () => options.editBudget(null), { class: 'btn' })), el('section', { class: 'card' }, list));
  }
  function renderReports() {
    reportKind = readKind('thong-ke', reportKind);
    const data = options.data(), date = options.date(), week = weeklyReport(data, date, reportKind), trend = monthlyTrend(data, date.slice(0, 7), trendCount, reportKind);
    const facts = financialInsights(data, date, options.today(), reportKind, options.bigCategories());
    const scope = select(reportKind, kinds, value => { reportKind = value; saveKind(value); renderReports(); }, 'Nhóm chi trong báo cáo');
    const datePicker = el('input', { type: 'date', value: date, 'aria-label': 'Ngày đang xem báo cáo', onchange: e => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) options.setDate(e.target.value); } });
    const weekly = el('section', { class: 'card r-report-card' },
      heading('Chi tiêu trong tuần', `${dateLabel(week.from)} – ${dateLabel(week.to)} · Số tiền đã ghi`,
        button('‹', () => options.setDate(addDays(date, -7)), { 'aria-label': 'Báo cáo tuần trước' }), button('›', () => options.setDate(addDays(date, 7)), { 'aria-label': 'Báo cáo tuần sau' })),
      chart(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'], [{ name: 'Chi đã ghi', color: 'var(--r-expense)', values: week.rows.map(r => r.amount) }], 'bars', index => navigate('lich-chi', week.rows[index].date, reportKind)),
      el('div', { class: 'r-report-totals' }, el('div', {}, el('span', { class: 'muted' }, 'Tổng chi đã ghi trong tuần'), el('b', { class: 'num' }, currency(week.total))), el('div', {}, el('span', { class: 'muted' }, 'Trung bình / 7 ngày'), el('b', { class: 'num' }, currency(week.average)))),
      week.pending ? el('p', { class: 'r-warn' }, `${week.pending} khoản chưa điền tiền; tổng chi chưa đầy đủ.`) : null,
      table(['Ngày', 'Chi đã ghi', 'Khoản chưa điền'], week.rows.map(r => [dateLabel(r.date), currency(r.amount), String(r.pending)])));
    const populatedMonths = trend.filter(r => r.expense !== null || r.income !== null).length;
    const monthly = el('section', { class: 'card r-report-card' },
      heading('Xu hướng thu và chi theo tháng', 'Chi tiết số tiền đã ghi; tháng chưa có dữ liệu được để trống, không suy thành 0.',
        select(String(trendCount), [['3', '3 tháng'], ['6', '6 tháng'], ['12', '12 tháng']], value => { trendCount = Number(value); renderReports(); }, 'Khoảng báo cáo tháng'),
        select(trendMode, [['line', 'Đường'], ['bars', 'Cột']], value => { trendMode = value; renderReports(); }, 'Kiểu biểu đồ tháng')),
      el('div', { class: 'r-chart-legend' }, el('span', { style: '--swatch:var(--r-expense)' }, 'Chi tiêu'), reportKind === 'tat-ca' ? el('span', { style: '--swatch:var(--r-income)' }, 'Thu nhập') : null),
      chart(trend.map(r => monthLabel(r.month)), [{ name: 'Chi tiêu', color: 'var(--r-expense)', values: trend.map(r => r.expense) }, ...(reportKind === 'tat-ca' ? [{ name: 'Thu nhập', color: 'var(--r-income)', values: trend.map(r => r.income) }] : [])], trendMode),
      trendMode === 'line' && populatedMonths === 1 ? el('p', { class: 'muted r-footnote' }, 'Mới có một tháng dữ liệu nên mỗi nhóm hiện một điểm. Các tháng có dữ liệu liền nhau sẽ được nối thành đường.') : null,
      table(['Tháng', 'Chi đã ghi', ...(reportKind === 'tat-ca' ? ['Thu nhập'] : [])], trend.map(r => [monthLabel(r.month), r.expense === null ? 'Chưa ghi' : currency(r.expense), ...(reportKind === 'tat-ca' ? [r.income === null ? 'Chưa ghi' : currency(r.income)] : [])])));
    const insights = el('section', { class: 'card r-report-card' }, heading('Nhận xét tài chính tự động', 'Tính từ các khoản bạn đã ghi; không dùng số liệu minh họa và không tự coi tiền còn lại là tiết kiệm.'));
    for (const fact of facts) {
      let text = fact.text;
      if (fact.budget) text = `Đã ghi ${currency(fact.budget.spent)} / ngân sách ${currency(fact.budget.amount)}${fact.budget.remaining < 0 ? `; vượt ${currency(-fact.budget.remaining)}` : ''}.`;
      if (fact.remaining !== undefined) text = `Thu trừ chi đã ghi: ${currency(fact.remaining)} (${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(fact.remainingRatio * 100)}% thu nhập). Đây không phải số tiền đã tiết kiệm.`;
      insights.append(el('div', { class: `r-insight ${fact.tone}` }, el('span', { class: 'r-insight-icon', 'aria-hidden': 'true' }, fact.tone === 'warning' ? '!' : '↗'), el('div', {}, el('h3', {}, fact.title), el('p', {}, text), fact.date ? button('Xem khoản chưa điền →', () => navigate('lich-chi', fact.date)) : fact.budget || fact.actionBudget ? button('Xem ngân sách →', () => navigate('ngan-sach', date)) : null)));
    }
    roots.reports.replaceChildren(heading('Báo cáo & phân tích', 'Xem tuần, theo dõi xu hướng tháng, rồi kiểm tra các điểm cần chú ý.', scope, datePicker, button('Hôm nay', () => options.setDate(options.today()))), weekly, monthly, insights);
  }
  function render(view) {
    if (view === 'lich-chi') renderCalendar();
    if (view === 'thong-ke') renderReports();
    if (view === 'ngan-sach') renderBudgets();
  }
  return { render, catalog: () => budgetCatalog(options.data(), options.bigCategories()) };
}
