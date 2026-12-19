const SCOPES = { 'ca-nhan': 'Personal', 'gia-dinh': 'Household essentials', 'chi-lon': 'Major expenses' };
const validMonth = value => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
export function addDays(key, count) {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}
export function monthBounds(month) {
  if (!validMonth(month)) throw new Error('Invalid month');
  const date = new Date(`${month}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  date.setUTCDate(0);
  return { from: `${month}-01`, to: date.toISOString().slice(0, 10), days: date.getUTCDate() };
}
export function shiftMonth(month, count) {
  const date = new Date(`${month}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + count);
  return date.toISOString().slice(0, 7);
}
export function weekBounds(key) {
  const weekday = new Date(`${key}T12:00:00Z`).getUTCDay();
  const from = addDays(key, -((weekday + 6) % 7));
  return { from, to: addDays(from, 6) };
}
// Localise the built-in template labels at display time only. Older ledgers
// use the original names for matching entries without an activity ID.
const templateLabels = new Map([
  ['Ăn sáng', 'Breakfast'], ['Ăn trưa', 'Lunch'], ['Ăn tối', 'Dinner'],
  ['Cà phê', 'Coffee'], ['Trà sữa', 'Milk tea'], ['Xăng xe', 'Fuel'],
  ['Đi chợ', 'Groceries'], ['Gửi xe', 'Parking'], ['Mua sắm', 'Shopping'],
  ['Điện thoại', 'Phone'], ['Tiền điện', 'Electricity'], ['Tiền nước', 'Water'],
  ['Đồ dùng nhà', 'Household supplies'], ['Sửa chữa', 'Repairs'],
  ['Hiếu hỉ', 'Social obligations'], ['Ăn ngoài cả nhà', 'Family dining'],
]);
export const templateLabel = name => templateLabels.get(name) ?? name;
export const expenseLabel = entry => entry.activityId ? templateLabel(entry.name) : entry.name;

const normalize = value => String(value || '').trim().toLocaleLowerCase('vi');
const sum = rows => rows.reduce((total, row) => total + row.amount, 0);

export function expenseEntries(data) {
  return [['personal', 'ca-nhan'], ['family', 'gia-dinh'], ['big', 'chi-lon']].flatMap(([key, kind]) =>
    (data[key] || []).filter(x => validDate(x.date) && Number.isSafeInteger(x.amount) && x.amount >= 0).map(x => {
      const template = kind !== 'chi-lon' && (data.templates || []).find(t => t.scope === kind && (t.id === x.activityId || (!x.activityId && normalize(t.name) === normalize(x.name))));
      const categoryKey = kind === 'chi-lon' ? `${kind}:c:${x.category}` : `${kind}:${x.activityId || template ? `t:${x.activityId || template.id}` : `n:${normalize(x.name)}`}`;
      return { ...x, kind, categoryKey, categoryName: template ? templateLabel(template.name) : expenseLabel(x), pending: kind !== 'chi-lon' && x.amount === 0 };
    }));
}
export function budgetCatalog(data, bigCategories = []) {
  const catalog = new Map([
    ['all', { key: 'all', name: 'All expenses' }],
    ['scope:ca-nhan', { key: 'scope:ca-nhan', name: 'Personal expenses · All activities' }],
    ['scope:gia-dinh', { key: 'scope:gia-dinh', name: 'Household essentials · All activities' }],
  ]);
  for (const t of data.templates || []) {
    if (SCOPES[t.scope]) catalog.set(`${t.scope}:t:${t.id}`, { key: `${t.scope}:t:${t.id}`, name: `${SCOPES[t.scope]} · ${templateLabel(t.name)}` });
  }
  for (const c of bigCategories) catalog.set(`chi-lon:c:${c.id}`, { key: `chi-lon:c:${c.id}`, name: `Major expenses · ${c.name}` });
  for (const x of expenseEntries(data)) if (!catalog.has(x.categoryKey)) catalog.set(x.categoryKey, { key: x.categoryKey, name: `${SCOPES[x.kind]} · ${x.categoryName}` });
  for (const b of data.monthlyBudgets || []) if (!catalog.has(b.categoryKey)) catalog.set(b.categoryKey, { key: b.categoryKey, name: b.name });
  return [...catalog.values()];
}
export function budgetProgress(data, month, today, bigCategories = []) {
  const bounds = monthBounds(month), cutoff = bounds.to < today ? bounds.to : today;
  const entries = expenseEntries(data).filter(x => x.date >= bounds.from && x.date <= cutoff);
  const catalog = budgetCatalog(data, bigCategories);
  return (data.monthlyBudgets || []).filter(b => b.month === month).map(b => {
    const list = b.categoryKey === 'all' ? entries : b.categoryKey.startsWith('scope:')
      ? entries.filter(x => x.kind === b.categoryKey.slice('scope:'.length))
      : entries.filter(x => x.categoryKey === b.categoryKey);
    const spent = sum(list);
    return { ...b, name: catalog.find(c => c.key === b.categoryKey)?.name || b.name, spent, remaining: b.amount - spent, pending: list.filter(x => x.pending).length, ratio: b.amount > 0 ? spent / b.amount : 0 };
  });
}
export function spendingCalendar(data, month, today, kind = 'tat-ca') {
  const bounds = monthBounds(month);
  const all = expenseEntries(data);
  const entries = all.filter(x => (kind === 'tat-ca' || x.kind === kind) && x.date >= bounds.from && x.date <= bounds.to);
  const confirmed = new Set((data.noSpendDays || []).map(x => x.date));
  const totals = Array.from({ length: bounds.days }, (_, i) => sum(entries.filter(x => x.date === addDays(bounds.from, i))));
  const positive = totals.filter(x => x > 0).sort((a, b) => a - b);
  const low = positive[Math.floor((positive.length - 1) / 3)] || 0, medium = positive[Math.floor((positive.length - 1) * 2 / 3)] || 0;
  const days = totals.map((amount, i) => {
    const date = addDays(bounds.from, i), records = entries.filter(x => x.date === date), global = all.filter(x => x.date === date);
    const pending = records.filter(x => x.pending).length;
    const status = amount > 0 ? amount <= low ? 'low' : amount <= medium ? 'medium' : 'high' : pending ? 'pending' : confirmed.has(date) && !global.length ? 'no-spend' : 'unrecorded';
    return { date, amount, entries: records, pending, status, future: date > today, canConfirm: !global.length && date <= today };
  });
  return { ...bounds, days, low, medium, total: sum(entries), pending: entries.filter(x => x.pending).length, offset: (new Date(`${bounds.from}T12:00:00Z`).getUTCDay() + 6) % 7 };
}
export function weeklyReport(data, anchor, kind = 'tat-ca') {
  const bounds = weekBounds(anchor), all = expenseEntries(data).filter(x => kind === 'tat-ca' || x.kind === kind);
  const rows = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(bounds.from, i), entries = all.filter(x => x.date === date);
    return { date, amount: sum(entries), count: entries.length, pending: entries.filter(x => x.pending).length };
  });
  const total = rows.reduce((v, x) => v + x.amount, 0);
  return { ...bounds, rows, total, average: Math.round(total / 7), pending: rows.reduce((v, x) => v + x.pending, 0), peak: total ? rows.reduce((a, b) => a.amount >= b.amount ? a : b) : null };
}
export function monthlyTrend(data, month, count = 6, kind = 'tat-ca') {
  const entries = expenseEntries(data).filter(x => kind === 'tat-ca' || x.kind === kind);
  const length = Math.min(12, Math.max(3, count));
  return Array.from({ length }, (_, i) => {
    const key = shiftMonth(month, i - length + 1);
    const expenses = entries.filter(x => x.date.startsWith(key)), incomes = (data.incomes || []).filter(x => x.month === key);
    return { month: key, expense: expenses.length ? sum(expenses) : null, income: kind === 'tat-ca' && incomes.length ? sum(incomes) : null, pending: expenses.filter(x => x.pending).length };
  });
}
export function financialInsights(data, anchor, today, kind = 'tat-ca', bigCategories = []) {
  const facts = [], month = anchor.slice(0, 7), bounds = monthBounds(month);
  if (bounds.from > today) return [{ tone: 'neutral', title: 'Upcoming period', text: 'Spending summaries will be available when this period starts.' }];
  const cutoff = bounds.to < today ? bounds.to : today;
  const all = expenseEntries(data).filter(x => kind === 'tat-ca' || x.kind === kind);
  const current = all.filter(x => x.date >= bounds.from && x.date <= cutoff);
  const pending = current.filter(x => x.pending);
  if (pending.length) facts.push({ tone: 'warning', title: `${pending.length} ${pending.length === 1 ? "entry missing amount" : "entries missing amounts"}`, text: 'Totals and insights exclude missing amounts.', date: pending[0].date });
  const progress = budgetProgress(data, month, today, bigCategories);
  if (kind === 'tat-ca' && !progress.length) facts.push({ tone: 'neutral', title: 'No monthly budget set', text: 'Set a spending limit for all expenses or individual categories to get alerts as you approach or exceed your budget.', actionBudget: true });
  if (kind === 'tat-ca') for (const b of progress) {
    if (b.spent > b.amount) facts.push({ tone: 'warning', title: `${b.name} over budget`, text: `Recorded ${b.spent} / ${b.amount} ₫, over budget by ${b.spent - b.amount} ₫.`, budget: b });
    else if (b.ratio >= .8) facts.push({ tone: 'neutral', title: `${b.name} close to budget limit`, text: `Used ${Math.round(b.ratio * 100)}% of the monthly budget.`, budget: b });
  }
  const previous = monthBounds(shiftMonth(month, -1));
  const previousCutoff = cutoff === bounds.to ? previous.to : `${previous.from.slice(0, 8)}${String(Math.min(Number(cutoff.slice(8)), previous.days)).padStart(2, '0')}`;
  const past = all.filter(x => x.date >= previous.from && x.date <= previousCutoff);
  const curTotal = sum(current), prevTotal = sum(past);
  if (current.length && past.length && prevTotal > 0) {
    const change = (curTotal - prevTotal) / prevTotal * 100;
    facts.push({ tone: 'neutral', title: change < 0 ? 'Recorded spending fell' : change > 0 ? 'Recorded spending rose' : 'Recorded spending was unchanged', text: `Change from the same dates last month: ${Math.abs(change).toFixed(1)}%. Based on recorded expenses only.`, change, comparison: { from: previous.from, to: previousCutoff, currentTo: cutoff } });
  } else facts.push({ tone: 'neutral', title: 'Insufficient data for comparison', text: 'Record expenses in both periods to compare spending. Missing data is excluded.' });
  const week = weeklyReport(data, anchor, kind), recordedWeek = week.rows.filter(r => r.date <= today);
  const weekTotal = recordedWeek.reduce((v, r) => v + r.amount, 0), weekend = recordedWeek.filter((_, i) => i >= 5).reduce((v, r) => v + r.amount, 0);
  if (weekTotal > 0 && (week.to <= today || weekend > 0)) facts.push({ tone: 'neutral', title: weekend / weekTotal > .5 ? 'Most spending was on the weekend' : 'Weekend share of spending', text: `Saturday and Sunday account for ${Math.round(weekend / weekTotal * 100)}% of recorded expenses this week.`, share: weekend / weekTotal });
  if (kind === 'tat-ca') {
    const incomes = (data.incomes || []).filter(x => x.month === month), income = sum(incomes);
    if (income > 0) facts.push({ tone: curTotal > income ? 'warning' : 'neutral', title: curTotal > income ? 'Expenses exceeded income' : 'Income remaining after expenses', text: `Income less recorded expenses: ${income - curTotal} ₫ (${((income - curTotal) / income * 100).toFixed(1)}% of income). Savings are tracked separately.`, remaining: income - curTotal, remainingRatio: (income - curTotal) / income });
    else facts.push({ tone: 'neutral', title: 'No income recorded', text: 'Record monthly income to see the percentage left after expenses.' });
  }
  return facts;
}
