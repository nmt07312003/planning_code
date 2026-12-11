// Savings are recorded transfers, never inferred from income minus expenses.
export function ledgerSummary(data, from = '', to = '') {
  const months = new Map();
  function add(month, key, amount) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Number.isSafeInteger(amount) || amount < 0) return;
    if ((from && month < from) || (to && month > to)) return;
    const row = months.get(month) || { month, income: 0, expense: 0, savings: 0 };
    row[key] += amount;
    months.set(month, row);
  }
  for (const x of data.incomes || []) add(x.month, 'income', x.amount);
  for (const key of ['personal', 'family', 'big']) {
    for (const x of data[key] || []) add((x.date || '').slice(0, 7), 'expense', x.amount);
  }
  for (const x of data.deposits || []) add((x.date || '').slice(0, 7), 'savings', x.amount);
  const keys = [...months.keys()].sort();
  const totals = { income: 0, expense: 0, savings: 0 };
  if (!keys.length) return { rows: [], totals };
  const first = from || keys[0], last = to || keys.at(-1);
  const rows = [];
  let [year, month] = first.split('-').map(Number);
  // Bound the chart even for accidentally entered dates many centuries apart.
  while (rows.length < 1200) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    if (key > last) break;
    const row = months.get(key) || { month: key, income: 0, expense: 0, savings: 0 };
    for (const field of ['income', 'expense', 'savings']) totals[field] += row[field];
    rows.push({ ...row, cumulative: { ...totals } });
    if (++month > 12) { month = 1; year++; }
  }
  return { rows, totals };
}
