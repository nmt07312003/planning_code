/* V6 · Advanced: compare performance across paper accounts, replays, the real portfolio and backtests;
   review your trading system from the journal and plans; and track research on broker connections.
   Findings are facts computed from your own records, phrased as questions – never trading instructions. */
(function () {
  const LP = window.LP, D = LP.data, M = LP.mkt, F = LP.F, U = LP.ui, esc = LP.esc, cls = LP.cls, LS = LP.LS;
  const $ = U.$;
  const tile = (l, v, s = '') => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
  const mdd = vals => { let p = -Infinity, m = 0; vals.forEach(v => { p = Math.max(p, v); m = Math.min(m, (v - p) / p * 100); }); return m; };
  const sharpe = vals => { const r = []; for (let i = 1; i < vals.length; i++) r.push(vals[i] / vals[i - 1] - 1); if (r.length < 20) return null; const m = LP.mean(r), sd = Math.sqrt(LP.sum(r, x => (x - m) ** 2) / (r.length - 1)); return sd ? m / sd * Math.sqrt(250) : null; };

  // =====================================================================================
  // PERFORMANCE COMPARISON
  // =====================================================================================
  async function collect() {
    const rows = [], lines = [], P = window.PAPER;
    if (P) for (const a of LS.get('paper', { accounts: [] }).accounts) {
      const s = await P.navSeries(a).catch(() => []); if (!s.length) continue;
      const L = P.ledger(a), pf = P.perf(L, s), last = s[s.length - 1], v0 = s.find(p => p.vni)?.vni, v1 = [...s].reverse().find(p => p.vni)?.vni;
      const ret = (last.nav / a.initial - 1) * 100, bench = v0 && v1 ? (v1 / v0 - 1) * 100 : null;
      rows.push({ name: a.name + (a.archived ? ' (archived)' : ''), type: 'Paper', from: s[0].day, to: last.day, ret, bench, benchName: 'VN-Index', edge: bench != null ? ret - bench : null, mdd: pf.mdd, sharpe: pf.sharpe, trades: pf.n, win: pf.winRate, href: '#/paper' });
      if (!a.archived) lines.push({ name: a.name, color: '#4B9EFF', pts: s.map(p => ({ time: p.day, value: p.nav / a.initial * 100 })) });
    }
    LS.get('replay', { sessions: [] }).sessions.filter(s => s.finished && s.result).forEach(s => rows.push({ name: `Replay ${s.sym}`, type: 'Replay', from: s.startDay, to: s.day, ret: s.result.ret, bench: s.result.bh, benchName: 'Buy & hold', edge: s.result.ret - s.result.bh, mdd: s.result.mdd, sharpe: null, trades: s.result.sells, win: s.result.winRate, href: '#/replay' }));
    if (LP.portfolio) {
      const sm = await LP.portfolio.summary().catch(() => null);
      if (sm && sm.s.length) {
        const s = sm.s, last = s[s.length - 1], ret = last.twr - 100, bench = last.vidx != null ? last.vidx - 100 : null;
        rows.push({ name: 'Real portfolio (all accounts)', type: 'Real', from: s[0].day, to: last.day, ret, bench, benchName: 'VN-Index', edge: bench != null ? ret - bench : null, mdd: mdd(s.map(p => p.twr)), sharpe: sharpe(s.map(p => p.twr)), trades: sm.L.closed.length, win: sm.L.closed.length ? sm.L.closed.filter(c => c.pnl > 0).length / sm.L.closed.length * 100 : null, href: '#/portfolio' });
        lines.push({ name: 'Real portfolio', color: '#20C997', pts: s.map(p => ({ time: p.day, value: p.twr })) });
      }
    }
    (LP.lab ? LP.lab.backtests() : []).slice(-12).forEach(b => {
      rows.push({ name: `Backtest ${b.sym} · ${b.name}`, type: 'Backtest (whole)', from: b.from, to: b.to, ret: b.full.ret, bench: b.full.bh, benchName: 'Buy & hold', edge: b.full.edge, mdd: b.full.mdd, sharpe: b.full.sharpe, trades: b.full.n, win: b.full.winRate, href: '#/backtest' });
      rows.push({ name: `Backtest ${b.sym} · ${b.name}`, type: 'Backtest (out-of-sample)', from: b.split, to: b.to, ret: b.oos.ret, bench: b.oos.bh, benchName: 'Buy & hold', edge: b.oos.edge, mdd: b.oos.mdd, sharpe: b.oos.sharpe, trades: b.oos.n, win: b.oos.winRate, href: '#/backtest' });
    });
    return { rows, lines };
  }
  LP.pages.performance = {
    title: 'Performance',
    render(main) {
      let alive = true, chart = null;
      main.innerHTML = `${U.pageHead('Performance comparison', 'Paper accounts, replays, your real portfolio and backtests side by side, each against its own benchmark over its own period.')}<div id="pcBody">${U.skel(3)}</div>`;
      collect().then(({ rows, lines }) => {
        if (!alive) return;
        const real = rows.filter(r => r.type === 'Real'), virt = rows.filter(r => r.type === 'Paper' || r.type === 'Replay');
        const avgEdge = xs => xs.filter(r => F.ok(r.edge)).length ? LP.mean(xs.filter(r => F.ok(r.edge)).map(r => r.edge)) : null;
        $('#pcBody').innerHTML = `<div class="kpis">${tile('Compared', rows.length, `${virt.length} practice · ${real.length} real · ${rows.length - virt.length - real.length} backtest rows`)}
            ${tile('Practice: avg edge', `<span class="${cls(avgEdge(virt))}">${F.ok(avgEdge(virt)) ? F.sgn(avgEdge(virt), 1) + ' pp' : '—'}</span>`, 'vs benchmark, paper + replay')}
            ${tile('Real: edge', `<span class="${cls(avgEdge(real))}">${F.ok(avgEdge(real)) ? F.sgn(avgEdge(real), 1) + ' pp' : '—'}</span>`, 'time-weighted vs VN-Index')}
            ${tile('Beat the benchmark', `${rows.filter(r => r.edge > 0).length} / ${rows.filter(r => F.ok(r.edge)).length}`, 'rows with a positive edge')}</div>
          ${U.card('Growth of 100 (paper accounts, real portfolio, VN-Index)', '<div class="chart" id="pcChart" style="height:300px"></div>', { cls: 'mt' })}
          ${U.card('All results', U.table([{ k: 'name', t: 'Name', f: r => `<a href="${r.href}">${esc(r.name)}</a>` }, { k: 'type', t: 'Type', f: r => `<span class="badge ${r.type === 'Real' ? 'ok' : r.type.startsWith('Backtest') ? 'info' : ''}">${r.type}</span>` }, { k: 'from', t: 'Period', f: r => `${F.day(r.from)} → ${F.day(r.to)}` },
            { k: 'ret', t: 'Return', n: 1, cls: r => cls(r.ret), f: r => F.pct(r.ret, 1) }, { k: 'bench', t: 'Benchmark', n: 1, cls: r => cls(r.bench), f: r => `${F.pct(r.bench, 1)} <span class="small mute2">${r.benchName}</span>` }, { k: 'edge', t: 'Edge', n: 1, cls: r => cls(r.edge), f: r => F.ok(r.edge) ? F.sgn(r.edge, 1) + ' pp' : '—' },
            { k: 'mdd', t: 'Max DD', n: 1, cls: () => 'down', f: r => F.ok(r.mdd) ? F.n(r.mdd, 1) + '%' : '—' }, { k: 'sharpe', t: 'Sharpe', n: 1, f: r => F.n(r.sharpe) }, { k: 'trades', t: 'Trades', n: 1 }, { k: 'win', t: 'Win %', n: 1, f: r => F.ok(r.win) ? F.n(r.win, 0) + '%' : '—' }],
            rows, { id: 'pcAll', sort: 'edge', nav: false, empty: 'Nothing to compare yet – trade on paper, finish a replay, record real trades or run a backtest.' }), { flush: true, cls: 'mt' })}
          <div class="mt">${U.note('Periods differ, so returns are not directly comparable – look at the edge over each row\'s own benchmark, the drawdown and the number of trades. Few trades or a short period make any number unreliable. Practice results ignore real-world frictions such as order-book depth and emotions under real money.')}</div>`;
        if (!lines.length) { $('#pcChart').innerHTML = U.empty('Paper accounts and the real portfolio appear here once they have history.'); return; }
        chart = U.chart($('#pcChart')); if (!chart) return;
        const cols = ['#4B9EFF', '#E8BA54', '#C77DFF', '#36C5F0', '#FF8A5B'];
        lines.forEach((l, i) => chart.addLineSeries({ color: l.name === 'Real portfolio' ? '#20C997' : cols[i % cols.length], lineWidth: 2, title: l.name }).setData(l.pts));
        const start = lines.map(l => l.pts[0].time).sort()[0], vb = (D.bars('VNINDEX') || []).filter(b => M.dayKey(b.time) >= start);
        if (vb.length) chart.addLineSeries({ color: '#7D8FA3', lineWidth: 1.3, lineStyle: 2, title: 'VN-Index' }).setData(vb.map(b => ({ time: M.dayKey(b.time), value: b.close / vb[0].close * 100 })));
        chart.timeScale().fitContent();
      }).catch(e => { if (alive) $('#pcBody').innerHTML = U.empty('Could not compute: ' + esc(e.message)); });
      return { destroy() { alive = false; if (chart) U.disposeChart(chart); } };
    }
  };

  // =====================================================================================
  // SYSTEM REVIEW
  // =====================================================================================
  function review() {
    const J = LP.practice ? LP.practice.journal() : [], trades = J.filter(j => F.ok(j.pnl) && j.source !== 'replay');
    const wins = trades.filter(t => t.pnl > 0), losses = trades.filter(t => t.pnl <= 0);
    const avgW = wins.length ? LP.mean(wins.map(t => t.pnl)) : null, avgL = losses.length ? -LP.mean(losses.map(t => t.pnl)) : null;
    const st = LP.practice ? LP.practice.jStats(trades) : { setup: [], mistake: [] };
    const plans = LP.practice ? LP.practice.plans() : [], ex = plans.map(p => ({ p, x: LP.practice.execution(p) })).filter(x => x.x.orders);
    const planned = trades.filter(t => t.planned), unplanned = trades.filter(t => !t.planned);
    const paper = LS.get('paper', { accounts: [] }).accounts, buys = paper.flatMap(a => a.orders.filter(o => o.side === 'B' && o.filled).map(o => ({ sz: LP.sum(o.fills, f => f.px * f.q * 1000) / a.initial * 100 })));
    const findings = [];
    st.setup.filter(s => s.n >= 5 && s.avg < 0).forEach(s => findings.push(['down', `Setup <b>${esc(s.k)}</b> lost ${F.money(-s.avg)} per trade on average over ${s.n} trades (win rate ${F.n(s.winRate, 0)}%). What would have to change for it to have an edge – or should it be paused?`]));
    st.setup.filter(s => s.n >= 5 && s.avg > 0).forEach(s => findings.push(['up', `Setup <b>${esc(s.k)}</b> made ${F.money(s.avg)} per trade over ${s.n} trades. Is it documented well enough to repeat exactly?`]));
    if (avgW && avgL && avgL > 1.5 * avgW && wins.length / trades.length < 0.6) findings.push(['down', `Average loss (${F.money(avgL)}) is ${F.n(avgL / avgW, 1)}× the average win (${F.money(avgW)}) with a ${F.n(wins.length / trades.length * 100, 0)}% win rate. Are stops being respected, and are winners cut too early?`]);
    if (losses.length >= 3) { const big = Math.min(...losses.map(t => t.pnl)); if (-big > 3 * avgL) findings.push(['down', `The largest loss (${F.money(big)}) is more than 3× the average loss. Was that position bigger than planned or held past its stop?`]); }
    const worst = st.mistake.slice().sort((a, b) => a.pnl - b.pnl)[0];
    if (worst && worst.pnl < 0) findings.push(['down', `Trades tagged <b>${esc(worst.k)}</b> cost ${F.money(-worst.pnl)} in total over ${worst.n} trades – the most expensive habit in your journal.`]);
    if (planned.length >= 3 && unplanned.length >= 3) { const a = LP.mean(planned.map(t => t.pnl)), b = LP.mean(unplanned.map(t => t.pnl)); findings.push([a > b ? 'up' : 'down', `Planned trades averaged ${F.money(a)} vs ${F.money(b)} for unplanned ones (${planned.length} vs ${unplanned.length} trades).`]); }
    const out = ex.filter(x => x.x.inZone === false).length; if (ex.length) findings.push([out ? 'down' : 'up', `${ex.length} plan${ex.length > 1 ? 's were' : ' was'} traded on paper; ${out} entr${out === 1 ? 'y was' : 'ies were'} outside the planned entry zone.`]);
    const hiRisk = plans.filter(p => p.riskPct > 2 && p.status !== 'cancelled'); if (hiRisk.length) findings.push(['ref', `${hiRisk.length} plan${hiRisk.length > 1 ? 's risk' : ' risks'} more than 2% of capital per trade. Is that deliberate?`]);
    if (buys.length) { const mx = Math.max(...buys.map(b => b.sz)); if (mx > 40) findings.push(['ref', `The largest paper buy used ${F.n(mx, 0)}% of the account's starting capital. Concentration makes results depend on one stock.`]); }
    return { trades, wins, losses, avgW, avgL, st, ex, planned, unplanned, buys, findings };
  }
  LP.pages.system = {
    title: 'System review',
    render(main) {
      const r = review(), n = r.trades.length, wr = n ? r.wins.length / n * 100 : null, payoff = r.avgW && r.avgL ? r.avgW / r.avgL : null, need = payoff ? 100 / (1 + payoff) : null, exp = n ? LP.mean(r.trades.map(t => t.pnl)) : null;
      main.innerHTML = `${U.pageHead('System review', 'What your own records say about your trading: which setups work, how wins compare with losses, and which habits cost money. Built from the journal and trade plans.')}
        ${n ? '' : U.note('The journal has no trades with a P&L yet. Close some paper trades, then use <b>Trading journal → Import</b> – this page fills itself from the journal.')}
        <div class="kpis">${tile('Trades reviewed', n, 'paper + real + manual journal entries')}${tile('Win rate', wr != null ? F.n(wr, 0) + '%' : '—', need != null ? `break-even needs ${F.n(need, 0)}% at this payoff` : '')}
          ${tile('Payoff ratio', payoff != null ? F.n(payoff) : '—', `avg win ${F.money(r.avgW)} / avg loss ${F.money(r.avgL)}`)}${tile('Expectancy', `<span class="${cls(exp)}">${F.money(exp)}</span>`, 'average P&L per trade')}</div>
        <div class="grid g2 mt">
          ${U.card('Findings', r.findings.length ? `<ul class="facts">${r.findings.map(([c, t]) => `<li class="${c}"><span>${t}</span></li>`).join('')}</ul>` : U.empty(n ? 'No notable patterns yet – keep journaling.' : 'Nothing to review yet.'))}
          ${U.card('Setups', U.table([{ k: 'k', t: 'Setup', f: x => esc(x.k) }, { k: 'n', t: 'Trades', n: 1 }, { k: 'winRate', t: 'Win %', n: 1, f: x => F.n(x.winRate, 0) }, { k: 'avg', t: 'Expectancy', n: 1, cls: x => cls(x.avg), f: x => F.money(x.avg) }, { k: 'pnl', t: 'Total', n: 1, cls: x => cls(x.pnl), f: x => F.money(x.pnl) },
            { k: 'v', t: 'Sample', nosort: 1, f: x => x.n < 5 ? '<span class="badge">too few</span>' : x.avg > 0 ? '<span class="badge ok">positive</span>' : '<span class="badge warn">negative</span>' }], r.st.setup, { id: 'syS', sort: 'n', nav: false, empty: 'Tag setups in the journal.' }), { flush: true })}
        </div>
        <div class="grid g2 mt">
          ${U.card('Habits that cost money', U.table([{ k: 'k', t: 'Mistake', f: x => esc(x.k) }, { k: 'n', t: 'Trades', n: 1 }, { k: 'pnl', t: 'Total P&L', n: 1, cls: x => cls(x.pnl), f: x => F.money(x.pnl) }, { k: 'avg', t: 'Per trade', n: 1, cls: x => cls(x.avg), f: x => F.money(x.avg) }], r.st.mistake, { id: 'syM', sort: 'pnl', dir: 1, nav: false, empty: 'Tag mistakes in the journal to see their cost.' }), { flush: true })}
          ${U.card('Plan vs execution', r.ex.length ? U.table([{ k: 'sym', t: 'Plan', f: x => `<a href="#/plans">${x.p.sym}</a> <span class="small mute2">${esc(x.p.setup || '')}</span>` }, { k: 'zone', t: 'Entry in zone', f: x => x.x.inZone == null ? '—' : x.x.inZone ? '<span class="up">yes</span>' : '<span class="down">no</span>' },
            { k: 'buy', t: 'Bought', n: 1, f: x => x.x.buy ? F.p(x.x.buy.px) : '—' }, { k: 'sell', t: 'Sold', n: 1, f: x => x.x.sell ? F.p(x.x.sell.px) : '—' }, { k: 'r', t: 'R achieved', n: 1, sv: x => x.x.r, cls: x => cls(x.x.r), f: x => x.x.r != null ? F.sgn(x.x.r) + 'R' : '—' }], r.ex, { nav: false }) : U.empty('Use "Paper trade it" on a plan to link plans with execution.'), { flush: true })}
        </div>
        <div class="mt">${U.note('These are statistics of your own past trades, which are usually few and noisy. Treat each finding as a question to investigate, not a rule. Changing a system after every few trades is itself a mistake.')}</div>`;
      return {};
    }
  };

  // =====================================================================================
  // BROKER CONNECTION – research tracker and readiness checklist; no connection exists
  // =====================================================================================
  const REQS = [
    ['Official API from the broker, with written terms that allow a personal or third-party app', 'Unofficial scraping or shared logins breach terms and can lock or expose the account.'],
    ['Authentication issued by the broker (OAuth / API token), never your trading password stored here', 'A leaked password gives full control of real money.'],
    ['Read-only access first: positions, cash, order history', 'Least privilege – reconcile the real portfolio before any order capability.'],
    ['Every order confirmed by you in the broker\'s own flow (PIN / OTP)', 'Prevents accidental or automated orders.'],
    ['Audit log of every request and a kill switch', 'You must be able to see and stop everything.'],
    ['Licensed securities company and compliance with Vietnamese securities regulations on online trading', 'Legal protection of the account.'],
    ['Rate limits, error handling and market-hours awareness', 'Avoids duplicate or stale orders.']
  ];
  LP.pages.broker = {
    title: 'Broker connection',
    render(main) {
      const draw = () => {
        const notes = LS.get('brokerNotes', []), J = LP.practice ? LP.practice.journal() : [], plans = LP.practice ? LP.practice.plans() : [], bts = LP.lab ? LP.lab.backtests() : [];
        const closed = J.filter(j => F.ok(j.pnl) && (j.source === 'paper' || j.source === 'replay')), exp = closed.length ? LP.mean(closed.map(j => j.pnl)) : null;
        const ready = [
          ['At least 50 practice trades journaled (paper or replay)', closed.length >= 50, `${closed.length} so far`],
          ['Positive average result on those trades', exp > 0, F.money(exp)],
          ['A written plan for most recent trades', plans.length >= 10, `${plans.length} plans`],
          ['Risk per planned trade ≤ 2% of capital', plans.length > 0 && plans.every(p => !(p.riskPct > 2)), plans.length ? `max ${F.n(Math.max(...plans.map(p => p.riskPct || 0)), 1)}%` : 'no plans'],
          ['At least one rule tested out of sample', bts.some(b => b.optimised || b.oos), `${bts.length} backtests`],
          ['Real portfolio reconciled with the broker statement', (LS.get('portfolio', { tx: [] }).tx || []).length > 0, 'record or import your trades']
        ];
        main.innerHTML = `${U.pageHead('Broker connection', 'Research only. This app is not connected to any broker and never sends orders. Record real trades by hand or import your broker\'s CSV in Real portfolio.')}
          <div class="grid g2">
            ${U.card('Status', `<div class="row"><span class="badge warn">Not connected</span><span class="small muted">No credentials are stored and no broker API is called.</span></div>
              <div class="kv mt"><span>How real trades get in today</span><span><a href="#/portfolio">Real portfolio → Add transaction / Import CSV</a></span><span>Orders</span><span>Placed by you, in your broker's own app</span></div>`)}
            ${U.card('Readiness before using real money for a system', `<div class="checks">${ready.map(([l, okv, v]) => `<div><span class="muted">${l}</span><span class="${okv ? 'up' : 'down'}">${okv ? '✓' : '✗'} ${esc(v)}</span></div>`).join('')}</div><div class="small mute2 mt-s">A self-check from your own records – passing it is not a guarantee of anything.</div>`)}
          </div>
          ${U.card('What a safe connection would require', `<div class="tbl"><table><thead><tr><th>Requirement</th><th>Why</th><th>Status</th></tr></thead><tbody>${REQS.map(([a, b]) => `<tr><td class="b">${a}</td><td class="small muted">${b}</td><td><span class="badge">Not verified</span></td></tr>`).join('')}</tbody></table></div>`, { flush: true, cls: 'mt' })}
          ${U.card('Research notes per broker', `<div class="row" style="padding:10px 12px"><input id="bkName" placeholder="Broker name" style="width:180px"><button class="btn" id="bkAdd">${U.icon('plus')} Add broker</button><span class="small mute2">Write down what you find in each broker's official documentation and terms.</span></div>
            ${notes.length ? `<div class="tbl"><table><thead><tr><th>Broker</th><th>Official API?</th><th>Read-only access?</th><th>Order access?</th><th>Terms / docs link</th><th>Notes</th><th></th></tr></thead><tbody>${notes.map((n, i) => `<tr>
              <td class="b">${esc(n.name)}</td>${['api', 'read', 'orders'].map(k => `<td><select data-bn="${i}|${k}">${['unknown', 'yes', 'no'].map(v => `<option ${n[k] === v ? 'selected' : ''}>${v}</option>`).join('')}</select></td>`).join('')}
              <td><input data-bn="${i}|url" value="${esc(n.url || '')}" placeholder="https://…" style="width:180px"></td><td><input data-bn="${i}|notes" value="${esc(n.notes || '')}" style="width:240px"></td>
              <td><button class="btn sm ghost" data-bndel="${i}">${U.icon('x')}</button></td></tr>`).join('')}</tbody></table></div>` : U.empty('No brokers noted yet.')}`, { flush: true, cls: 'mt' })}`;
        $('#bkAdd').onclick = () => { const n = $('#bkName').value.trim(); if (!n) return; const l = LS.get('brokerNotes', []); l.push({ name: n, api: 'unknown', read: 'unknown', orders: 'unknown', url: '', notes: '' }); LS.set('brokerNotes', l); draw(); };
        main.onchange = e => { const f = e.target.closest('[data-bn]'); if (!f) return; const [i, k] = f.dataset.bn.split('|'), l = LS.get('brokerNotes', []); if (!l[+i]) return; l[+i][k] = k === 'url' && f.value && !/^https?:\/\//.test(f.value) ? '' : f.value; LS.set('brokerNotes', l); };
        main.onclick = e => { const d = e.target.closest('[data-bndel]'); if (!d) return; if (!confirm('Delete these notes?')) return; const l = LS.get('brokerNotes', []); l.splice(+d.dataset.bndel, 1); LS.set('brokerNotes', l); draw(); };
      };
      draw();
      return {};
    }
  };
})();
