const SCOPES = { 'ca-nhan': 'Cá nhân', 'gia-dinh': 'Thiết yếu - gia đình', 'chi-lon': 'Khoản chi lớn' };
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
const normalize = value => String(value || '').trim().toLocaleLowerCase('vi');
const sum = rows => rows.reduce((total, row) => total + row.amount, 0);

export function expenseEntries(data) {
  return [['personal', 'ca-nhan'], ['family', 'gia-dinh'], ['big', 'chi-lon']].flatMap(([key, kind]) =>
    (data[key] || []).filter(x => validDate(x.date) && Number.isSafeInteger(x.amount) && x.amount >= 0).map(x => {
      const template = kind !== 'chi-lon' && (data.templates || []).find(t => t.scope === kind && (t.id === x.activityId || (!x.activityId && normalize(t.name) === normalize(x.name))));
      const categoryKey = kind === 'chi-lon' ? `${kind}:c:${x.category}` : `${kind}:${x.activityId || template ? `t:${x.activityId || template.id}` : `n:${normalize(x.name)}`}`;
      return { ...x, kind, categoryKey, categoryName: template ? template.name : x.name, pending: kind !== 'chi-lon' && x.amount === 0 };
    }));
}
export function budgetCatalog(data, bigCategories = []) {
  const catalog = new Map([
    ['all', { key: 'all', name: 'Tất cả chi tiêu' }],
    ['scope:ca-nhan', { key: 'scope:ca-nhan', name: 'Chi tiêu cá nhân · Tất cả hoạt động' }],
    ['scope:gia-dinh', { key: 'scope:gia-dinh', name: 'Chi tiêu thiết yếu - gia đình · Tất cả hoạt động' }],
  ]);
  for (const t of data.templates || []) {
    if (SCOPES[t.scope]) catalog.set(`${t.scope}:t:${t.id}`, { key: `${t.scope}:t:${t.id}`, name: `${SCOPES[t.scope]} · ${t.name}` });
  }
  for (const c of bigCategories) catalog.set(`chi-lon:c:${c.id}`, { key: `chi-lon:c:${c.id}`, name: `Khoản chi lớn · ${c.name}` });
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
  if (bounds.from > today) return [{ tone: 'neutral', title: 'Kỳ đang xem chưa đến', text: 'Chưa tổng kết chi tiêu cho kỳ tương lai.' }];
  const cutoff = bounds.to < today ? bounds.to : today;
  const all = expenseEntries(data).filter(x => kind === 'tat-ca' || x.kind === kind);
  const current = all.filter(x => x.date >= bounds.from && x.date <= cutoff);
  const pending = current.filter(x => x.pending);
  if (pending.length) facts.push({ tone: 'warning', title: `${pending.length} khoản chưa điền số tiền`, text: 'Tổng chi và nhận xét chưa bao gồm đầy đủ các khoản này.', date: pending[0].date });
  const progress = budgetProgress(data, month, today, bigCategories);
  if (kind === 'tat-ca' && !progress.length) facts.push({ tone: 'neutral', title: 'Chưa đặt ngân sách tháng', text: 'Đặt hạn mức tổng hoặc từng khoản để nhận cảnh báo gần chạm và vượt ngân sách.', actionBudget: true });
  if (kind === 'tat-ca') for (const b of progress) {
    if (b.spent > b.amount) facts.push({ tone: 'warning', title: `${b.name} vượt ngân sách`, text: `Đã ghi ${b.spent} / ${b.amount} đồng; vượt ${b.spent - b.amount} đồng.`, budget: b });
    else if (b.ratio >= .8) facts.push({ tone: 'neutral', title: `${b.name} gần chạm ngân sách`, text: `Đã dùng ${Math.round(b.ratio * 100)}% hạn mức tháng.`, budget: b });
  }
  const previous = monthBounds(shiftMonth(month, -1));
  const previousCutoff = cutoff === bounds.to ? previous.to : `${previous.from.slice(0, 8)}${String(Math.min(Number(cutoff.slice(8)), previous.days)).padStart(2, '0')}`;
  const past = all.filter(x => x.date >= previous.from && x.date <= previousCutoff);
  const curTotal = sum(current), prevTotal = sum(past);
  if (current.length && past.length && prevTotal > 0) {
    const change = (curTotal - prevTotal) / prevTotal * 100;
    facts.push({ tone: 'neutral', title: change < 0 ? 'Chi đã ghi giảm' : change > 0 ? 'Chi đã ghi tăng' : 'Chi đã ghi không đổi', text: `So cùng khoảng ngày của tháng trước: ${Math.abs(change).toFixed(1).replace('.', ',')}%. Chỉ so sánh các khoản đã nhập.`, change, comparison: { from: previous.from, to: previousCutoff, currentTo: cutoff } });
  } else facts.push({ tone: 'neutral', title: 'Chưa đủ dữ liệu so sánh tháng', text: 'Cần khoản chi ở cả hai kỳ để tính tăng/giảm; không coi tháng chưa ghi là chi bằng 0.' });
  const week = weeklyReport(data, anchor, kind), recordedWeek = week.rows.filter(r => r.date <= today);
  const weekTotal = recordedWeek.reduce((v, r) => v + r.amount, 0), weekend = recordedWeek.filter((_, i) => i >= 5).reduce((v, r) => v + r.amount, 0);
  if (weekTotal > 0 && (week.to <= today || weekend > 0)) facts.push({ tone: 'neutral', title: weekend / weekTotal > .5 ? 'Cuối tuần chiếm phần lớn chi đã ghi' : 'Tỷ trọng chi cuối tuần', text: `Thứ Bảy và Chủ Nhật chiếm ${Math.round(weekend / weekTotal * 100)}% chi đã ghi trong tuần đang xem.`, share: weekend / weekTotal });
  if (kind === 'tat-ca') {
    const incomes = (data.incomes || []).filter(x => x.month === month), income = sum(incomes);
    if (income > 0) facts.push({ tone: curTotal > income ? 'warning' : 'neutral', title: curTotal > income ? 'Chi đã ghi vượt thu nhập' : 'Thu nhập còn lại sau chi', text: `Thu trừ chi đã ghi: ${income - curTotal} đồng (${((income - curTotal) / income * 100).toFixed(1).replace('.', ',')}% thu nhập). Đây không phải số tiền đã tiết kiệm.`, remaining: income - curTotal, remainingRatio: (income - curTotal) / income });
    else facts.push({ tone: 'neutral', title: 'Chưa có thu nhập để tính tỷ lệ', text: 'Ghi thu nhập tháng để xem phần còn lại sau chi; không ước tính khi chưa có dữ liệu.' });
  }
  return facts;
}
