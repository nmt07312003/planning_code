import { expenseLabel, addDays, budgetCatalog, budgetProgress, financialInsights, monthlyTrend, shiftMonth, spendingCalendar, weeklyReport } from './finance-analysis.mjs';

const currency = n => `${new Intl.NumberFormat('en-GB').format(n)} ₫`;
const compact = n => `${new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 }).format(n / (Math.abs(n) >= 1e6 ? 1e6 : Math.abs(n) >= 1e3 ? 1e3 : 1))}${Math.abs(n) >= 1e6 ? 'M' : Math.abs(n) >= 1e3 ? 'k' : ''}`;
const dateLabel = key => key.split('-').reverse().join('/');
const monthLabel = key => `${Number(key.slice(5))}/${key.slice(0, 4)}`;
const kinds = [['tat-ca', 'All expenses'], ['ca-nhan', 'Personal'], ['gia-dinh', 'Household essentials'], ['chi-lon', 'Major expenses']];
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
  return el('details', { class: 'r-table' }, el('summary', {}, 'View data table'), el('div', { class: 'r-table-scroll' }, el('table', {},
    el('thead', {}, el('tr', {}, headers.map(h => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, rows.map(row => el('tr', {}, row.map((cell, i) => el(i ? 'td' : 'th', i ? {} : { scope: 'row' }, cell))))))));
}
function chart(labels, series, mode = 'bars', onSelect) {
  const width = Math.max(650, labels.length * 75 + 90), height = 270, left = 65, right = 20, top = 24, bottom = 42;
  const values = series.flatMap(s => s.values.filter(v => v !== null));
  if (!values.length) return el('p', { class: 'muted r-footnote' }, 'No trend data for this period.');
  const max = Math.max(1, ...values), raw = max / 4, power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(x => x * power).find(x => x >= raw), axisMax = Math.ceil(max / step) * step;
  const group = (width - left - right) / labels.length, x = i => left + (i + .5) * group;
  const y = value => top + (1 - value / axisMax) * (height - top - bottom);
  const esc = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${mode === 'bars' ? 'Bar chart' : 'Line chart'}: ${series.map(s => esc(s.name)).join(', ')}. See the table below for full figures.">`;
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
    bar.setAttribute('tabindex', '0'); bar.setAttribute('role', 'button'); bar.setAttribute('aria-label', `View details ${labels[Number(bar.dataset.rBar)]}`);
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
      button('‹', () => options.setDate(`${shiftMonth(date.slice(0, 7), -1)}-01`), { 'aria-label': `${prefix}: previous month` }),
      el('input', { type: 'month', value: date.slice(0, 7), 'aria-label': `${prefix}: selected month`, onchange: e => { if (/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)) options.setDate(`${e.target.value}-01`); } }),
      button('›', () => options.setDate(`${shiftMonth(date.slice(0, 7), 1)}-01`), { 'aria-label': `${prefix}: next month` }));
  }
  function renderCalendar() {
    calendarKind = readKind('lich-chi', calendarKind);
    const data = options.data(), date = options.date(), today = options.today(), month = date.slice(0, 7);
    const calendar = spendingCalendar(data, month, today, calendarKind), selected = calendar.days.find(x => x.date === date) || calendar.days[0];
    const grid = el('div', { class: 'r-calendar-grid', role: 'group', 'aria-label': `Spending calendar · ${monthLabel(month)}` },
      ...['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(t => el('span', { class: 'r-weekday' }, t)),
      ...Array.from({ length: calendar.offset }, () => el('span', { 'aria-hidden': 'true' })));
    for (const day of calendar.days) {
      const text = day.pending && !day.amount ? 'Amount missing' : day.amount ? compact(day.amount) : day.status === 'no-spend' ? '0 ₫ ✓' : '—';
      const status = day.status === 'unrecorded' ? 'no expenses recorded' : day.status === 'no-spend' ? 'confirmed no-spend day' : day.pending ? 'has entries with missing amounts' : currency(day.amount);
      grid.append(button('', () => options.setDate(day.date), {
        class: `r-day r-${day.status}${day.date === date ? ' selected' : ''}${day.date === today ? ' today' : ''}${day.future ? ' future' : ''}`,
        'data-day': day.date, tabindex: day.date === date ? '0' : '-1', 'aria-pressed': String(day.date === date),
        'aria-label': `${dateLabel(day.date)}: ${status}`, title: `${dateLabel(day.date)} · ${status}`,
        onkeydown: event => { const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key]; if (move) { event.preventDefault(); const next = addDays(day.date, move); options.setDate(next); document.querySelector(`[data-day="${next}"]`)?.focus(); } },
      }));
      const node = grid.lastChild; node.append(el('b', {}, String(Number(day.date.slice(8)))), el('span', {}, text));
      if (day.pending && day.amount) node.append(el('small', {}, `+${day.pending} missing amounts`));
    }
    const detail = el('section', { class: 'r-day-detail', 'aria-live': 'polite' },
      heading(`Spending on ${dateLabel(selected.date)}`, selected.pending ? `${selected.pending} entries missing amounts` : '',
        button(calendarKind === 'tat-ca' ? 'Add personal expense' : 'Add expense', () => options.addExpense(selected.date, calendarKind), { class: 'btn soft' })),
      el('strong', { class: 'r-detail-total num' }, currency(selected.amount)));
    if (!selected.entries.length) detail.append(el('p', { class: 'muted' }, selected.status === 'no-spend' ? 'You confirmed this was a no-spend day.' : selected.future ? 'Future date. No expenses recorded.' : 'No expenses recorded. This day has not been confirmed as a no-spend day.'));
    for (const entry of selected.entries) detail.append(button('', () => options.editExpense(entry), { class: 'r-entry', 'aria-label': `Edit ${expenseLabel(entry)} on ${dateLabel(entry.date)}` }));
    for (let i = 0; i < selected.entries.length; i++) {
      const entry = selected.entries[i], node = detail.querySelectorAll('.r-entry')[i];
      node.append(el('span', {}, `${entry.icon || '🧾'} ${expenseLabel(entry)}`), el('b', { class: 'num' }, entry.pending ? 'Amount missing' : currency(entry.amount)));
    }
    if (selected.canConfirm) detail.append(button(selected.status === 'no-spend' ? 'Undo no-spend confirmation' : 'Confirm no-spend day', async () => { await options.confirmNoSpend(selected.date); }, { class: 'btn ghost' }));
    roots.calendar.replaceChildren(
      heading('Spending calendar', 'Select a day to view its expenses. Spending levels are based on days with recorded spending this month.', monthPicker(date, 'Spending calendar'), select(calendarKind, kinds, value => { calendarKind = value; saveKind(value); renderCalendar(); }, 'Calendar expense group')),
      el('section', { class: 'card' }, grid,
        el('div', { class: 'r-calendar-legend' }, ...[['unrecorded', 'No entries'], ['no-spend', 'Confirmed no-spend day'], ['low', `Low ≤ ${compact(calendar.low)}`], ['medium', `Moderate ≤ ${compact(calendar.medium)}`], ['high', 'High'], ['pending', 'Amount missing']].map(([key, label]) => el('span', {}, el('i', { class: `r-${key}` }), label))), detail),
      el('p', { class: 'muted r-footnote' }, 'Blank days don’t count as no-spend days. Confirmation covers all expense groups and is unavailable for future dates.'));
  }
  function renderBudgets() {
    const data = options.data(), date = options.date(), progress = budgetProgress(data, date.slice(0, 7), options.today(), options.bigCategories());
    const list = el('div', { class: 'r-budget-list' });
    if (!progress.length) list.append(el('p', { class: 'muted' }, 'No budget set for this month. Set a limit for personal expenses, household essentials or an individual activity.'));
    for (const item of progress) list.append(el('article', { class: 'r-budget' },
      heading(item.name, item.pending ? `${item.pending} entries missing amounts` : '', button('Edit', () => options.editBudget(item), { 'aria-label': `Edit budget ${item.name}` })),
      el('div', { class: 'r-budget-numbers' }, el('b', { class: 'num' }, `${currency(item.spent)} / ${currency(item.amount)}`), el('span', { class: item.remaining < 0 ? 'r-warn' : 'muted' }, item.remaining < 0 ? `Over by ${currency(-item.remaining)}` : `Remaining ${currency(item.remaining)}`)),
      el('div', { class: `r-progress${item.ratio > 1 ? ' over' : ''}`, role: 'progressbar', 'aria-label': item.name, 'aria-valuenow': String(Math.min(100, Math.round(item.ratio * 100))), 'aria-valuemin': '0', 'aria-valuemax': '100' }, el('i', { style: `width:${Math.min(100, item.ratio * 100)}%` }))));
    roots.budgets.replaceChildren(heading(`Monthly budget ${monthLabel(date.slice(0, 7))}`, 'Set limits by group or activity. Group budgets include new activities automatically. Each limit is tracked independently.', monthPicker(date, 'Budgets'), button('+ Set budget', () => options.editBudget(null), { class: 'btn' })), el('section', { class: 'card' }, list));
  }
  function renderReports() {
    reportKind = readKind('thong-ke', reportKind);
    const data = options.data(), date = options.date(), week = weeklyReport(data, date, reportKind), trend = monthlyTrend(data, date.slice(0, 7), trendCount, reportKind);
    const facts = financialInsights(data, date, options.today(), reportKind, options.bigCategories());
    const scope = select(reportKind, kinds, value => { reportKind = value; saveKind(value); renderReports(); }, 'Report expense group');
    const datePicker = el('input', { type: 'date', value: date, 'aria-label': 'Report date', onchange: e => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) options.setDate(e.target.value); } });
    const weekly = el('section', { class: 'card r-report-card' },
      heading('Weekly spending', `${dateLabel(week.from)} – ${dateLabel(week.to)} · Recorded amounts`,
        button('‹', () => options.setDate(addDays(date, -7)), { 'aria-label': 'Previous week’s report' }), button('›', () => options.setDate(addDays(date, 7)), { 'aria-label': 'Next week’s report' })),
      chart(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], [{ name: 'Recorded spending', color: 'var(--r-expense)', values: week.rows.map(r => r.amount) }], 'bars', index => navigate('lich-chi', week.rows[index].date, reportKind)),
      el('div', { class: 'r-report-totals' }, el('div', {}, el('span', { class: 'muted' }, 'Total spending recorded this week'), el('b', { class: 'num' }, currency(week.total))), el('div', {}, el('span', { class: 'muted' }, 'Daily average (7 days)'), el('b', { class: 'num' }, currency(week.average)))),
      week.pending ? el('p', { class: 'r-warn' }, `${week.pending} entries missing amounts. Total spending is incomplete.`) : null,
      table(['Day', 'Recorded spending', 'Missing amounts'], week.rows.map(r => [dateLabel(r.date), currency(r.amount), String(r.pending)])));
    const populatedMonths = trend.filter(r => r.expense !== null || r.income !== null).length;
    const monthly = el('section', { class: 'card r-report-card' },
      heading('Monthly income and expense trends', 'Based on recorded amounts. Months without data appear as gaps.',
        select(String(trendCount), [['3', '3 months'], ['6', '6 months'], ['12', '12 months']], value => { trendCount = Number(value); renderReports(); }, 'Monthly report range'),
        select(trendMode, [['line', 'Line'], ['bars', 'Bar']], value => { trendMode = value; renderReports(); }, 'Monthly chart type')),
      el('div', { class: 'r-chart-legend' }, el('span', { style: '--swatch:var(--r-expense)' }, 'Expenses'), reportKind === 'tat-ca' ? el('span', { style: '--swatch:var(--r-income)' }, 'Income') : null),
      chart(trend.map(r => monthLabel(r.month)), [{ name: 'Expenses', color: 'var(--r-expense)', values: trend.map(r => r.expense) }, ...(reportKind === 'tat-ca' ? [{ name: 'Income', color: 'var(--r-income)', values: trend.map(r => r.income) }] : [])], trendMode),
      trendMode === 'line' && populatedMonths === 1 ? el('p', { class: 'muted r-footnote' }, 'Only one month has data. Points will connect when consecutive months have entries.') : null,
      table(['Month', 'Recorded spending', ...(reportKind === 'tat-ca' ? ['Income'] : [])], trend.map(r => [monthLabel(r.month), r.expense === null ? 'No entries' : currency(r.expense), ...(reportKind === 'tat-ca' ? [r.income === null ? 'No entries' : currency(r.income)] : [])])));
    const insights = el('section', { class: 'card r-report-card' }, heading('Financial insights', 'Based on your entries. Unspent income is tracked separately from savings.'));
    for (const fact of facts) {
      let text = fact.text;
      if (fact.budget) text = `Recorded ${currency(fact.budget.spent)} / budget ${currency(fact.budget.amount)}${fact.budget.remaining < 0 ? `, over by ${currency(-fact.budget.remaining)}` : ''}.`;
      if (fact.remaining !== undefined) text = `Income less recorded expenses: ${currency(fact.remaining)} (${new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 }).format(fact.remainingRatio * 100)}% of income). Savings are tracked separately.`;
      insights.append(el('div', { class: `r-insight ${fact.tone}` }, el('span', { class: 'r-insight-icon', 'aria-hidden': 'true' }, fact.tone === 'warning' ? '!' : '↗'), el('div', {}, el('h3', {}, fact.title), el('p', {}, text), fact.date ? button('View incomplete entries →', () => navigate('lich-chi', fact.date)) : fact.budget || fact.actionBudget ? button('View budgets →', () => navigate('ngan-sach', date)) : null)));
    }
    roots.reports.replaceChildren(heading('Reports & insights', 'Review weekly spending, monthly trends and items that need attention.', scope, datePicker, button('Today', () => options.setDate(options.today()))), weekly, monthly, insights);
  }
  function render(view) {
    if (view === 'lich-chi') renderCalendar();
    if (view === 'thong-ke') renderReports();
    if (view === 'ngan-sach') renderBudgets();
  }
  return { render, catalog: () => budgetCatalog(options.data(), options.bigCategories()) };
}
