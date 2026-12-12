App.Reports = (() => {
  let charts = {};
  const COLORS = ['#5B4BF5','#10B981','#0EA5E9','#F59E0B','#EC4899','#8B5CF6','#14B8A6','#F97316','#EF4444','#64748B'];

  function load() {
    if (typeof Chart === 'undefined') return;
    const all = App.Transactions ? App.Transactions.getAll() : [];
    renderIncomeExpense(all);
    renderByCategory(all);
    renderByPerson(all);
    renderPatrimony();
    renderMonthlyBalance(all);
  }

  function destroyChart(id) { if (charts[id]) { charts[id].destroy(); delete charts[id]; } }

  const shortLabel = m => {
    const [y, mo] = m.split('-').map(Number);
    return new Date(y, mo - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '') + '/' + String(y).slice(2);
  };
  const sumBy = (all, type, m) => all.filter(t=>t.type===type && Utils.txMonth(t)===m).reduce((a,b)=>a+Number(b.value||0),0);

  function renderIncomeExpense(all) {
    destroyChart('ie');
    const canvas = document.getElementById('chartIncomeExpense');
    if (!canvas) return;
    const th = Utils.chartTheme();
    const months = getLast12Months();
    charts['ie'] = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: months.map(shortLabel),
        datasets: [
          { label: 'Entradas', data: months.map(m => sumBy(all,'income',m)), backgroundColor: th.success, borderRadius: 6, borderSkipped: false, maxBarThickness: 22 },
          { label: 'Saídas',   data: months.map(m => sumBy(all,'expense',m)), backgroundColor: th.danger, borderRadius: 6, borderSkipped: false, maxBarThickness: 22 }
        ]
      },
      options: axisOpts(th)
    });
  }

  function renderByCategory(all) {
    destroyChart('cat');
    const canvas = document.getElementById('chartByCategory');
    if (!canvas) return;
    const th = Utils.chartTheme();
    const month = App.currentMonth || Utils.currentMonthKey();
    const bycat = {};
    all.filter(t=>t.type==='expense'&&Utils.txMonth(t)===month).forEach(t => {
      bycat[t.category || 'outros'] = (bycat[t.category || 'outros']||0) + Number(t.value||0);
    });
    const keys = Object.keys(bycat).sort((a,b)=>bycat[b]-bycat[a]);
    charts['cat'] = new Chart(canvas.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels: keys.map(Utils.catLabel),
        datasets: [{ data: keys.map(k=>bycat[k]), backgroundColor: keys.map(k => Utils.catMeta(k).color), borderWidth: 3, borderColor: th.surface, hoverOffset: 6 }]
      },
      options: pieOpts(th, '68%')
    });
  }

  function renderByPerson(all) {
    destroyChart('person');
    const canvas = document.getElementById('chartByPerson');
    if (!canvas) return;
    const th = Utils.chartTheme();
    const month = App.currentMonth || Utils.currentMonthKey();
    const persons = Utils.PERSONS;
    const data = persons.map(p => all.filter(t=>t.type==='expense'&&t.person===p&&Utils.txMonth(t)===month).reduce((a,b)=>a+Number(b.value||0),0));
    const opts = axisOpts(th);
    opts.indexAxis = 'y';
    opts.plugins.legend = { display: false };
    opts.plugins.tooltip.callbacks.label = c => ' ' + Utils.money(c.parsed.x);
    [opts.scales.x, opts.scales.y] = [opts.scales.y, opts.scales.x];
    opts.scales.x.ticks.maxRotation = 0;
    opts.scales.x.ticks.maxTicksLimit = 5;
    opts.scales.x.grid = { color: th.grid };
    opts.scales.y.grid = { display: false };
    charts['person'] = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: persons.map(Utils.personLabel),
        datasets: [{ label: 'Gastos', data, backgroundColor: persons.map(Utils.personColor), borderRadius: 8, borderSkipped: false, maxBarThickness: 34 }]
      },
      options: opts
    });
  }

  function renderPatrimony() {
    destroyChart('pat');
    const canvas = document.getElementById('chartPatrimony');
    if (!canvas) return;
    DB.getAll('patrimony').then(items => {
      destroyChart('pat');
      const th = Utils.chartTheme();
      const types = (App.Patrimony && App.Patrimony.TYPES) || [];
      const byType = {};
      items.forEach(i => { byType[i.type] = (byType[i.type]||0) + Number(i.value||0); });
      const keys = Object.keys(byType);
      const meta = k => types.find(t => t.value === k) || { label: k, color: '#64748B' };
      charts['pat'] = new Chart(canvas.getContext('2d'), {
        type: 'doughnut',
        data: {
          labels: keys.map(k => meta(k).label),
          datasets: [{ data: keys.map(k => byType[k]), backgroundColor: keys.map(k => meta(k).color), borderWidth: 3, borderColor: th.surface, hoverOffset: 6 }]
        },
        options: pieOpts(th, '68%')
      });
    });
  }

  function renderMonthlyBalance(all) {
    destroyChart('bal');
    const canvas = document.getElementById('chartMonthlyBalance');
    if (!canvas) return;
    const th = Utils.chartTheme();
    const months = getLast12Months();
    const balances = months.map(m => sumBy(all,'income',m) - sumBy(all,'expense',m));
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 260);
    grad.addColorStop(0, th.primary + '55');
    grad.addColorStop(1, th.primary + '00');
    const opts = axisOpts(th);
    opts.plugins.legend = { display: false };
    charts['bal'] = new Chart(ctx, {
      type: 'line',
      data: {
        labels: months.map(shortLabel),
        datasets: [{ label: 'Saldo', data: balances, borderColor: th.primary, backgroundColor: grad, fill: true, tension: 0.4,
          borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 5, pointBackgroundColor: th.primary }]
      },
      options: opts
    });
  }

  function getLast12Months() {
    const months = [];
    const now = new Date();
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`);
    }
    return months;
  }

  function axisOpts(th) {
    return {
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'top', align: 'end', labels: { color: th.text } },
        tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${Utils.money(c.parsed.y)}` } }
      },
      scales: {
        y: { border: { display: false }, ticks: { color: th.text, callback: v => 'R$ ' + Number(v).toLocaleString('pt-BR', { notation: 'compact' }) }, grid: { color: th.grid } },
        x: { border: { display: false }, ticks: { color: th.text }, grid: { display: false } }
      }
    };
  }

  function pieOpts(th, cutout) {
    return {
      cutout,
      plugins: {
        legend: { position: 'right', labels: { color: th.text } },
        tooltip: { callbacks: { label: c => ` ${c.label}: ${Utils.money(c.parsed)}` } }
      }
    };
  }

  return { load };
})();
